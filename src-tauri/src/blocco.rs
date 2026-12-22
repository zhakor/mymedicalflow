//! Blocco dell'app con un PIN.
//!
//! Protegge dal caso del computer lasciato con Windows sbloccato: senza PIN
//! l'app non legge l'archivio, non apre le copie e non mostra il codice di
//! recupero. Il controllo sta qui e non nell'interfaccia, così ricaricare la
//! finestra non lo aggira.
//!
//! Non è una seconda cifratura: chi può eseguire programmi con lo stesso
//! account Windows può comunque leggere la chiave (vedi `secure_store`).
//!
//! `blocco.dat` contiene l'impronta del PIN (Argon2) ed è cifrato con la
//! chiave di installazione. Se il PIN si dimentica, il codice di recupero lo
//! toglie.
//!
//! Cancellare `blocco.dat` da Esplora risorse non basta a togliere il blocco:
//! un segno nel portachiavi del sistema ricorda che c'era, e da lì si esce solo
//! con il codice di recupero.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use argon2::password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::Argon2;
use keyring::Entry;
use sha2::{Digest, Sha256};

use crate::crypto::{self, CHIAVE_LEN};
use crate::secure_store;

const FILE_BLOCCO: &str = "blocco.dat";
const PORTACHIAVI: &str = "MyMedicalFlow — Blocco";
const CIFRE_MIN: usize = 6;
const CIFRE_MAX: usize = 12;

/// PIN sbagliati ammessi prima di far aspettare.
const TENTATIVI: u32 = 5;
const ATTESA_INIZIALE_MS: u64 = 30_000;
const ATTESA_MASSIMA_MS: u64 = 15 * 60_000;

const ERR_BLOCCATA: &str = "L'app è bloccata: inserisci il PIN.";

/// Sbloccata adesso.
static SBLOCCATA: AtomicBool = AtomicBool::new(false);
/// Sbloccata almeno una volta da quando è partita: la sincronizzazione già
/// avviata prosegue anche durante il blocco per inattività.
static APERTA: AtomicBool = AtomicBool::new(false);
/// Un solo comando alla volta: due verifiche insieme aggirerebbero il conteggio.
static IN_USO: Mutex<()> = Mutex::new(());

#[derive(serde::Serialize, serde::Deserialize)]
struct Blocco {
    impronta: String,
    minuti: u32,
    #[serde(default)]
    errori: u32,
    /// Millisecondi epoch: prima di allora nessun PIN viene controllato.
    #[serde(default)]
    attesa_fino: u64,
}

fn impronta(pin: &str) -> Result<String, String> {
    if !(CIFRE_MIN..=CIFRE_MAX).contains(&pin.len()) || !pin.bytes().all(|b| b.is_ascii_digit()) {
        return Err(format!("Il PIN deve avere da {CIFRE_MIN} a {CIFRE_MAX} cifre."));
    }
    // 123456, 000000 e simili sono i primi che chiunque prova
    let passi: Vec<i16> = pin.as_bytes().windows(2).map(|c| i16::from(c[1]) - i16::from(c[0])).collect();
    if passi.iter().all(|p| *p == passi[0]) && passi[0].abs() <= 1 {
        return Err("PIN troppo facile: evita cifre uguali o in fila.".into());
    }
    Argon2::default()
        .hash_password(pin.as_bytes(), &SaltString::generate(&mut OsRng))
        .map(|h| h.to_string())
        .map_err(|e| format!("PIN non impostato: {e}"))
}

fn minuti_validi(minuti: u32) -> Result<u32, String> {
    if (1..=60).contains(&minuti) {
        Ok(minuti)
    } else {
        Err("Scegli un tempo da 1 a 60 minuti.".into())
    }
}

fn durata(ms: u64) -> String {
    let secondi = ms.div_ceil(1000);
    if secondi < 60 {
        format!("{secondi} secondi")
    } else {
        let m = secondi.div_ceil(60);
        format!("{m} minut{}", if m == 1 { "o" } else { "i" })
    }
}

impl Blocco {
    fn attesa(&self, adesso: u64) -> u64 {
        // Il massimo vale anche se l'orologio del PC è stato spostato indietro
        self.attesa_fino.saturating_sub(adesso).min(ATTESA_MASSIMA_MS)
    }

