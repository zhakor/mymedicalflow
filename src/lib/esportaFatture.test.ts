import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Invoice, InvoiceFilters } from '../types/fattura'
import { calcolaTotali, creaReport, descriviFiltri, impagina, nomeFilePdf, periodo } from './esportaFatture'
import { fatturaService } from './fatturaService'

const archivio = vi.hoisted(() => ({ fatture: [] as unknown[] }))
vi.mock('./storageService', () => ({
  storageService: {
    get: (chiave: string) => (chiave === 'fatture' ? [...archivio.fatture] : null),
    set: () => {},
  },
}))

const fattura = (numero: string, extra: Partial<Invoice> = {}): Invoice => ({
  id: `id-${numero}`,
  invoiceNumber: numero,
  patientFiscalCode: 'RSSMRA80A01H501U',
  patientFirstName: 'Mario',
  patientLastName: 'Rossi',
  description: 'Seduta',
  amount: 50,
  stampDuty: 0,
  status: 'pagata',
  issueDate: '2026-11-10',
  invoiceType: 'cartacea',
  createdAt: '',
  updatedAt: '',
  ...extra,
})

const report = (fatture: Invoice[], filtri: InvoiceFilters = {}, censurato = false) =>
  creaReport({
    fatture,
    filtri,
    censurato,
    oggi: '2026-12-01',
    profilo: { nome: 'Matteo', cognome: 'Vivanet', professione: 'Logopedista', partitaIva: '', dataNascita: '' },
  })

/** Le dieci fatture del modello: bollo di 2 € su quelle oltre 77,47 €. */
const MODELLO = (
  [
    ['48', 92, 'in_attesa'], ['47', 65, 'pagata'], ['46', 122, 'pagata'], ['45', 55, 'pagata'],
    ['44', 70, 'in_attesa'], ['43', 102, 'pagata'], ['42', 60, 'pagata'], ['41', 55, 'in_attesa'],
    ['40', 82, 'pagata'], ['39', 67.5, 'pagata'],
  ] as const
).map(([n, amount, status]) =>
  fattura(`${n}/2026`, {
    amount,
    status,
    stampDuty: amount > 77.47 ? 2 : 0,
    stampDutyNumber: amount > 77.47 ? `012600000000${n}` : undefined,
  }),
)

beforeEach(() => {
  archivio.fatture = []
})

describe('Totali del riepilogo', () => {
  it('guadagnato: solo le pagate e senza bolli, che sono sommati a parte', () => {
    const t = calcolaTotali(report(MODELLO).fatture)
    expect(t.fatturato).toEqual({ fatture: 10, centesimi: 77050 })
    expect(t.guadagnato).toEqual({ fatture: 7, centesimi: 55350 })
    expect(t.daIncassare).toEqual({ fatture: 3, centesimi: 21700 })
    // 46, 43 e 40; il bollo della 48, in attesa, non è ancora incassato
    expect(t.bolli).toEqual({ fatture: 3, centesimi: 600 })
    expect(t.quota!.toFixed(1)).toBe('71.8')
  })

  it('guadagnato e da incassare coprono sempre tutto il fatturato, senza errori di virgola', () => {
    const righe = Array.from({ length: 300 }, (_, i) =>
      fattura(`${i + 1}/2026`, { amount: 0.1 + (i % 7) * 0.01, status: i % 3 ? 'pagata' : 'in_attesa' }),
    )
    const t = calcolaTotali(report(righe).fatture)
    expect(t.guadagnato.centesimi + t.daIncassare.centesimi).toBe(t.fatturato.centesimi)
    expect(Number.isInteger(t.fatturato.centesimi)).toBe(true)
  })

  it('nessuna fattura o importi a zero: niente percentuale', () => {
    expect(calcolaTotali([]).quota).toBeNull()
    expect(calcolaTotali(report([fattura('1/2026', { amount: 0 })]).fatture).quota).toBeNull()
  })

  it('una fattura che non si può contare ferma l’export e dice quale', () => {
    expect(() => report([fattura('7/2026', { status: 'annullata' as never })])).toThrow('7/2026')
    expect(() => report([fattura('8/2026', { amount: -5 })])).toThrow('8/2026')
    expect(() => report([fattura('9/2026', { amount: NaN })])).toThrow('9/2026')
    expect(() => report([fattura('10/2026', { issueDate: '2026-02-30' })])).toThrow('10/2026')
  })
})

