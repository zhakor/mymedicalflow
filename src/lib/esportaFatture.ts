/**
 * Dati del PDF «Fatture emesse»: adattamento delle fatture al modello di
 * stampa, totali e suddivisione in pagine. Nessun accesso al DOM: la resa
 * grafica sta in `reportFatture.ts` per il PC e in `pdfFatture.ts` per il
 * telefono.
 *
 * Gli importi sono centesimi interi e al netto dell'imposta di bollo, che
 * nell'archivio è un campo separato (`stampDuty`).
 */

import type { ProfiloProfessionista } from '../types'
import type { Invoice, InvoiceFilters } from '../types/fattura'
import {
  INVOICE_SISTEMA_TS_FILTER_OPTIONS,
  INVOICE_STATUS_LABELS,
  INVOICE_TYPE_LABELS,
} from '../types/fattura'

export interface RigaReport {
  id: string
  numero: string
  data: string
  paziente: string
  cf: string
  bollo: string
  tipo: Invoice['invoiceType']
  stato: Invoice['status']
  centesimi: number
  centesimiBollo: number
  bozza: boolean
}

export interface DatiReport {
  professionista: string
  ruolo: string
  /** Estremi inclusi sulla data di emissione; null = nessun limite. */
  dal: string | null
  al: string | null
  esportatoIl: string
  filtri: string
  censurato: boolean
  fatture: RigaReport[]
}

/**
 * Sostituisce per intero un dato personale. Non ne lascia nemmeno una parte:
 * le prime lettere del codice fiscale derivano da cognome e nome. La lunghezza
 * è fissa per non suggerire quella vera; un dato assente resta assente.
 */
export const censura = (valore: string): string => (valore ? '••••••••' : '')

/** AAAA-MM-GG in GG/MM/AAAA, senza passare dal fuso orario. */
export function dataItaliana(iso: string): string {
  const valida =
    /^\d{4}-\d{2}-\d{2}$/.test(iso) &&
    !Number.isNaN(Date.parse(iso)) &&
    new Date(iso).toISOString().slice(0, 10) === iso
  if (!valida) throw new Error(`Data non valida: «${iso}».`)
  return iso.split('-').reverse().join('/')
}

export function periodo(d: Pick<DatiReport, 'dal' | 'al'>): string {
  if (d.dal && d.al) {
    return d.dal === d.al ? dataItaliana(d.dal) : `${dataItaliana(d.dal)} – ${dataItaliana(d.al)}`
  }
  if (d.dal) return `Dal ${dataItaliana(d.dal)}`
  if (d.al) return `Fino al ${dataItaliana(d.al)}`
  return 'Tutte le date'
}

function centesimi(valore: number, numero: string, campo: string): number {
  const c = Math.round(valore * 100)
  if (!Number.isSafeInteger(c) || c < 0) {
    throw new Error(`Fattura ${numero}: ${campo} non valido. Correggila prima di esportare.`)
  }
  return c
}

/**
 * Una fattura che il resoconto non saprebbe contare (stato sconosciuto,
 * importo o data non validi) ferma l'export: meglio nessun PDF che totali errati.
 */
export function rigaReport(f: Invoice, censurato: boolean): RigaReport {
  const numero = f.invoiceNumber || 'senza numero'
  if (!(f.status in INVOICE_STATUS_LABELS) || !(f.invoiceType in INVOICE_TYPE_LABELS)) {
    throw new Error(`Fattura ${numero}: stato o tipo non riconosciuto. Correggila prima di esportare.`)
  }
  try {
    dataItaliana(f.issueDate)
  } catch {
    throw new Error(`Fattura ${numero}: data di emissione non valida. Correggila prima di esportare.`)
  }
  // Le fatture elettroniche sono intestate a un'azienda, senza paziente
  const paziente = `${f.patientFirstName ?? ''} ${f.patientLastName ?? ''}`.trim() || (f.azienda ?? '')
  const cf = f.patientFiscalCode ?? ''
  return {
    id: f.id,
    numero,
    data: f.issueDate,
    paziente: censurato ? censura(paziente) : paziente,
    cf: censurato ? censura(cf) : cf,
    bollo: f.stampDutyNumber ?? '',
    tipo: f.invoiceType,
    stato: f.status,
    centesimi: centesimi(f.amount, numero, 'importo'),
    centesimiBollo: centesimi(f.stampDuty ?? 0, numero, 'bollo'),
    bozza: !!f.bozza,
  }
}

