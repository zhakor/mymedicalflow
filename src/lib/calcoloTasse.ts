/**
 * Calcoli della sezione Tasse: una stima per il professionista sanitario
 * forfettario in Gestione Separata, coefficiente 78%. Solo funzioni pure, in
 * centesimi interi. Regole, limiti e fonti sono in `docs/TASSE.md`.
 */

import type { Invoice } from '../types/fattura'
import type { AliquoteInps, AnnoFiscale, DatiFiscali, ProfiloFiscale, Versamento } from '../types/tasse'

// ─── Regole per anno ──────────────────────────────────────────────────────────

const PRIMO_ANNO = 2025

/** Aliquote INPS verificate. Un anno assente usa quelle dell'anno prima. */
const REGOLE: Record<number, AliquoteInps | undefined> = {
  2025: { ridotta: 2400, piena: 2607 },
  2026: { ridotta: 2400, piena: 2607 },
}

/** Quelle scritte dall'utente, poi quelle verificate, poi quelle dell'anno prima. */
export function aliquoteInps(anno: number, anni: AnnoFiscale[]): AliquoteInps | undefined {
  if (anno < PRIMO_ANNO) return undefined
  return anni.find((a) => a.id === String(anno))?.aliquoteInps ?? REGOLE[anno] ?? aliquoteInps(anno - 1, anni)
}

const TUTTI_I_MESI = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]

/**
 * I dati di un anno. Finché non si salvano i suoi valgono quelli dell'ultimo
 * anno precedente: l'utente corregge solo ciò che è cambiato. L'altra
 * previdenza ancora attiva a dicembre continua per tutto l'anno nuovo.
 */
export function datiAnno(anno: number, anni: AnnoFiscale[]): AnnoFiscale | undefined {
  const proprio = anni.find((a) => a.id === String(anno))
  if (proprio) return proprio
  const [prima] = anni.filter((a) => Number(a.id) < anno).sort((a, b) => Number(b.id) - Number(a.id))
  if (!prima) return undefined
  const f = prima.forfettario
  return {
    id: String(anno),
    regime: prima.regime,
    occupazione: prima.occupazione,
    ral: prima.ral,
    forfettario: f && {
      ...f,
      compensiPrecedenti: f.compensiPrecedenti === 'non_applicabile' ? 'entro' : f.compensiPrecedenti,
      prevalenza: f.prevalenza === 'anno_corrente' ? 'anno_precedente' : f.prevalenza,
      mesiCoperti: f.mesiCoperti.includes(12) ? TUTTI_I_MESI : [],
      accontiInps: 'uguale',
    },
    spese: {},
    incassiEsterni: 0,
    accantonato: 0,
  }
}

const COEFFICIENTE = 78
/** Oltre questo importo il forfettario finisce dall'anno dopo. */
const LIMITE_PERMANENZA = 85_000_00
/** Oltre questo importo il forfettario finisce subito. */
const LIMITE_USCITA = 100_000_00
const SOGLIA_BOLLO = 77_47
export const COSTO_BOLLO = 2_00

// ─── Aritmetica ───────────────────────────────────────────────────────────────

/** centesimi × parti / totale, al centesimo più vicino, senza passare da decimali. */
export function quota(centesimi: number, parti: number, totale: number): number {
  const doppio = 2 * centesimi * parti + totale
  return (doppio - (doppio % (2 * totale))) / (2 * totale)
}

/** Da «1.234,56» a centesimi; null se non è un importo valido. Vuoto vale zero. */
export function leggiImporto(testo: string): number | null {
  let t = testo.replace(/[\s€]/g, '')
  if (t === '') return 0
  if (t.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.')
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(t)) return null
  const [interi, decimali = ''] = t.split('.')
  return Number(interi) * 100 + Number(decimali.padEnd(2, '0'))
}

