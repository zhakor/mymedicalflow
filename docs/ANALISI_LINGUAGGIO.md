# Analisi del linguaggio: versione solo testo

**Stato: proposta del 31/12/2026, da approvare. Nell'app non c'è ancora nulla.**

Il professionista scrive o incolla la trascrizione di un campione di parlato nella cartella del paziente e l'app conta parole ed enunciati. Niente audio, niente IA, niente server.

Sostituisce, per la prima versione, il progetto «Analisi del linguaggio parlato» 1.0, che presupponeva studi, ruoli, server e schede seduta che l'app non ha.

## Prima di scrivere codice

Prova su carta con 5 campioni: trascriverli, contare con le regole qui sotto, segnare i minuti. Si procede solo se i numeri sono serviti davvero (in una relazione o in una decisione) in almeno 3 casi su 5. La soglia è una proposta: va fissata prima della prova, non dopo.

## Cosa deve decidere il committente

| # | Domanda | Proposta |
|---|---|---|
| 1 | «l'acqua» vale una parola o due? | **Due**: la lunghezza media in italiano si calcola di solito includendo gli articoli. Il progetto 1.0 ne contava una. Sulle elisioni non è stata trovata una regola scritta: è una scelta clinica |
| 2 | Un enunciato in parte incomprensibile si conta? | **No**, si esclude intero: contarne solo una parte abbasserebbe la media |
| 3 | Quali contesti elencare? | Conversazione, gioco, racconto, altro |

## Come si scrive un campione

Una riga per enunciato. La punteggiatura non conta.

| Si scrive | Significa |
|---|---|
| `P: la palla cade` | Parla il paziente. Senza `P:` vale lo stesso |
| `A: che cosa vedi?` | Parla un altro. Vale qualunque lettera singola diversa da P (`M:` per la mamma) |
| `(eh) la palla` | Ciò che sta fra parentesi non si conta: esitazioni, false partenze, ripetizioni involontarie |
| `(non pertinente)` | Una riga tutta fra parentesi è esclusa |
| `voglio xxx` | `xxx` è un tratto incomprensibile: esclude tutta la riga |

Si scrive ciò che il paziente ha detto, errori compresi. Al posto dei nomi di altre persone si usano iniziali: il promemoria sta accanto al campo.

## Regole di conteggio

1. Contano solo le righe del paziente non escluse.
2. Maiuscole e tipo di apostrofo non fanno differenza.
3. L'apostrofo fra due lettere separa due parole; all'inizio o alla fine no.
4. Le preposizioni articolate e i verbi con pronome unito valgono una parola.
5. Le parole con il trattino valgono una.
6. Forme flesse diverse sono forme diverse: «cade» e «cadono» sono due.

| Testo | Parole |
|---|---|
| l'acqua, dell'acqua | 2 |
| c'è un po' d'acqua | 6 |
| 'sto cane | 2 |
| del; dammelo; tic-tac | 1 ciascuna |
| mamma mamma | 2 |
| (la) la palla | 2 |

Misure mostrate:

| Misura | Calcolo |
|---|---|
| Enunciati | Contati su totale del paziente, con il motivo di ogni esclusione |
| Parole | Somma delle parole contate |
| Forme diverse | Parole diverse fra loro |
| Lunghezza media dell'enunciato | Parole / enunciati contati |
| Rapporto forme/parole | Forme diverse / parole. Accanto: «dipende dalla lunghezza del campione» |

Con zero enunciati contati le ultime due restano vuote, non zero. Si arrotonda solo a schermo.

## Schermate (solo PC)

**Cartella del paziente.** Una nuova `Card` «Linguaggio» dopo le Note: elenco dei campioni con data, contesto e numero di enunciati, e il pulsante «Nuovo campione». L'elenco **non mostra le misure**: affiancarle sarebbe già un confronto fra sedute.

**Finestra del campione.** Appuntamento facoltativo, fra quelli del paziente, che compila la data; data; contesto; testo. Accanto, aggiornati mentre si scrive:
- ogni riga con chi parla, le parole contate o il motivo dell'esclusione;
- un avviso sulle parentesi non chiuse e su parole intere seguite da due punti a inizio riga (`Mamma:`), che non sono riconosciute come chi parla;
- le misure.

Si salva, si modifica, si elimina con conferma. Chiudere con modifiche non salvate chiede conferma.

## Dati

Chiave `campioniLinguaggio`, array di record:

```ts
interface CampioneLinguaggio {
  id: string
  patientId: string
  appointmentId?: string
  data: string        // YYYY-MM-DD
  contesto: 'conversazione' | 'gioco' | 'racconto' | 'altro'
  testo: string       // l'unica fonte: righe e misure si ricavano da qui
  createdAt: string
  updatedAt: string
}
```

- **Le misure non si salvano**: si ricalcolano, così non possono discordare dal testo. Se un giorno le regole cambiano si aggiunge un campo con la loro versione; un record senza quel campo usa queste.
- **Non c'è storia delle revisioni**: una modifica sostituisce il testo precedente.
- **Peso**: circa 6 KB per un campione di 200 righe brevi, meno di 1 MB per 120 campioni. L'archivio si riscrive e si ricarica intero a ogni salvataggio, quindi si salva con il pulsante e non a ogni tasto.
- **Appuntamento eliminato**: il campione resta, con la sua data.