/** Filtri attivi diversi dal periodo, che ha già il suo posto nell'intestazione. */
export function descriviFiltri(f: InvoiceFilters, censurato: boolean): string {
  const personale = (v: string) => (censurato ? censura(v) : v)
  const sistemaTs = INVOICE_SISTEMA_TS_FILTER_OPTIONS.find((o) => o.value === f.sistemaTs)?.label
  return [
    f.patientLastName && `Cognome: ${personale(f.patientLastName)}`,
    f.fiscalCode && `Codice fiscale: ${personale(f.fiscalCode)}`,
    f.invoiceNumber && `Numero: ${f.invoiceNumber}`,
    f.status && `Stato: ${INVOICE_STATUS_LABELS[f.status]}`,
    f.invoiceType && `Tipo: ${INVOICE_TYPE_LABELS[f.invoiceType]}`,
    sistemaTs && `Sistema TS: ${sistemaTs}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

export function creaReport(o: {
  fatture: Invoice[]
  /** Vuoto quando si esportano tutte le fatture. */
  filtri: InvoiceFilters
  profilo: ProfiloProfessionista | null
  /** Nomi, aziende e codici fiscali tolti dal documento, filtri compresi. */
  censurato: boolean
  oggi: string
}): DatiReport {
  return {
    professionista: `${o.profilo?.nome ?? ''} ${o.profilo?.cognome ?? ''}`.trim(),
    ruolo: o.profilo?.professione ?? '',
    dal: o.filtri.issuedFrom || null,
    al: o.filtri.issuedTo || null,
    esportatoIl: o.oggi,
    filtri: descriviFiltri(o.filtri, o.censurato),
    censurato: o.censurato,
    fatture: o.fatture.map((f) => rigaReport(f, o.censurato)),
  }
}

/**
 * Il nome non contiene mai dati dei pazienti: solo il periodo, se c'è. Le due
 * versioni si distinguono dal nome, per non inviare quella sbagliata.
 */
export function nomeFilePdf(filtri: InvoiceFilters, censurato: boolean): string {
  const { issuedFrom: dal, issuedTo: al } = filtri
  const fine = censurato ? '_censurate.pdf' : '.pdf'
  if (dal && al) return `Fatture_${dal}_${al}${fine}`
  if (dal) return `Fatture_dal_${dal}${fine}`
  if (al) return `Fatture_fino_al_${al}${fine}`
  return (Object.values(filtri).some(Boolean) ? 'Fatture_filtrate' : 'Fatture_tutte') + fine
}

export interface TotaliReport {
  fatturato: { fatture: number; centesimi: number }
  /** Solo fatture pagate, senza bolli. */
  guadagnato: { fatture: number; centesimi: number }
  /** Bolli delle sole fatture pagate, per riferirsi allo stesso insieme. */
  bolli: { fatture: number; centesimi: number }
  daIncassare: { fatture: number; centesimi: number }
  /** Percentuale incassata, null quando il fatturato è zero. */
  quota: number | null
}

export function calcolaTotali(righe: RigaReport[]): TotaliReport {
  const somma = (insieme: RigaReport[], campo: 'centesimi' | 'centesimiBollo') => ({
    fatture: insieme.length,
    centesimi: insieme.reduce((t, r) => t + r[campo], 0),
  })
  const pagate = righe.filter((r) => r.stato === 'pagata')
  const fatturato = somma(righe, 'centesimi')
  const guadagnato = somma(pagate, 'centesimi')
  return {
    fatturato,
    guadagnato,
    bolli: somma(pagate.filter((r) => r.centesimiBollo > 0), 'centesimiBollo'),
    daIncassare: somma(righe.filter((r) => r.stato === 'in_attesa'), 'centesimi'),
    quota: fatturato.centesimi ? (100 * guadagnato.centesimi) / fatturato.centesimi : null,
  }
}

/** Colonne della tabella e loro larghezza in percentuale, uguali su PC e telefono. */
export const COLONNE = ['N. fattura', 'Emissione', 'Paziente', 'Codice fiscale', 'N. bollo', 'Tipo', 'Stato', 'Importo']
export const LARGHEZZE = [9.7, 11, 17.1, 15.2, 12.3, 12.6, 10.6, 11.5]

const formato = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  // Il raggruppamento italiano predefinito salta le migliaia a quattro cifre
  useGrouping: 'always' as never,
})
export const euro = (centesimi: number) => `€ ${formato.format(centesimi / 100)}`
export const conta = (n: number) => `${n} ${n === 1 ? 'fattura' : 'fatture'}`
export const percentuale = (quota: number) => `${quota.toLocaleString('it-IT', { maximumFractionDigits: 1 })}%`

/** Data civile di oggi (AAAA-MM-GG) nel fuso del dispositivo. */
export function oggiIso(): string {
  const d = new Date()
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

/** Spazio riservato alla riga «Segue a pagina N». */
export const ALTEZZA_SEGUE = 36

/**
 * Suddivide le righe in pagine, come intervalli [inizio, fine). La prima ha
 * meno spazio perché ospita il riepilogo. Una riga non viene mai spezzata.
 */
export function impagina(altezze: number[], prima: number, altre: number): [number, number][] {
  const pagine: [number, number][] = []
  let inizio = 0
  let restante = altezze.reduce((a, b) => a + b, 0)
  while (inizio < altezze.length) {
    const spazio = pagine.length ? altre : prima
    if (restante <= spazio) {
      pagine.push([inizio, altezze.length])
      break
    }
    let fine = inizio
    let usato = 0
    while (usato + altezze[fine] <= spazio - ALTEZZA_SEGUE) usato += altezze[fine++]
    if (fine === inizio) throw new Error('Una riga è troppo alta per entrare nella pagina.')
    pagine.push([inizio, fine])
    inizio = fine
    restante -= usato
  }
  return pagine
}