const somma = (valori: number[]) => valori.reduce((t, v) => t + v, 0)
export const annoDi = (iso: string) => Number(iso.slice(0, 4))
const meseDi = (iso: string) => Number(iso.slice(5, 7))
const inCentesimi = (euro: number) => Math.round(euro * 100)

// ─── Incassi ──────────────────────────────────────────────────────────────────

export interface Movimento {
  id: string
  /** Solo i `settled` contano. */
  status: 'settled' | 'pending' | 'void'
  paidAt?: string
  /** Negativo per uno storno o un rimborso. */
  cents: number
}

export interface Documento {
  id: string
  issuedAt: string
  stampApplicable: boolean
  nonVatCents: number
}

export interface Incassi {
  /** Dodici totali, da gennaio a dicembre. */
  mesi: number[]
  totale: number
  /** Documenti dell'anno soggetti a bollo. */
  bolli: number
  /** Movimenti confermati senza data: non sono nel totale. */
  senzaData: string[]
}

/** Principio di cassa: conta la data di pagamento, e ogni movimento una volta sola. */
export function aggregaIncassi(anno: number, movimenti: Movimento[], documenti: Documento[]): Incassi {
  const mesi = Array<number>(12).fill(0)
  const senzaData: string[] = []
  const confermati = new Map(movimenti.filter((m) => m.status === 'settled').map((m) => [m.id, m]))
  for (const m of confermati.values()) {
    if (!m.paidAt) senzaData.push(m.id)
    else if (annoDi(m.paidAt) === anno) mesi[meseDi(m.paidAt) - 1] += m.cents
  }
  const soggetti = documenti.filter(
    (d) => annoDi(d.issuedAt) === anno && d.stampApplicable && d.nonVatCents > SOGLIA_BOLLO,
  )
  return { mesi, totale: somma(mesi), bolli: new Set(soggetti.map((d) => d.id)).size, senzaData }
}

/** Giorno dell'incasso: quello della fattura, o quello già indicato per il Sistema TS. */
const dataIncasso = (f: Invoice): string | undefined => f.dataPagamento || f.sistemaTs?.dataPagamento || undefined

/**
 * Nell'app una fattura si paga in una volta sola: un movimento per fattura. Il
 * bollo riaddebitato al paziente fa parte del compenso (risposta AdE 428/2022).
 */
export function incassiDaFatture(anno: number, fatture: Invoice[]): Incassi {
  return aggregaIncassi(
    anno,
    fatture
      // Una fattura emessa dopo quell'anno non può essere una sua lacuna
      .filter((f) => dataIncasso(f) || annoDi(f.issueDate) <= anno)
      .map((f) => ({
        id: f.id,
        status: f.status === 'pagata' ? 'settled' : 'pending',
        paidAt: dataIncasso(f),
        cents: inCentesimi(f.amount) + inCentesimi(f.stampDuty ?? 0),
      })),
    fatture.map((f) => ({
      id: f.id,
      issuedAt: f.issueDate,
      stampApplicable: f.stampDuty > 0,
      nonVatCents: inCentesimi(f.amount),
    })),
  )
}

// ─── Stima dell'anno ──────────────────────────────────────────────────────────

export interface Stima {
  aliquota: 5 | 15
  aliquoteInps: AliquoteInps
  redditoLordo: number
  mesiAttivi: number
  mesiCoperti: number
  baseRidotta: number
  basePiena: number
  inpsMaturata: number
  /** Contributi pagati nell'anno, saldo e acconti: sono quelli che si deducono. */
  inpsVersata: number
  impostaVersata: number
  imponibile: number
  /** Contributi versati oltre il reddito: si segnalano, non si compensano. */
  contributiEccedenti: number
  imposta: number
  netto: number
  cassa: number
  /** Onere maturato meno gli acconti dello stesso anno, mai sotto zero. */
  saldoImposta: number
  saldoInps: number
  creditoImposta: number
  creditoInps: number
  /** Primo e secondo acconto per l'anno dopo; null se non determinabili. */
  accontiImposta: [number, number] | null
  accontiInps: [number, number] | null
}

