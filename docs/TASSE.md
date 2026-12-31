# Sezione Tasse

Stima di pianificazione per il professionista sanitario **forfettario, in Gestione Separata INPS, coefficiente 78%**. Non sostituisce la dichiarazione e non certifica che il regime spetti. Per l'ordinario mostra solo incassi e spese.

## Dove sta cosa

| File | Ruolo |
|---|---|
| `src/lib/calcoloTasse.ts` | Regole e calcoli: funzioni pure, centesimi interi |
| `src/lib/tasseService.ts`, `src/stores/tasseStore.ts` | Lettura e scrittura nell'archivio cifrato |
| `src/features/tasse/` | Pagina, configurazione, finestre, scheda delle Impostazioni |
| `mobile/src/schermate/Tasse.tsx` | La stessa pagina nell'app per il telefono |
| `src/types/tasse.ts` | Tipi dei dati salvati |

Chiavi dell'archivio: `profiloFiscale`, `anniFiscali`, `versamentiFiscali`. Viaggiano con le copie di sicurezza e con la sincronizzazione. Un archivio appartiene a un solo professionista, quindi l'isolamento fra professionisti è quello dell'archivio.

## Da aggiornare ogni anno

`REGOLE` in `calcoloTasse.ts` contiene le aliquote INPS verificate, **2025** e **2026**. Un anno assente usa quelle dell'anno prima: la stima continua, ma è giusta solo se le aliquote non sono cambiate. L'utente le corregge in Calcolo e spese → Aliquote e valgono anche per gli anni dopo; quelle aggiunte in `REGOLE` per un anno prevalgono su quelle riprese dall'anno prima, non su quelle scritte per quell'anno. Da verificare: aliquote della Gestione Separata, soglia dei redditi da lavoro (35.000 € nel 2025 e nel 2026), limiti di 85.000 e 100.000 €, date e proroghe. Se la soglia dei redditi cambia vanno aggiornati anche i testi «35.000 €».

## Informazioni che mancano nei dati attuali

- **Data di pagamento delle fatture già registrate.** Il campo nasce con questa versione. Dove c'è, si usa la data di pagamento indicata per il Sistema TS; le altre fatture pagate sono elencate in Incassi e restano fuori dal totale finché non si indica la data.
- **Pagamenti parziali, rimborsi, note di credito, fatture annullate.** L'app conosce solo «in attesa» e «pagata». Il calcolo (`aggregaIncassi`) li gestisce già, ma non c'è dove inserirli.
- **Bollo delle fatture elettroniche.** L'app salva sempre 0 €. Quelle oltre 77,47 € vengono segnalate, non aggiunte.
- **Spese.** Un totale annuo per voce, senza data di pagamento: competenza e cassa usano lo stesso importo.
- **Altri redditi in Gestione Separata**, che potrebbero far raggiungere il massimale INPS. Non sono chiesti e il massimale non è applicato: con il solo forfettario il reddito massimo è 78.000 €, sotto il massimale.
- **Chiusura della partita IVA in corso d'anno.** I mesi di attività partono dall'apertura e arrivano a dicembre.
- **Importi della dichiarazione.** Gli acconti partono dall'imposta stimata, non dal rigo del quadro LM, e non seguono gli arrotondamenti all'euro.

## Scelte e differenze rispetto al prototipo

Il prototipo interattivo citato nella richiesta non era allegato: la sezione è costruita sul PDF e sul testo.

