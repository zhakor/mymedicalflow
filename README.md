# MyMedicalFlow

Gestionale per professionisti sanitari: app desktop per Windows, con un'app per il telefono collegata.

I dati restano in un archivio cifrato sul tuo computer. Internet serve per verificare l'abbonamento, per gli invii al Sistema Tessera Sanitaria, per gli aggiornamenti e, se la attivi, per la sincronizzazione con il telefono.

![MyMedicalFlow](docs/copertina_app.png)

---

## Download

[![Ultima versione](https://img.shields.io/github/v/release/zhakor/mymedicalflow?label=ultima%20versione)](https://github.com/zhakor/mymedicalflow/releases/latest)

Scarica l'ultima versione dalla pagina **[Releases](https://github.com/zhakor/mymedicalflow/releases/latest)**:

| File | Tipo | Piattaforma |
|---|---|---|
| `MyMedicalFlow_<versione>_x64-setup.exe` | Installer NSIS (.exe) | Windows 64-bit |
| `MyMedicalFlow_<versione>_x64_en-US.msi` | Installer MSI | Windows 64-bit |

Chi ha già l'app installata riceve la proposta di aggiornamento all'avvio.

All'avvio l'app chiede l'accesso con un account Google abilitato. La verifica vale 30 giorni: in quel periodo l'app funziona anche senza internet.

---

## Funzionalità

- **Pazienti**: anagrafica, cartella, giorno fisso, esportazione di tutti i dati in PDF o JSON
- **Appuntamenti**: calendario, serie settimanali, presenze, servizi personalizzati
- **Fatture**: cartacee, generate in Word dal tuo modello, ed elettroniche, con il PDF allegato; elenco esportabile in PDF
- **Sistema Tessera Sanitaria**: invio, variazione e cancellazione delle spese (solo dal PC)
- **Tasse**: stima di imposta, contributi e scadenze per il forfettario in Gestione Separata INPS (vedi [docs/TASSE.md](docs/TASSE.md)). È una stima, non sostituisce il commercialista
- **App per il telefono**: pazienti, agenda, fatture e tasse, sincronizzati tramite il tuo Google Drive
- **Sicurezza**: archivio cifrato, blocco con PIN, copie di sicurezza cifrate, codice di recupero
- Tema chiaro e scuro

---

## Dove stanno i dati

| Dato | Dove |
|---|---|
| Pazienti, appuntamenti, fatture, dati fiscali | Archivio cifrato (AES-256-GCM) nella cartella dati dell'app |
| Copie di sicurezza | File `.mmfbak` cifrati; restano le 5 più recenti per destinazione |
| Credenziali del Sistema TS | Portachiavi del sistema operativo, mai nell'archivio né nelle copie |
| Archivio sincronizzato (facoltativo) | Google Drive del professionista, cifrato |
| Modello Word, se la sincronizzazione è attiva | Google Drive del professionista, **non cifrato** |
| Licenza e puntatore all'ultima versione dell'archivio | Firestore: nessun dato di pazienti o fatture |

> **Conserva il codice di recupero fuori dal PC.** È l'unico modo per aprire le copie su un altro computer: se lo perdi e il PC si guasta, i dati non sono recuperabili.

---

## Sviluppo

### Requisiti

| Strumento | Versione | Download |
|---|---|---|
| Node.js | 20 o successiva | https://nodejs.org |
| Rust + Cargo | stabile | https://rustup.rs |
| Visual Studio Build Tools | 2019 o successiva | https://visualstudio.microsoft.com/visual-cpp-build-tools/ |

Durante l'installazione di Visual Studio Build Tools seleziona **"Sviluppo di applicazioni desktop con C++"**.

Gli installer vengono prodotti e distribuiti solo per Windows.

### Avvio

```bash
git clone https://github.com/zhakor/mymedicalflow.git
cd mymedicalflow
npm install
```

| Comando | Cosa fa |
|---|---|
| `npm run dev` | App desktop nel browser, senza la parte nativa e senza accesso Google |
| `npm run tauri:dev` | App desktop nella sua finestra |
| `npm run mobile:dev` | App del telefono con dati di esempio, su `http://localhost:5180` |
| `npm test` | Test TypeScript |
| `npm run test:firestore` | Test delle regole Firestore, con l'emulatore (serve Java) |
| `cargo test --manifest-path src-tauri/Cargo.toml --lib` | Test Rust |
| `npm run tauri:build` | Installer, in `src-tauri/target/release/bundle/` |

### Configurazione

La build di produzione si ferma se mancano questi valori, da mettere in `.env.local` nella radice (escluso da git) o nei secrets della pipeline:

`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_GOOGLE_CLIENT_ID_DESKTOP`, `GOOGLE_CLIENT_SECRET_DESKTOP`

---

## Pubblicare una nuova versione

1. Scrivi le novità in `NOTE_RILASCIO.md` e committale. È il testo che gli utenti
   vedono nella finestra di aggiornamento dell'app: scrivilo come testo semplice,
   con elenchi `- ` o `• `, senza titoli `#` né grassetti `**`, che l'app
   mostrerebbe come simboli.
2. Da `main` aggiornato, su Windows, lancia `npm run release -- 1.2.3` con il
   numero della nuova versione. Per provare senza pubblicare:
   `npm run release -- 1.2.3 -SoloVerifica`. **Non cambiare a mano i numeri di
   versione**: li allinea lo script, che si ferma se li trova già aggiornati o se
   le note non sono cambiate dall'ultimo rilascio.
3. Al termine della pipeline la release è in bozza. Controlla che ci siano
   `latest.json` e i file `.sig`, poi premi "Publish release": fino ad allora
   nessuno riceve l'aggiornamento.
4. L'app del telefono si pubblica a parte, con `npm run mobile:pubblica`.

---

## Stack tecnico

- [Tauri 2](https://tauri.app) e [Rust](https://www.rust-lang.org) — app desktop, cifratura, Sistema TS
- [React 18](https://react.dev) + [TypeScript](https://www.typescriptlang.org) — interfaccia
- [Vite](https://vitejs.dev), [Tailwind CSS](https://tailwindcss.com), [Zustand](https://zustand-demo.pmnd.rs)
- [Firebase](https://firebase.google.com) — accesso, licenze, avvisi di sincronizzazione

---

## Template fatture (.docx)

Il template deve essere un file `.docx` (Word) che usa la sintassi `[nome_placeholder]` per i campi variabili.

### Placeholder disponibili

| Placeholder | Contenuto |
|---|---|
| `[genere]` | `o` (maschio) / `a` (femmina) / `*` (altro) |
| `[nome_cognome]` | Nome e cognome del paziente |
| `[cod_fiscale]` | Codice fiscale del paziente |
| `[indirizzo]` | Indirizzo del paziente |
| `[cap]` | CAP del paziente |
| `[citta]` | Città del paziente |
| `[prov]` | Provincia (sigla) del paziente |
| `[data_odierna]` | Data di emissione della fattura (es. `04 maggio 2026`). Il nome è rimasto quello storico per non dover cambiare i modelli |
| `[numero_fattura]` | Numero fattura |
| `[desc]` | Descrizione della prestazione |
| `[importo]` | Importo in € (es. `120,00`) |
| `[bollo]` | Importo bollo (es. `2,00`, oppure `0,00` se assente) |
| `[num_bollo]` | Numero seriale del bollo (stringa vuota se assente) |
| `[totale_bollo_fattura]` | Importo + bollo (es. `122,00`) |

### Esempio

Nel documento Word scrivi:

```
Fattura n. [numero_fattura] del [data_odierna]

Paziente: [nome_cognome]
Codice fiscale: [cod_fiscale]
Indirizzo: [indirizzo] - [cap] [citta] ([prov])

Prestazione: [desc]

Importo: € [importo]
Bollo: € [bollo]  (n. [num_bollo])
Totale: € [totale_bollo_fattura]
```

I tag non riconosciuti vengono sostituiti con una stringa vuota senza generare errori.

Se il paziente si oppone all'invio al Sistema TS, l'annotazione viene aggiunta da sola in fondo al documento: non serve un placeholder.

---

## Licenza

[MyMedicalFlow Non-Commercial License](LICENSE). L'uso all'interno di un'attività professionale o commerciale richiede l'autorizzazione scritta dell'autore.