export interface Situazione {
  anno: number
  stato: 'stima' | 'ordinario' | 'sospesa' | 'da_verificare'
  incassato: number
  bolli: number
  totaleSpese: number
  /** Perché la stima è sospesa. */
  motivi: string[]
  /** Cose da controllare, con la stima comunque visibile. */
  avvisi: string[]
  stima: Stima | null
}

const versati = (v: Versamento[], filtro: Partial<Versamento>) =>
  somma(
    v
      .filter((x) => (Object.keys(filtro) as (keyof Versamento)[]).every((k) => x[k] === filtro[k]))
      .map((x) => x.centesimi),
  )

/** Sotto 51,65 € niente acconto, fino a 257,52 € tutto a novembre, oltre in due quote. */
export function accontiImposta(imposta: number, ripartizione: '50_50' | '40_60'): [number, number] {
  if (imposta < 51_65) return [0, 0]
  if (imposta <= 257_52) return [0, imposta]
  const primo = quota(imposta, ripartizione === '40_60' ? 40 : 50, 100)
  return [primo, imposta - primo]
}

/** Compensi dell'anno di apertura rapportati a dodici mesi. */
function ragguagliati(incassato: number, anno: number, apertura: string): number {
  if (annoDi(apertura) !== anno) return incassato
  const giorno = 86_400_000
  const fine = Date.UTC(anno + 1, 0, 1)
  return quota(incassato, (fine - Date.UTC(anno, 0, 1)) / giorno, (fine - Date.parse(apertura)) / giorno)
}