- Nessun dato dimostrativo e nessuna simulazione degli incassi. «Altri incassi» serve solo per compensi reali non presenti nell'app.
- La configurazione chiede anche previdenza e coefficiente: con un'altra cassa la stima si sospende.
- I mesi coperti si scelgono uno a uno e la risposta è obbligatoria, anche se è «Nessuno».
- Un anno nuovo vale subito con i dati dell'anno prima (`datiAnno`), senza configurarlo: un avviso lo dice finché non lo si salva. Se l'altra previdenza era attiva a dicembre copre tutti i mesi, altrimenti nessuno. Spese, altri incassi e fondo ripartono da zero. Superare i limiti l'anno prima non cambia da solo le risposte: l'avviso compare nell'anno in cui si superano.
- `regimeAllaData`, usato per la natura IVA del Sistema TS, segue la stessa regola: un anno non salvato vale come quello prima.
- Dopo il primo anno di attività la configurazione chiede gli F24 già pagati nell'anno: saldo dell'anno prima e acconti di quello in corso, INPS e imposta. Senza, chi inizia a usare l'app ad attività avviata vede imposta e saldi troppo alti. Diventano normali versamenti, datati alla scadenza ordinaria (30 giugno e 30 novembre) o a oggi se non è ancora passata; una voce già presente in Versamenti non si chiede di nuovo.
- Correggere profilo, spese, altri incassi o versamenti che cambiano un anno chiuso mostra prima e dopo, e chiede conferma. Per le date di pagamento mancanti si vede quanto si aggiunge a ogni anno. Modificare una singola fattura dalla pagina Fatture **non** passa dall'anteprima.
- Le scadenze tolgono i versamenti già registrati. La maggiorazione si calcola su ciò che resta, separatamente per imposta e INPS.
- Il fondo suggerito usa l'estremo prudente: 28% con imposta al 5%, 36% negli altri casi.
- Il telefono mostra la stessa pagina del PC, con le stesse funzioni: si apre dalla Home e dalle Impostazioni. Le classi `max-sm:` in `src/features/tasse/` servono solo lì, perché la finestra del PC non scende sotto i 900 px. Le finestre passano dalla cronologia, così «indietro» chiude quella aperta.

## Prove eseguite (22 dicembre 2026)

Automatiche, in `calcoloTasse.test.ts`, `tasseService.test.ts` e `fusione.test.ts`:

- esempio 2026 e caso da 40.000 €, al centesimo;
- fatture di un altro anno, rate, duplicati, rimborsi, date mancanti, bollo a 77,47 e 77,48 €;
- primo, quinto e sesto anno, mera prosecuzione, RAL che non cambia il calcolo;
- ogni motivo di sospensione, limiti di 85.000 e 100.000 €, ragguaglio ad anno, ordinario;
- importi a zero, contributi oltre il reddito, acconti in eccesso, soglie degli acconti, differimento allo 0,40% e proroga;
- storico degli anni, archivio di un altro professionista, fusione fra dispositivi.

Nel browser, con dati inventati: configurazione, annullamento, errori, riavvio senza seconda configurazione, modifica dalle Impostazioni, cambio anno, sospensione, anteprima su anno chiuso, passaggio a ordinario e ritorno, versamenti, date mancanti, tema chiaro e scuro, finestra stretta, campo della data su PC e telefono. Il 29 dicembre 2026, con dati inventati: F24 già pagati dalla configurazione e sezione sul telefono (configurazione, versamenti, altri incassi, date mancanti, «indietro», sincronizzazione nei due versi con il PC simulato; anno nuovo, con la data portata a gennaio 2027: dati ripresi dal 2026, aliquote cambiate e ripristinate).

**Non provato:** l'app installata con l'archivio cifrato reale e la sincronizzazione vera con Drive.

## Fonti

- [INPS, aliquote Gestione Separata 2026](https://www.inps.it/it/it/inps-comunica/notizie/dettaglio-news-page.news.2026.02.gestione-separata-le-aliquote-contributive-per-il-2026.html)
- [Soglia di 35.000 € e 2027](https://www.money.it/regime-forfettario-2027-soglia-35000-euro-lavoro-dipendente-pensione)
- [DDL di bilancio 2027 e regime forfettario](https://www.ecnews.it/fiscale/fisco-e-patrimonio/imposte-sul-reddito/regime-forfetario-soglie-e-lavoro-dipendente-nel-ddl-bilancio-2027/)
- [Proroga dei versamenti 2026](https://unsic.it/comunicazione/primo-piano/forfettari-proroga-versamenti-la-scadenza-slitta-al-20-luglio/)
- [Bollo riaddebitato al cliente](https://www.fiscoetasse.com/rassegna-stampa/32821-forfettari-il-bollo-riaddebitato-ai-clienti-fa-reddito.html)

Le soglie degli acconti di imposta (51,65 € e 257,52 €) vengono dalla richiesta e non sono state confermate da una fonte.