    /// Controlla il PIN e aggiorna il conteggio, che va salvato in ogni caso.
    fn prova(&mut self, pin: &str, adesso: u64) -> Result<(), String> {
        let attesa = self.attesa(adesso);
        if attesa > 0 {
            return Err(format!("Troppi tentativi: riprova fra {}.", durata(attesa)));
        }
        let salvata = PasswordHash::new(&self.impronta).map_err(|_| "PIN non leggibile: usa il codice di recupero.")?;
        if Argon2::default().verify_password(pin.as_bytes(), &salvata).is_ok() {
            self.errori = 0;
            self.attesa_fino = 0;
            return Ok(());
        }
        self.errori = self.errori.saturating_add(1);
        if self.errori < TENTATIVI {
            let n = TENTATIVI - self.errori;
            return Err(format!("PIN errato. Ancora {n} tentativ{}.", if n == 1 { "o" } else { "i" }));
        }
        let raddoppi = (self.errori - TENTATIVI).min(10);
        let ms = (ATTESA_INIZIALE_MS << raddoppi).min(ATTESA_MASSIMA_MS);
        self.attesa_fino = adesso + ms;
        Err(format!("PIN errato. Riprova fra {}.", durata(ms)))
    }
}

// ─── File ─────────────────────────────────────────────────────────────────────

fn percorso(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(secure_store::cartella_dati(app)?.join(FILE_BLOCCO))
}

fn leggi(p: &Path, chiave: &[u8; CHIAVE_LEN]) -> Result<Blocco, String> {
    std::fs::read(p)
        .ok()
        .and_then(|raw| crypto::decifra(&raw, chiave).ok())
        .and_then(|t| serde_json::from_slice(&t).ok())
        .ok_or_else(|| "PIN non leggibile: usa il codice di recupero.".into())
}

fn scrivi(p: &Path, chiave: &[u8; CHIAVE_LEN], b: &Blocco) -> Result<(), String> {
    let testo = serde_json::to_vec(b).map_err(|e| e.to_string())?;
    secure_store::scrivi_atomico(p, &crypto::cifra(&testo, chiave)?)
}

/// Verifica il PIN salvando il conteggio dei tentativi: se non si può salvare
/// il PIN non vale, o i tentativi sarebbero infiniti.
fn verifica(app: &tauri::AppHandle, pin: &str) -> Result<Blocco, String> {
    let (p, chiave) = (percorso(app)?, secure_store::chiave(app)?);
    let mut b = leggi(&p, &chiave)?;
    let (prima, esito) = ((b.errori, b.attesa_fino), b.prova(pin, secure_store::epoch_ms()));
    if prima != (b.errori, b.attesa_fino) {
        scrivi(&p, &chiave, &b)?;
    }
    esito.map(|()| b)
}

// ─── Segno nel portachiavi ────────────────────────────────────────────────────

fn voce() -> Option<Entry> {
    Entry::new(PORTACHIAVI, "attivo").ok()
}

/// Lega il segno a questo archivio: se la cartella dati viene azzerata nasce
/// una chiave nuova e un segno vecchio non deve chiudere fuori nessuno.
fn impronta_chiave(chiave: &[u8; CHIAVE_LEN]) -> String {
    Sha256::digest([b"mmf-blocco".as_slice(), chiave].concat()).iter().map(|b| format!("{b:02x}")).collect()
}

/// Toglie il segno prima del file: se non ci riesce il blocco resta com'era.
fn rimuovi(app: &tauri::AppHandle) -> Result<(), String> {
    match voce().map(|v| v.delete_credential()) {
        None | Some(Ok(()) | Err(keyring::Error::NoEntry)) => {}
        Some(Err(e)) => return Err(format!("PIN non rimosso: {e}")),
    }
    let p = percorso(app)?;
    if p.exists() {
        std::fs::remove_file(p).map_err(|e| format!("PIN non rimosso: {e}"))?;
    }
    Ok(())
}

// ─── Controlli per gli altri comandi ──────────────────────────────────────────