export function calcolaAnno(anno: number, dati: DatiFiscali, incassi: Incassi): Situazione {
  const { profilo, versamenti } = dati
  const scelte = datiAnno(anno, dati.anni)
  const incassato = incassi.totale + (scelte?.incassiEsterni ?? 0)
  const totaleSpese = somma(Object.values(scelte?.spese ?? {})) + incassi.bolli * COSTO_BOLLO
  const base = { anno, incassato, bolli: incassi.bolli, totaleSpese, motivi: [], avvisi: [], stima: null }

  if (!profilo || !scelte) return { ...base, stato: 'da_verificare' }
  if (scelte.regime === 'ordinario') return { ...base, stato: 'ordinario' }

  const f = scelte.forfettario
  if (!f) return { ...base, stato: 'da_verificare' }
  const regole = aliquoteInps(anno, dati.anni)
  const motivi = motiviSospensione(anno, profilo, f, incassato, !!regole)
  if (!regole || motivi.length > 0) return { ...base, stato: 'sospesa', motivi }

  // Reddito e contributi maturati
  const redditoLordo = quota(incassato, COEFFICIENTE, 100)
  const primoMese = annoDi(profilo.aperturaPiva) === anno ? meseDi(profilo.aperturaPiva) : 1
  const mesiAttivi = 13 - primoMese
  const mesiCoperti = f.mesiCoperti.filter((m) => m >= primoMese).length
  const baseRidotta = quota(redditoLordo, mesiCoperti, mesiAttivi)
  const basePiena = redditoLordo - baseRidotta
  const inpsMaturata = quota(baseRidotta, regole.ridotta, 10_000) + quota(basePiena, regole.piena, 10_000)

  // Imposta: si deducono i contributi pagati nell'anno, non quelli maturati
  const pagatiNellAnno = versamenti.filter((v) => annoDi(v.data) === anno)
  const inpsVersata = versati(pagatiNellAnno, { ente: 'inps' })
  const impostaVersata = versati(pagatiNellAnno, { ente: 'imposta' })
  const imponibile = Math.max(0, redditoLordo - inpsVersata)
  const agevolata = profilo.requisitiAgevolata && !profilo.prosecuzione && anno - annoDi(profilo.aperturaPiva) < 5
  const aliquota = agevolata ? 5 : 15
  const imposta = quota(imponibile, aliquota, 100)

  // Saldo: contano solo gli acconti versati per quest'anno
  const acconti = (ente: Versamento['ente']) => versati(versamenti, { ente, causale: 'acconto', annoRiferimento: anno })
  const differenzaImposta = imposta - acconti('imposta')
  const differenzaInps = inpsMaturata - acconti('inps')

  // Acconti dell'anno dopo, se il regime prosegue
  const annualizzato = ragguagliati(incassato, anno, profilo.aperturaPiva)
  const esceDopo = annualizzato > LIMITE_PERMANENZA || f.prevalenza === 'anno_corrente'
  let inpsRiferimento = inpsMaturata
  if (f.accontiInps === 'ridotta') inpsRiferimento = quota(redditoLordo, regole.ridotta, 10_000)
  if (f.accontiInps === 'piena') inpsRiferimento = quota(redditoLordo, regole.piena, 10_000)
  const accontoInps = quota(inpsRiferimento, 80, 100)
  const primoInps = quota(accontoInps, 1, 2)

  const avvisi: string[] = []
  if (annualizzato > LIMITE_PERMANENZA) {
    const soggetto = annualizzato === incassato ? 'Gli incassi superano' : 'Rapportati ad anno, gli incassi superano'
    avvisi.push(`${soggetto} 85.000 €: dal ${anno + 1} potresti uscire dal forfettario. Gli acconti ${anno + 1} non sono stimati.`)
  }
  if (f.prevalenza === 'anno_corrente') {
    avvisi.push(
      `L'attività prevalente verso datori o ex datori nel ${anno} può escluderti dal forfettario dal ${anno + 1}. Gli acconti ${anno + 1} non sono stimati.`,
    )
  }
  if (redditoLordo > 0 && inpsVersata === 0 && annoDi(profilo.aperturaPiva) < anno) {
    avvisi.push(`Non risultano contributi INPS versati nel ${anno}. Se li hai pagati aggiungili in Versamenti: riducono l'imposta.`)
  }

  return {
    ...base,
    stato: 'stima',
    avvisi,
    stima: {
      aliquota,
      aliquoteInps: regole,
      redditoLordo,
      mesiAttivi,
      mesiCoperti,
      baseRidotta,
      basePiena,
      inpsMaturata,
      inpsVersata,
      impostaVersata,
      imponibile,
      contributiEccedenti: Math.max(0, inpsVersata - redditoLordo),
      imposta,
      netto: incassato - inpsMaturata - imposta - totaleSpese,
      cassa: incassato - impostaVersata - inpsVersata - totaleSpese,
      saldoImposta: Math.max(0, differenzaImposta),
      saldoInps: Math.max(0, differenzaInps),
      creditoImposta: Math.max(0, -differenzaImposta),
      creditoInps: Math.max(0, -differenzaInps),
      accontiImposta: esceDopo ? null : accontiImposta(imposta, f.accontiImposta),
      accontiInps: esceDopo ? null : [primoInps, accontoInps - primoInps],
    },
  }
}

function motiviSospensione(
  anno: number,
  profilo: ProfiloFiscale,
  f: NonNullable<AnnoFiscale['forfettario']>,
  incassato: number,
  regolePresenti: boolean,
): string[] {
  const motivi: string[] = []
  if (annoDi(profilo.aperturaPiva) > anno) motivi.push(`La partita IVA risulta aperta dopo il ${anno}.`)
  if (!regolePresenti) {
    motivi.push(`Le aliquote del ${anno} non sono nell'app: la stima parte dal ${PRIMO_ANNO}.`)
  }
  if (profilo.inquadramento === 'altro') {
    motivi.push("La stima vale solo per la Gestione Separata INPS con coefficiente 78%. Per un'altra cassa o un altro coefficiente chiedi al commercialista.")
  }
  if (f.redditiPrecedenti === 'oltre' && !f.cessazioneVerificata) {
    motivi.push(`I redditi da lavoro del ${anno - 1} superano 35.000 € e la cessazione del rapporto non è verificata: il forfettario potrebbe non spettare.`)
  }
  if (f.compensiPrecedenti === 'oltre') {
    motivi.push(`I compensi del ${anno - 1} superano 85.000 €: il forfettario potrebbe non spettare per il ${anno}.`)
  }
  if (f.prevalenza === 'anno_precedente') {
    motivi.push(`Nel ${anno - 1} l'attività era prevalente verso datori o ex datori: il forfettario potrebbe non spettare per il ${anno}.`)
  }
  if (incassato > LIMITE_USCITA) {
    motivi.push(`Gli incassi del ${anno} superano 100.000 €: si esce dal forfettario in corso d'anno.`)
  }
  return motivi
}