## Dove si aggancia

| File | Cosa cambia |
|---|---|
| `src/types/campioneLinguaggio.ts` | Tipo ed etichette (nuovo) |
| `src/lib/conteggioLinguaggio.ts` | Regole e misure: funzioni pure (nuovo) |
| `src/lib/campioneLinguaggioService.ts` | Lettura e scrittura tramite `storageService` (nuovo) |
| `src/features/pazienti/` | Card e finestra (nuovi), `CartellaPaziente.tsx` |
| `src/lib/pazienteService.ts` | `delete` elimina anche i campioni |
| `src/lib/eliminazionePaziente.ts` | L'avviso dice quanti campioni si eliminano |
| `src/lib/esportaPaziente.ts` | Campioni e misure in PDF e JSON; l'avviso ricorda che il testo può riportare parole di altri |
| `EsportaPazienteModal.tsx`, `mobile/src/schermate/EsportaPaziente.tsx` | L'elenco di ciò che la copia contiene |
| `src/lib/cloudService.ts` | Pulizia dopo la sincronizzazione (sotto) |
| `mobile/public/privacy.html` | Fra i dati dei pazienti compaiono le trascrizioni |
| `README.md`, `NOTE_RILASCIO.md`, `CLAUDE.md` | Descrizione, novità, struttura |

Rust, CSP, permessi e dipendenze non cambiano.

## Telefono e sincronizzazione

- La fusione lavora già su qualunque raccolta di record con `id`: il motore non cambia.
- Il telefono non mostra né modifica i campioni, ma dalla stessa cartella si esporta e si elimina un paziente. Una versione vecchia farebbe una copia incompleta e lascerebbe i campioni in archivio. Quindi **il telefono si pubblica prima del PC**.
- **Campioni senza paziente**: se il telefono elimina un paziente mentre il PC, offline, gli aggiunge un campione, il campione resta senza cartella e nessuno lo vede. Dopo ogni sincronizzazione riuscita il PC elimina i campioni il cui paziente non esiste più, e non fa nulla se l'elenco dei pazienti manca o non si legge.
- **Limite che c'è già**: se due PC modificano lo stesso campione, prevale l'altro dispositivo senza avviso (`risolviConflitti` è ancora da fare). Qui si perderebbe una trascrizione. Con un solo PC non succede.

## Uso previsto e privacy

Testo da mostrare nella finestra, e da far controllare:

> Conta parole ed enunciati di una trascrizione scritta dal professionista. Non valuta, non confronta con norme o altre sedute e non suggerisce diagnosi o terapie.

- Questa frase **non basta** a escludere che il modulo sia un dispositivo medico: conta la destinazione d'uso reale. Serve un parere specialistico **prima di darlo ad altri professionisti**.
- Per lo stesso motivo restano fuori valori per età, soglie, colori di giudizio, grafici nel tempo e percentuale di frasi corrette.
- Le trascrizioni sono dati sanitari, spesso di minori. Il professionista le aggiunge alla propria informativa e ne decide la durata: l'app non le elimina a scadenza.

## Quando è finita

1. Il campione di prova dà 4 enunciati del paziente, 3 contati, 10 parole, 6 forme, media 3,33 e rapporto 0,60:

   ```text
   A: Che cosa vedi?
   P: Io vedo la palla.
   P: La palla cadono.
   P: (Eh) prendo la palla.
   P: xxx
   ```
2. Passano tutti gli esempi delle regole di conteggio, e un campione senza righe contate dà misure vuote.
3. Eliminando un paziente spariscono i suoi campioni e non quelli di un omonimo.
4. PDF e JSON contengono i campioni di quel paziente e di nessun altro.
5. La pulizia toglie solo i campioni senza paziente e non tocca nulla se l'elenco dei pazienti non si legge.
6. Passano le quattro verifiche di `CLAUDE.md` e il percorso è provato a mano nel browser.

## Fuori da questa versione

Audio, trascrizione automatica, confronto fra sedute, relazione con approvazione, analisi dei suoni, modifica dal telefono, server.

L'IA si prova **fuori dall'app**, in locale e con audio autorizzato: se correggere la bozza richiede più tempo che trascrivere, ci si ferma lì. L'audio in archivio richiederebbe comunque file cifrati separati: 15 minuti in WAV sono circa 27 MB.

## Fonti

- Lunghezza media in parole, articoli compresi: [materiale CTS Lecco](https://www.cts-lecco.it/wp-content/uploads/2017/04/BOSISIO-PARINI-sviluppo-linguaggio-MARZO-2017.pdf). Letto solo negli estratti di ricerca.
- Software e dispositivi medici: MDCG 2019-11 rev. 1 e regola 11 del regolamento (UE) 2017/745. Letti solo in fonti secondarie: da confermare sui testi ufficiali.
