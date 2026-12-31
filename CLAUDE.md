# MyMedicalFlow

Gestionale per professionisti sanitari: app desktop Windows (Tauri) e app per il telefono (PWA) che condividono lo stesso archivio cifrato. Codice, commenti, test e messaggi di commit sono in italiano.

## Stack

- **Interfaccia**: React 18 + TypeScript + Vite + Tailwind CSS, stato con Zustand
- **Desktop**: Tauri 2; in Rust stanno cifratura, copie, blocco con PIN, accesso Google e Sistema TS
- **Telefono**: PWA in `mobile/`, che importa i servizi e i tipi del desktop (`@desktop/...`)
- **Sincronizzazione**: archivio cifrato su Google Drive, Firestore solo come puntatore e licenze

## Comandi

```bash
npm run dev            # desktop nel browser: localStorage, niente parte nativa né accesso Google
npm run tauri:dev      # desktop nella finestra nativa
npm run mobile:dev     # telefono con dati di esempio, porta 5180
```

Verifiche da eseguire dopo ogni modifica:

```bash
npx tsc --noEmit
npx tsc -p mobile --noEmit
npm test
cargo test --manifest-path src-tauri/Cargo.toml --lib
```

I test Firestore risultano "skipped" con `npm test`: servono l'emulatore e Java (`npm run test:firestore`).

## Struttura

```
src/
  app/          → App.tsx: avvio, stati iniziali, router
  pages/        → una pagina per voce di menu, più SetupPage e CopieSetupPage
  features/     → interfaccia per area (fatture, pazienti, appuntamenti, tasse, blocco, backup, ...)
  components/   → layout/ e ui/ (Button, Input, Select, Card, Badge, Schede, Movimento)
                  Animazioni: solo i componenti e i tempi di ui/Movimento.tsx; ogni finestra
                  usa Finestra + Pannello dentro AnimatePresence, così in uscita non si riclicca
  lib/          → servizi e calcoli, con i test accanto (*.test.ts)
  stores/       → store Zustand
  sync/         → motore di sincronizzazione, fusione a tre vie, Drive, Firestore, numerazione
  types/        → tipi e regole pure del dominio
mobile/src/     → schermate/, componenti/, dati/ (archivio, chiave, accesso Google, demo)
src-tauri/src/
  crypto.rs, secure_store.rs → chiave, archivio cifrato, copie
  blocco.rs, google.rs, stampa.rs
  sistema_ts/   → SOAP, XML, cifratura dei campi, credenziali, simulazione
docs/           → CR_SINCRONIZZAZIONE_MOBILE.md, TASSE.md, ANALISI_LINGUAGGIO.md (proposta): decisioni, limiti e fonti
```

## Avvio del desktop

1. Chiave locale: se non si legge, schermata del codice di recupero
2. Blocco con PIN, se attivo
3. Apertura dell'archivio cifrato
4. Verifica dell'abbonamento, valida 30 giorni (solo in Tauri)
5. Profilo incompleto → SetupPage; copie non configurate → CopieSetupPage; altrimenti Dashboard

## Persistenza

- Si passa sempre da `storageService`: API sincrona su una cache in memoria, scritta nell'archivio cifrato da Rust. Nel browser usa localStorage.
- Sul telefono un alias di Vite sostituisce `./storageService` con `mobile/src/dati/archivio.ts`: nei servizi di `src/lib` va importato con quel percorso relativo.
- Le raccolte sono array di record con `id` e `updatedAt`: la fusione tra dispositivi lavora record per record.
- Un servizio di `src/lib` vale per PC e telefono: le regole comuni vanno lì, non nei componenti.

## Fatture e Sistema TS

- Due serie di numeri per anno: `3/2026` le cartacee, `3E/2026` le elettroniche. La serie si legge dal numero (`leggiNumeroFattura`), non dal tipo: le elettroniche emesse prima della separazione non hanno la `E` e non si rinumerano.
- `issueDate` identifica la fattura: è la data sul Word (`[data_odierna]`) e la data del documento inviato. `dataPagamento` decide l'anno fiscale (principio di cassa).
- Natura IVA dal regime dell'anno della fattura (`tasseService.regimeAllaData`; un anno non ancora salvato segue quello prima): N2.2 forfettario, N4 ordinario. Aliquota e natura sono due campi, almeno uno obbligatorio; compilati entrambi si inviano entrambi, per scelta del committente, anche se il tracciato li dichiara alternativi (`xs:choice`, scarto S054).
- Il bollo si somma alla prestazione nella stessa voce `SP`: non è una voce a parte.
- Se un documento è sul Sistema TS lo dice `presenteSulSistemaTs` (ultima operazione riuscita), non lo stato: dopo una variazione fallita lo stato è `errore`, ma il documento è ancora là.
- Una fattura presente sul Sistema TS non si elimina. Il telefono non trasmette.
- Un esito incerto (timeout, errore del server) non va mai ritentato da solo: creerebbe un duplicato.
- **Mai trasmettere in produzione durante lo sviluppo**: ogni invio è una spesa reale. In debug l'ambiente è `Locale`; `MYMEDICALFLOW_STS_AMBIENTE` lo cambia. Non lanciare `examples/invio_produzione.rs`.
- Il certificato `resources/sistema_ts/SanitelCF.cer` scade il 23/01/2027 e va sostituito con quello nuovo del ministero.

## Da aggiornare ogni anno

`REGOLE` in `src/lib/calcoloTasse.ts` contiene le aliquote INPS verificate, 2025 e 2026. Un anno assente usa quelle dell'anno prima, salvo quelle scritte dall'utente: la stima non si ferma, ma le aliquote nuove vanno aggiunte. Cosa verificare è in `docs/TASSE.md`.

## Dati e segreti

- Nei test, nei dati di esempio e nelle schermate solo nomi inventati.
- `.env.local`, chiavi di firma e utenze del Sistema TS non entrano nel repository.
- Le credenziali del Sistema TS stanno nel portachiavi e non tornano mai all'interfaccia.

## Rilascio

- Le novità si scrivono in `NOTE_RILASCIO.md` in testo semplice, senza `#` né `**`: compaiono così nell'app.
- I numeri di versione li cambia solo `npm run release -- X.Y.Z` (Windows, da `main`). Il tag avvia la pipeline, che crea una release in bozza.
- Il telefono si pubblica a parte con `npm run mobile:pubblica`.
- Quando cambiano comandi, struttura o regole qui descritte, aggiorna questo file e `README.md`.

# Regole di utilizzo

# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.