// ─── Scadenze ─────────────────────────────────────────────────────────────────

export interface Termine {
  id: string
  etichetta: string
  /** Maggiorazione in decimillesimi: 40 = 0,40%. */
  maggiorazione: number
}

/** Quando si può pagare il saldo. Nel 2026 c'è anche la proroga del DL 89/2026. */
export function terminiSaldo(annoPagamento: number): Termine[] {
  const proroga = annoPagamento === 2026
  return [
    { id: '06-30', etichetta: '30 giugno', maggiorazione: 0 },
    ...(proroga ? [{ id: '07-20', etichetta: '20 luglio (proroga)', maggiorazione: 0 }] : []),
    { id: '07-30', etichetta: '30 luglio, +0,40%', maggiorazione: 40 },
    ...(proroga ? [{ id: '08-20', etichetta: '20 agosto (proroga), +0,80%', maggiorazione: 80 }] : []),
  ]
}

export interface Scadenza {
  imposta: number
  inps: number
  maggiorazione: number
  totale: number
  /** Quanto risulta già pagato di questa scadenza. */
  versato: number
}

/**
 * Le due scadenze dell'anno dopo, al netto di quanto già versato: i pagamenti
 * registrati valgono più della proiezione. Gli acconti pagati coprono prima
 * la prima quota, poi la seconda.
 */
export function calcolaScadenze(
  s: Stima,
  anno: number,
  versamenti: Versamento[],
  termine: Termine,
): [Scadenza, Scadenza] {
  function residui(ente: Versamento['ente'], saldo: number, acconti: [number, number] | null) {
    const saldoPagato = Math.min(saldo, versati(versamenti, { ente, causale: 'saldo', annoRiferimento: anno }))
    const [primo, secondo] = acconti ?? [0, 0]
    const pagato = versati(versamenti, { ente, causale: 'acconto', annoRiferimento: anno + 1 })
    const primoPagato = Math.min(primo, pagato)
    const secondoPagato = Math.min(secondo, pagato - primoPagato)
    return {
      prima: saldo + primo - saldoPagato - primoPagato,
      seconda: secondo - secondoPagato,
      versatoPrima: saldoPagato + primoPagato,
      versatoSeconda: secondoPagato,
    }
  }
  const imposta = residui('imposta', s.saldoImposta, s.accontiImposta)
  const inps = residui('inps', s.saldoInps, s.accontiInps)
  const maggiorazione =
    quota(imposta.prima, termine.maggiorazione, 10_000) + quota(inps.prima, termine.maggiorazione, 10_000)
  return [
    {
      imposta: imposta.prima,
      inps: inps.prima,
      maggiorazione,
      totale: imposta.prima + inps.prima + maggiorazione,
      versato: imposta.versatoPrima + inps.versatoPrima,
    },
    {
      imposta: imposta.seconda,
      inps: inps.seconda,
      maggiorazione: 0,
      totale: imposta.seconda + inps.seconda,
      versato: imposta.versatoSeconda + inps.versatoSeconda,
    },
  ]
}

// ─── F24 già pagati, dalla configurazione ─────────────────────────────────────