fn attivo(app: &tauri::AppHandle) -> Result<bool, String> {
    if percorso(app)?.exists() {
        return Ok(true);
    }
    match voce().and_then(|v| v.get_password().ok()) {
        Some(segno) => Ok(segno == impronta_chiave(&secure_store::chiave(app)?)),
        None => Ok(false),
    }
}

pub fn richiedi_sbloccata(app: &tauri::AppHandle) -> Result<(), String> {
    if SBLOCCATA.load(Ordering::SeqCst) || !attivo(app)? {
        return Ok(());
    }
    Err(ERR_BLOCCATA.into())
}

/// Per ciò che deve proseguire anche durante il blocco per inattività:
/// salvataggi in coda e sincronizzazione.
pub fn richiedi_aperta(app: &tauri::AppHandle) -> Result<(), String> {
    if APERTA.load(Ordering::SeqCst) || !attivo(app)? {
        return Ok(());
    }
    Err(ERR_BLOCCATA.into())
}

/// Per il codice di recupero il PIN si chiede ogni volta, anche ad app aperta.
pub fn richiedi_pin(app: &tauri::AppHandle, pin: Option<&str>) -> Result<(), String> {
    let _uno = IN_USO.lock().unwrap_or_else(|e| e.into_inner());
    if !attivo(app)? {
        return Ok(());
    }
    // Una richiesta senza PIN non è un tentativo sbagliato
    let pin = pin.ok_or("Per vedere il codice serve il PIN.")?;
    verifica(app, pin).map(|_| ())
}

fn segna_sbloccata() {
    SBLOCCATA.store(true, Ordering::SeqCst);
    APERTA.store(true, Ordering::SeqCst);
}

// ─── Comandi ──────────────────────────────────────────────────────────────────
// `async`: l'impronta richiede qualche decimo di secondo e non deve fermare la
// finestra.

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StatoBlocco {
    attivo: bool,
    bloccata: bool,
    minuti: u32,
}

#[tauri::command(async)]
pub fn blocco_stato(app: tauri::AppHandle) -> Result<StatoBlocco, String> {
    let attivo = attivo(&app)?;
    // Un file illeggibile resta un blocco attivo: si esce col codice di recupero
    let minuti = if attivo {
        secure_store::chiave(&app).and_then(|c| leggi(&percorso(&app)?, &c)).map_or(5, |b| b.minuti)
    } else {
        5
    };
    Ok(StatoBlocco { attivo, bloccata: attivo && !SBLOCCATA.load(Ordering::SeqCst), minuti })
}

#[tauri::command(async)]
pub fn blocco_attiva(app: tauri::AppHandle, pin: String, minuti: u32) -> Result<(), String> {
    let _uno = IN_USO.lock().unwrap_or_else(|e| e.into_inner());
    if attivo(&app)? {
        return Err("Il PIN è già attivo.".into());
    }
    let b = Blocco { impronta: impronta(&pin)?, minuti: minuti_validi(minuti)?, errori: 0, attesa_fino: 0 };
    let chiave = secure_store::chiave(&app)?;
    scrivi(&percorso(&app)?, &chiave, &b)?;
    // Senza portachiavi il blocco funziona lo stesso, solo meno protetto
    if let Some(Err(e)) = voce().map(|v| v.set_password(&impronta_chiave(&chiave))) {
        log::warn!("segno del blocco non salvato: {e}");
    }
    segna_sbloccata();
    Ok(())
}

/// Cambia i minuti di inattività e, se indicato, il PIN.
#[tauri::command(async)]
pub fn blocco_modifica(app: tauri::AppHandle, pin: String, nuovo: Option<String>, minuti: u32) -> Result<(), String> {
    let _uno = IN_USO.lock().unwrap_or_else(|e| e.into_inner());
    let mut b = verifica(&app, &pin)?;
    if let Some(n) = nuovo {
        b.impronta = impronta(&n)?;
    }
    b.minuti = minuti_validi(minuti)?;
    scrivi(&percorso(&app)?, &secure_store::chiave(&app)?, &b)
}