describe('Righe della tabella', () => {
  it('conserva zeri iniziali e barre, e segna le bozze', () => {
    const [r] = report([fattura('3/2026', { stampDuty: 2, stampDutyNumber: '01260000000008', bozza: true })]).fatture
    expect(r).toMatchObject({ numero: '3/2026', bollo: '01260000000008', bozza: true, paziente: 'Mario Rossi' })
  })

  it('una fattura elettronica è intestata all’azienda', () => {
    const [r] = report([
      fattura('4/2026', {
        invoiceType: 'elettronica', azienda: 'Studio Alfa', patientFirstName: '', patientLastName: '', patientFiscalCode: '',
      }),
    ]).fatture
    expect(r).toMatchObject({ paziente: 'Studio Alfa', cf: '' })
  })

  it('censurato: niente nomi, aziende o codici fiscali, nemmeno in parte o dai filtri', () => {
    const fatture = [
      fattura('1/2026', { amount: 90, stampDuty: 2, stampDutyNumber: '01260000000008' }),
      fattura('2/2026', {
        invoiceType: 'elettronica', azienda: 'Studio Alfa', patientFirstName: '', patientLastName: '', patientFiscalCode: '',
      }),
    ]
    const filtri: InvoiceFilters = { fiscalCode: 'RSSMRA', patientLastName: 'Rossi' }
    const testo = JSON.stringify(report(fatture, filtri, true))
    for (const dato of ['Mario', 'Rossi', 'Alfa', 'RSS', '501U']) expect(testo).not.toContain(dato)

    // Al commercialista restano numero, bollo e importi, con gli stessi totali
    const d = report(fatture, filtri, true)
    expect(d.fatture[0]).toMatchObject({ numero: '1/2026', bollo: '01260000000008', centesimi: 9000 })
    expect(calcolaTotali(d.fatture)).toEqual(calcolaTotali(report(fatture, filtri).fatture))
    // Un dato che non c'è resta un trattino, non diventa un dato nascosto
    expect(d.fatture[1].cf).toBe('')
  })
})

describe('Selezione', () => {
  const tutte = () => fatturaService.getFiltered().map((f) => f.id)

  it('prende tutte le pagine, nell’ordine della tabella e senza duplicati', () => {
    archivio.fatture = Array.from({ length: 300 }, (_, i) => fattura(`${i + 1}/2026`))
    const dallaTabella = Array.from({ length: 30 }, (_, p) =>
      fatturaService.getInvoices({ page: p + 1, pageSize: 10, filters: {} }).data.map((f) => f.id),
    ).flat()
    expect(tutte()).toEqual(dallaTabella)
    expect(new Set(tutte()).size).toBe(300)
    expect(tutte()[0]).toBe('id-300/2026')
  })

  it('a parità di numero e data decide l’identificativo', () => {
    const a = fattura('1/2026', { id: 'a' })
    const b = fattura('1/2026', { id: 'b' })
    archivio.fatture = [b, a]
    const prima = tutte()
    archivio.fatture = [a, b]
    expect(tutte()).toEqual(prima)
  })

  it('combina i filtri, con gli estremi del periodo inclusi', () => {
    archivio.fatture = [
      fattura('1/2026', { issueDate: '2026-10-31' }),
      fattura('2/2026', { issueDate: '2026-11-01' }),
      fattura('3/2026', { issueDate: '2026-11-30' }),
      fattura('4/2026', { issueDate: '2026-11-15', status: 'in_attesa' }),
      fattura('5/2026', { issueDate: '2026-12-01' }),
    ]
    const filtri: InvoiceFilters = { status: 'pagata', issuedFrom: '2026-11-01', issuedTo: '2026-11-30' }
    expect(fatturaService.getFiltered(filtri).map((f) => f.invoiceNumber)).toEqual(['3/2026', '2/2026'])
  })
})

describe('Intestazione e nome del file', () => {
  it('periodo aperto, chiuso, di un giorno o assente', () => {
    expect(periodo({ dal: '2026-11-01', al: '2026-11-30' })).toBe('01/11/2026 – 30/11/2026')
    expect(periodo({ dal: '2026-11-01', al: '2026-11-01' })).toBe('01/11/2026')
    expect(periodo({ dal: '2026-11-01', al: null })).toBe('Dal 01/11/2026')
    expect(periodo({ dal: null, al: '2026-11-30' })).toBe('Fino al 30/11/2026')
    expect(periodo({ dal: null, al: null })).toBe('Tutte le date')
  })

  it('descrive gli altri filtri, non quelli vuoti', () => {
    expect(descriviFiltri({ status: 'pagata', invoiceType: '', sistemaTs: 'da_inviare' }, false)).toBe(
      'Stato: Pagata · Sistema TS: Da inviare',
    )
  })

  it('il nome del file non contiene mai dati dei pazienti', () => {
    expect(nomeFilePdf({ issuedFrom: '2026-11-01', issuedTo: '2026-11-30' }, false)).toBe('Fatture_2026-11-01_2026-11-30.pdf')
    expect(nomeFilePdf({ patientLastName: '', status: '' }, false)).toBe('Fatture_tutte.pdf')
    expect(nomeFilePdf({ patientLastName: 'Rossi' }, false)).toBe('Fatture_filtrate.pdf')
    expect(nomeFilePdf({ patientLastName: 'Rossi' }, true)).toBe('Fatture_filtrate_censurate.pdf')
  })
})

describe('Suddivisione in pagine', () => {
  it('ogni riga compare una sola volta, in ordine, e nessuna pagina trabocca', () => {
    for (const n of [0, 1, 10, 11, 26, 300]) {
      const altezze = Array.from({ length: n }, (_, i) => (i % 9 === 0 ? 54 : 37))
      const pagine = impagina(altezze, 420, 570)
      expect(pagine.flatMap(([a, b]) => altezze.map((_, i) => i).slice(a, b))).toEqual(altezze.map((_, i) => i))
      pagine.forEach(([a, b], p) => {
        const usato = altezze.slice(a, b).reduce((x, y) => x + y, 0)
        expect(b).toBeGreaterThan(a)
        expect(usato).toBeLessThanOrEqual((p ? 570 : 420) - (p < pagine.length - 1 ? 36 : 0))
      })
    }
  })

  it('una riga più alta della pagina è un errore, non un ciclo infinito', () => {
    expect(() => impagina([900], 420, 570)).toThrow()
  })
})