export interface VoceF24 {
  id: 'saldoInps' | 'accontiInps' | 'saldoImposta' | 'accontiImposta'
  ente: Versamento['ente']
  causale: Versamento['causale']
  annoRiferimento: number
  /** Scadenza ordinaria, usata come data del pagamento. */
  scadenza: string
}

/** Cosa si paga con gli F24 in un anno: il saldo dell'anno prima e gli acconti di quello in corso. */
export const vociF24 = (anno: number): VoceF24[] => [
  { id: 'saldoInps', ente: 'inps', causale: 'saldo', annoRiferimento: anno - 1, scadenza: `${anno}-06-30` },
  { id: 'accontiInps', ente: 'inps', causale: 'acconto', annoRiferimento: anno, scadenza: `${anno}-11-30` },
  { id: 'saldoImposta', ente: 'imposta', causale: 'saldo', annoRiferimento: anno - 1, scadenza: `${anno}-06-30` },
  { id: 'accontiImposta', ente: 'imposta', causale: 'acconto', annoRiferimento: anno, scadenza: `${anno}-11-30` },
]

/** Quanto risulta già registrato, fra i pagamenti di quell'anno, per una voce. */
export const giaRegistrato = (versamenti: Versamento[], anno: number, { ente, causale, annoRiferimento }: VoceF24): number =>
  versati(
    versamenti.filter((v) => annoDi(v.data) === anno),
    { ente, causale, annoRiferimento },
  )

/**
 * Registra come versamenti gli importi scritti nella configurazione. Una voce
 * che ha già dei versamenti si lascia com'è: sommarla la conterebbe due volte.
 */
export function aggiungiF24(
  versamenti: Versamento[],
  anno: number,
  importi: Partial<Record<VoceF24['id'], number>>,
  oggi: string,
  nuovoId: () => string,
): Versamento[] {
  const nuovi = vociF24(anno)
    .filter((voce) => (importi[voce.id] ?? 0) > 0 && giaRegistrato(versamenti, anno, voce) === 0)
    .map(({ id, ente, causale, annoRiferimento, scadenza }) => ({
      id: nuovoId(),
      // Un pagamento già fatto non può avere una data futura
      data: scadenza < oggi ? scadenza : oggi,
      centesimi: importi[id]!,
      ente,
      causale,
      annoRiferimento,
    }))
  return [...versamenti, ...nuovi]
}

// ─── Rettifiche sugli anni chiusi ─────────────────────────────────────────────

export interface Rettifica {
  anno: number
  voce: string
  /** null quando la stima non è disponibile. */
  prima: number | null
  dopo: number | null
}

/**
 * Cosa cambia negli anni già chiusi se si salva `dopo`: dal primo configurato
 * in poi, anche quelli mai salvati, che seguono l'anno prima.
 */
export function rettificheAnniChiusi(
  prima: DatiFiscali,
  dopo: DatiFiscali,
  annoCorrente: number,
  incassiDi: (anno: number) => Incassi,
): Rettifica[] {
  const voci: [string, (s: Situazione) => number | null][] = [
    ['Incassato', (s) => s.incassato],
    ['Contributi INPS', (s) => s.stima?.inpsMaturata ?? null],
    ['Imposta sostitutiva', (s) => s.stima?.imposta ?? null],
    ['Spese', (s) => s.totaleSpese],
    ['Saldo da versare', (s) => (s.stima ? s.stima.saldoImposta + s.stima.saldoInps : null)],
  ]
  const primo = Math.min(...prima.anni.map((a) => Number(a.id)))
  return Array.from({ length: Math.max(0, annoCorrente - primo) }, (_, i) => primo + i)
    .flatMap((anno) => {
      const incassi = incassiDi(anno)
      const [p, d] = [calcolaAnno(anno, prima, incassi), calcolaAnno(anno, dopo, incassi)]
      return voci
        .map(([voce, leggi]) => ({ anno, voce, prima: leggi(p), dopo: leggi(d) }))
        .filter((r) => r.prima !== r.dopo)
    })
}