#[tauri::command(async)]
pub fn blocco_disattiva(app: tauri::AppHandle, pin: String) -> Result<(), String> {
    let _uno = IN_USO.lock().unwrap_or_else(|e| e.into_inner());
    verifica(&app, &pin)?;
    rimuovi(&app)
}

#[tauri::command(async)]
pub fn blocco_sblocca(app: tauri::AppHandle, pin: String) -> Result<(), String> {
    let _uno = IN_USO.lock().unwrap_or_else(|e| e.into_inner());
    verifica(&app, &pin)?;
    segna_sbloccata();
    Ok(())
}

/// PIN dimenticato: il codice di recupero apre l'app e toglie il PIN.
#[tauri::command(async)]
pub fn blocco_recupera(app: tauri::AppHandle, codice: String) -> Result<(), String> {
    let _uno = IN_USO.lock().unwrap_or_else(|e| e.into_inner());
    if crypto::codice_in_chiave(codice.trim())? != secure_store::chiave(&app)? {
        return Err("Codice di recupero errato.".into());
    }
    rimuovi(&app)?;
    segna_sbloccata();
    Ok(())
}

#[tauri::command]
pub fn blocco_blocca() {
    SBLOCCATA.store(false, Ordering::SeqCst);
}

#[cfg(test)]
mod tests {
    use super::*;

    const ORA: u64 = 1_800_000_000_000;

    fn blocco(pin: &str) -> Blocco {
        Blocco { impronta: impronta(pin).unwrap(), minuti: 5, errori: 0, attesa_fino: 0 }
    }

    #[test]
    fn accetta_solo_pin_di_sole_cifre_e_non_banali() {
        for no in ["", "12345", "1234567890123", "12a456", "４８２９１７", "000000", "123456", "987654"] {
            assert!(impronta(no).is_err(), "accettato: {no}");
        }
        for si in ["482917", "112233", "135791"] {
            assert!(impronta(si).is_ok(), "rifiutato: {si}");
        }
    }

    #[test]
    fn il_pin_giusto_apre_e_azzera_gli_errori() {
        let mut b = blocco("482917");
        assert!(b.prova("482918", ORA).is_err());
        assert_eq!(b.errori, 1);
        assert!(b.prova("482917", ORA).is_ok());
        assert_eq!(b.errori, 0);
    }

    #[test]
    fn dopo_cinque_errori_non_vale_nemmeno_il_pin_giusto_finche_non_passa_il_tempo() {
        let mut b = blocco("482917");
        for _ in 0..5 {
            assert!(b.prova("111112", ORA).is_err());
        }
        assert_eq!(b.attesa(ORA), 30_000);
        assert!(b.prova("482917", ORA + 29_999).is_err());
        assert_eq!(b.errori, 5, "durante l'attesa non si contano altri errori");
        assert!(b.prova("482917", ORA + 30_000).is_ok());
    }

    #[test]
    fn l_attesa_raddoppia_fino_a_un_quarto_d_ora() {
        let mut b = blocco("482917");
        let mut ora = ORA;
        let mut attese = Vec::new();
        for _ in 0..12 {
            let _ = b.prova("111112", ora);
            attese.push(b.attesa(ora) / 1000);
            ora += b.attesa(ora);
        }
        assert_eq!(attese, [0, 0, 0, 0, 30, 60, 120, 240, 480, 900, 900, 900]);
        // Orologio spostato indietro di un anno: mai oltre il massimo
        assert_eq!(b.attesa(ORA - 31_536_000_000), 900_000);
    }

    #[test]
    fn il_file_non_contiene_il_pin_e_si_apre_solo_con_la_chiave() {
        let p = std::env::temp_dir().join(format!("mmf-blocco-{}.dat", std::process::id()));
        let chiave = crypto::genera_chiave();
        scrivi(&p, &chiave, &blocco("482917")).unwrap();
        let raw = std::fs::read(&p).unwrap();
        assert!(!raw.windows(6).any(|w| w == b"482917"));
        assert!(!raw.windows(6).any(|w| w == b"argon2"));
        assert!(leggi(&p, &crypto::genera_chiave()).is_err());
        assert!(leggi(&p, &chiave).unwrap().prova("482917", ORA).is_ok());
        std::fs::remove_file(p).unwrap();
    }
}
