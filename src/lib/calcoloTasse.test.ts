import { describe, expect, it } from 'vitest'
import {
  accontiImposta,
  aggiungiF24,
  aggregaIncassi,
  aliquoteInps,
  calcolaAnno,
  calcolaScadenze,
  datiAnno,
  incassiDaFatture,
  leggiImporto,
  rettificheAnniChiusi,
  terminiSaldo,
} from './calcoloTasse'
import type { Incassi } from './calcoloTasse'
import type { AnnoFiscale, DatiFiscali, DatiForfettario, ProfiloFiscale, Versamento } from '../types/tasse'
import type { Invoice } from '../types/fattura'

const TUTTI = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]

const profilo = (p: Partial<ProfiloFiscale> = {}): ProfiloFiscale => ({
  aperturaPiva: '2025-01-01',
  inquadramento: 'gestione_separata',
  prosecuzione: false,
  requisitiAgevolata: true,
  ...p,
})
const anno = (id: number, f: Partial<DatiForfettario> = {}, a: Partial<AnnoFiscale> = {}): AnnoFiscale => ({
  id: String(id),
  regime: 'forfettario',
  occupazione: 'dipendente',
  ral: 'entro',
  forfettario: {
    redditiPrecedenti: 'entro',
    cessazioneVerificata: false,
    compensiPrecedenti: 'entro',
    prevalenza: 'nessuna',
    mesiCoperti: TUTTI,
    accontiInps: 'uguale',
    accontiImposta: '50_50',
    ...f,
  },
  spese: {},
  incassiEsterni: 0,
  accantonato: 0,
  ...a,
})
const incassi = (totale: number, bolli = 0): Incassi => ({ mesi: [], totale, bolli, senzaData: [] })
const versamento = (
  ente: Versamento['ente'],
  causale: Versamento['causale'],
  annoRiferimento: number,
  centesimi: number,
  data = '2026-06-30',
): Versamento => ({ id: `${ente}-${causale}-${annoRiferimento}-${data}`, ente, causale, annoRiferimento, centesimi, data })

/** L'esempio 2026 del documento di richiesta. */
const ESEMPIO: DatiFiscali = {
  profilo: profilo(),
  anni: [anno(2026, {}, { spese: { albo: 140_00, assicurazione: 165_00, commercialista: 550_00, software: 120_00 } })],
  versamenti: [
    versamento('imposta', 'saldo', 2025, 936_00),
    versamento('imposta', 'acconto', 2026, 936_00),
    versamento('inps', 'saldo', 2025, 4_880_30),
    versamento('inps', 'acconto', 2026, 3_904_24),
  ],
}
const stima = (dati: DatiFiscali, a: number, i: Incassi) => {
  const s = calcolaAnno(a, dati, i)
  if (!s.stima) throw new Error(`Stima assente: ${s.stato} ${s.motivi.join(' ')}`)
  return s.stima
}
const solo = (a: AnnoFiscale, p: Partial<ProfiloFiscale> = {}): DatiFiscali => ({
  profilo: profilo(p),
  anni: [a],
  versamenti: [],
})

describe('esempi del documento', () => {
  it('esempio 2026: imposta, contributi, netto, cassa e scadenze', () => {
    const s = calcolaAnno(2026, ESEMPIO, incassi(36_000_00, 112))
    expect(s.totaleSpese).toBe(1_199_00)
    expect(s.stima).toMatchObject({
      aliquota: 5,
      redditoLordo: 28_080_00,
      inpsMaturata: 6_739_20,
      inpsVersata: 8_784_54,
      imponibile: 19_295_46,
      imposta: 964_77,
      netto: 27_097_03,
      cassa: 24_144_46,
      saldoImposta: 28_77,
      saldoInps: 2_834_96,
      accontiImposta: [482_39, 482_38],
      accontiInps: [2_695_68, 2_695_68],
    })
    const [giugno, novembre] = calcolaScadenze(s.stima!, 2026, ESEMPIO.versamenti, terminiSaldo(2027)[0])
    expect(giugno).toMatchObject({ imposta: 511_16, inps: 5_530_64, maggiorazione: 0, totale: 6_041_80 })
    expect(novembre).toMatchObject({ imposta: 482_38, inps: 2_695_68, totale: 3_178_06 })
    expect(giugno.totale + novembre.totale).toBe(9_219_86)
  })

  it('40.000 € con altra copertura da maggio e nessun contributo versato', () => {
    const dati = solo(anno(2026, { mesiCoperti: [5, 6, 7, 8, 9, 10, 11, 12] }), { requisitiAgevolata: false })
    expect(stima(dati, 2026, incassi(40_000_00))).toMatchObject({
      redditoLordo: 31_200_00,
      inpsMaturata: 7_703_28,
      imposta: 4_680_00,
      aliquota: 15,
    })
  })
})

describe('incassi', () => {
  it("conta per data di pagamento, anche a rate e per fatture dell'anno prima", () => {
    const i = aggregaIncassi(
      2026,
      [
        { id: 'p1', status: 'settled', paidAt: '2026-03-08', cents: 92_00 },
        { id: 'p1', status: 'settled', paidAt: '2026-03-08', cents: 92_00 },
        { id: 'p2', status: 'pending', cents: 50_00 },
        { id: 'p3', status: 'void', paidAt: '2026-03-08', cents: 50_00 },
        { id: 'rata1', status: 'settled', paidAt: '2025-12-31', cents: 30_00 },
        { id: 'rata2', status: 'settled', paidAt: '2026-01-01', cents: 40_00 },
        { id: 'rimborso', status: 'settled', paidAt: '2026-03-20', cents: -10_00 },
        { id: 'p4', status: 'settled', cents: 70_00 },
      ],
      [{ id: 'f1', issuedAt: '2026-02-28', stampApplicable: true, nonVatCents: 90_00 }],
    )
    expect(i.totale).toBe(122_00)
    expect(i.mesi.slice(0, 3)).toEqual([40_00, 0, 82_00])
    expect(i.bolli).toBe(1)
    expect(i.senzaData).toEqual(['p4'])
  })

  it('bollo oltre 77,47 €, una volta per documento', () => {
    const doc = (nonVatCents: number, stampApplicable = true) => ({ id: 'a', issuedAt: '2026-01-10', stampApplicable, nonVatCents })
    expect(aggregaIncassi(2026, [], [doc(77_47)]).bolli).toBe(0)
    expect(aggregaIncassi(2026, [], [doc(77_48), doc(77_48)]).bolli).toBe(1)
    expect(aggregaIncassi(2026, [], [doc(90_00, false)]).bolli).toBe(0)
  })

  const fattura = (f: Partial<Invoice>): Invoice => ({
    id: 'f',
    invoiceNumber: '1/2025',
    patientFiscalCode: '',
    patientFirstName: '',
    patientLastName: '',
    description: '',
    amount: 90,
    stampDuty: 2,
    status: 'pagata',
    issueDate: '2025-12-20',
    invoiceType: 'cartacea',
    createdAt: '',
    updatedAt: '',
    ...f,
  })

  it('dalle fatture: bollo compreso, data del Sistema TS se manca la propria', () => {
    expect(incassiDaFatture(2026, [fattura({ dataPagamento: '2026-01-07' })])).toMatchObject({ totale: 92_00, bolli: 0 })
    expect(incassiDaFatture(2025, [fattura({ dataPagamento: '2026-01-07' })])).toMatchObject({ totale: 0, bolli: 1 })
    const sistemaTs = { dataPagamento: '2026-02-01' } as Invoice['sistemaTs']
    expect(incassiDaFatture(2026, [fattura({ sistemaTs })]).totale).toBe(92_00)
    // Non pagata: la data prevista per il Sistema TS non basta
    expect(incassiDaFatture(2026, [fattura({ sistemaTs, status: 'in_attesa' })])).toMatchObject({ totale: 0, senzaData: [] })
  })

  it('una fattura pagata senza data è una lacuna, solo per gli anni possibili', () => {
    expect(incassiDaFatture(2026, [fattura({})])).toMatchObject({ totale: 0, senzaData: ['f'] })
    expect(incassiDaFatture(2024, [fattura({})]).senzaData).toEqual([])
  })
})

describe('aliquote e requisiti', () => {
  it('5% nei primi cinque anni con requisiti, poi 15%', () => {
    const con = (aperturaPiva: string, p: Partial<ProfiloFiscale> = {}) =>
      stima(solo(anno(2026), { aperturaPiva, ...p }), 2026, incassi(10_000_00)).aliquota
    expect(con('2026-02-01')).toBe(5)
    expect(con('2022-12-31')).toBe(5)
    expect(con('2021-12-31')).toBe(15)
    expect(con('2025-01-01', { requisitiAgevolata: false })).toBe(15)
    expect(con('2025-01-01', { prosecuzione: true })).toBe(15)
  })

  it('la RAL non cambia nulla', () => {
    const con = (ral: 'entro' | 'oltre') => calcolaAnno(2026, solo(anno(2026, {}, { ral })), incassi(36_000_00))
    expect(con('oltre')).toEqual(con('entro'))
  })

  it.each<[string, Partial<DatiForfettario>, Partial<ProfiloFiscale>, number, number]>([
    ['redditi oltre soglia', { redditiPrecedenti: 'oltre' }, {}, 2026, 10_000_00],
    ['compensi oltre soglia', { compensiPrecedenti: 'oltre' }, {}, 2026, 10_000_00],
    ["prevalenza dell'anno prima", { prevalenza: 'anno_precedente' }, {}, 2026, 10_000_00],
    ['altra cassa', {}, { inquadramento: 'altro' }, 2026, 10_000_00],
    ['partita IVA non ancora aperta', {}, { aperturaPiva: '2027-01-01' }, 2026, 10_000_00],
    ['oltre 100.000 €', {}, {}, 2026, 100_000_01],
    ['anno prima del 2025', {}, { aperturaPiva: '2023-01-01' }, 2024, 10_000_00],
  ])('sospende la stima: %s', (_nome, f, p, a, incassato) => {
    const s = calcolaAnno(a, solo(anno(a, f), p), incassi(incassato))
    expect(s.stato).toBe('sospesa')
    expect(s.motivi).toHaveLength(1)
    expect(s.stima).toBeNull()
    expect(s.incassato).toBe(incassato)
  })

  it('redditi oltre soglia con cessazione verificata: la stima resta', () => {
    const dati = solo(anno(2026, { redditiPrecedenti: 'oltre', cessazioneVerificata: true }))
    expect(stima(dati, 2026, incassi(1_000_00)).aliquota).toBe(5)
  })

  it('fra 85.000 e 100.000 € la stima resta senza acconti', () => {
    const con = (centesimi: number) => calcolaAnno(2026, solo(anno(2026)), incassi(centesimi))
    expect(con(85_000_00).stima?.accontiInps).not.toBeNull()
    for (const centesimi of [85_000_01, 100_000_00]) {
      expect(con(centesimi).stima).toMatchObject({ accontiInps: null, accontiImposta: null })
      expect(con(centesimi).avvisi[0]).toContain('85.000')
    }
  })

  it("nell'anno di apertura il limite si ragguaglia e i mesi partono dall'apertura", () => {
    const dati = solo(anno(2026, { mesiCoperti: [1, 2, 7, 8, 9] }), { aperturaPiva: '2026-07-01' })
    const s = stima(dati, 2026, incassi(45_000_00))
    expect(s).toMatchObject({ mesiAttivi: 6, mesiCoperti: 3, accontiInps: null })
    expect(s.baseRidotta).toBe(s.basePiena)
  })

  it('ordinario: solo incassi e spese', () => {
    const dati = solo(anno(2026, {}, { regime: 'ordinario', forfettario: undefined, spese: { altre: 10_00 } }))
    expect(calcolaAnno(2026, dati, incassi(500_00))).toMatchObject({
      stato: 'ordinario',
      incassato: 500_00,
      totaleSpese: 10_00,
      stima: null,
    })
  })

  it('anno non configurato: da verificare, senza valori inventati', () => {
    expect(calcolaAnno(2025, ESEMPIO, incassi(100_00))).toMatchObject({ stato: 'da_verificare', stima: null })
    expect(calcolaAnno(2026, { profilo: null, anni: [], versamenti: [] }, incassi(0)).stato).toBe('da_verificare')
  })
})

describe('versamenti e scadenze', () => {
  it('importi a zero', () => {
    expect(stima(solo(anno(2026)), 2026, incassi(0))).toMatchObject({
      inpsMaturata: 0,
      imposta: 0,
      netto: 0,
      cassa: 0,
      accontiImposta: [0, 0],
      accontiInps: [0, 0],
    })
  })

  it('contributi oltre il reddito: imponibile zero ed eccedenza a parte', () => {
    const dati = { ...solo(anno(2026)), versamenti: [versamento('inps', 'saldo', 2025, 1_000_00)] }
    expect(stima(dati, 2026, incassi(1_000_00))).toMatchObject({ imponibile: 0, imposta: 0, contributiEccedenti: 220_00 })
  })

  it("il saldo dell'anno prima non riduce quello di quest'anno; un acconto in eccesso è un credito", () => {
    const dati = {
      ...solo(anno(2026)),
      versamenti: [versamento('inps', 'saldo', 2025, 500_00), versamento('inps', 'acconto', 2026, 9_000_00)],
    }
    expect(stima(dati, 2026, incassi(36_000_00))).toMatchObject({ saldoInps: 0, creditoInps: 2_260_80 })
  })

  it('soglie degli acconti di imposta', () => {
    expect(accontiImposta(51_64, '50_50')).toEqual([0, 0])
    expect(accontiImposta(51_65, '50_50')).toEqual([0, 51_65])
    expect(accontiImposta(257_52, '50_50')).toEqual([0, 257_52])
    expect(accontiImposta(257_53, '50_50')).toEqual([128_77, 128_76])
    expect(accontiImposta(1_000_01, '40_60')).toEqual([400_00, 600_01])
  })

  it('acconti INPS con le aliquote ipotizzate per l’anno dopo', () => {
    const con = (accontiInps: DatiForfettario['accontiInps']) =>
      stima(solo(anno(2026, { mesiCoperti: [], accontiInps })), 2026, incassi(10_000_00)).accontiInps!.reduce((a, b) => a + b)
    expect(con('uguale')).toBe(con('piena'))
    expect(con('ridotta')).toBe(1_497_60)
  })

  it('primo anno: saldo pieno insieme agli acconti', () => {
    const s = calcolaAnno(2025, solo(anno(2025)), incassi(20_000_00))
    expect(s.avvisi).toEqual([])
    const [prima] = calcolaScadenze(s.stima!, 2025, [], terminiSaldo(2026)[0])
    expect(prima.inps).toBe(s.stima!.inpsMaturata + s.stima!.accontiInps![0])
  })

  it('differimento: 0,40% a luglio, proroga 2026 con 0,80%', () => {
    const s = stima(ESEMPIO, 2026, incassi(36_000_00))
    const [prima, seconda] = calcolaScadenze(s, 2026, [], terminiSaldo(2027)[1])
    expect(prima.maggiorazione).toBe(2_04 + 22_12)
    expect(prima.totale).toBe(6_041_80 + 24_16)
    expect(seconda.maggiorazione).toBe(0)
    expect(terminiSaldo(2027)).toHaveLength(2)
    expect(terminiSaldo(2026).map((t) => t.maggiorazione)).toEqual([0, 0, 40, 80])
  })

  it('i versamenti già fatti riducono le scadenze', () => {
    const versamenti = [
      ...ESEMPIO.versamenti,
      versamento('inps', 'saldo', 2026, 2_834_96, '2027-06-30'),
      versamento('inps', 'acconto', 2027, 3_000_00, '2027-06-30'),
    ]
    const s = stima({ ...ESEMPIO, versamenti }, 2026, incassi(36_000_00))
    const [prima, seconda] = calcolaScadenze(s, 2026, versamenti, terminiSaldo(2027)[0])
    expect(prima).toMatchObject({ inps: 0, versato: 5_530_64 })
    expect(seconda).toMatchObject({ inps: 5_391_36 - 3_000_00, versato: 304_32 })
  })
})

it('le rettifiche segnalano gli anni chiusi che cambiano, non quello in corso', () => {
  const dati: DatiFiscali = { ...solo(anno(2025)), anni: [anno(2025), anno(2026)] }
  const dopo = { ...dati, profilo: profilo({ requisitiAgevolata: false }) }
  const r = rettificheAnniChiusi(dati, dopo, 2026, () => incassi(10_000_00))
  expect(r.map((x) => x.anno)).not.toContain(2026)
  expect(r.find((x) => x.voce === 'Imposta sostitutiva')).toMatchObject({ anno: 2025, prima: 390_00, dopo: 1_170_00 })
  expect(rettificheAnniChiusi(dati, dati, 2026, () => incassi(10_000_00))).toEqual([])
})

describe("anno nuovo, dall'anno prima", () => {
  const con = (f: Partial<DatiForfettario>, a: Partial<AnnoFiscale> = {}) => solo(anno(2026, f, a))
  const copertura = (mesiCoperti: number[]) => datiAnno(2027, con({ mesiCoperti }).anni)?.forfettario?.mesiCoperti

  it('stessa stima, senza configurare nulla', () => {
    const dati = con({})
    expect(calcolaAnno(2027, dati, incassi(30_000_00))).toMatchObject({ stato: 'stima', motivi: [] })
    expect(stima(dati, 2027, incassi(30_000_00))).toEqual(stima(dati, 2026, incassi(30_000_00)))
  })

  it("l'altra previdenza attiva a dicembre copre tutto l'anno nuovo; finita prima, nessun mese", () => {
    expect(copertura([9, 10, 11, 12])).toEqual(TUTTI)
    expect(copertura([12])).toEqual(TUTTI)
    expect(copertura([1, 2, 3, 11])).toEqual([])
    expect(copertura([])).toEqual([])
  })

  it('riprende le risposte, non gli importi', () => {
    const nuovo = datiAnno(
      2027,
      con(
        { compensiPrecedenti: 'non_applicabile', prevalenza: 'anno_corrente', accontiInps: 'piena', accontiImposta: '40_60' },
        { spese: { albo: 100_00 }, incassiEsterni: 500_00, accantonato: 50_00, quotaFondo: 30 },
      ).anni,
    )
    expect(nuovo).toEqual({
      ...anno(2027, { prevalenza: 'anno_precedente', accontiImposta: '40_60' }),
      ral: 'entro',
    })
  })

  it('i dati salvati per l’anno valgono più di quelli ripresi; prima del primo anno non si inventa nulla', () => {
    const anni = [anno(2026), anno(2027, { mesiCoperti: [1, 2] })]
    expect(datiAnno(2027, anni)).toBe(anni[1])
    expect(datiAnno(2028, anni)?.forfettario?.mesiCoperti).toEqual([])
    expect(datiAnno(2025, anni)).toBeUndefined()
  })

  it("aliquote: quelle dell'anno prima, finché l'utente non le cambia", () => {
    const nuove = { ridotta: 2500, piena: 2700 }
    const anni = [anno(2026), anno(2027, { mesiCoperti: [] }, { aliquoteInps: nuove })]
    expect(aliquoteInps(2027, [anno(2026)])).toEqual({ ridotta: 2400, piena: 2607 })
    expect(aliquoteInps(2026, anni)).toEqual({ ridotta: 2400, piena: 2607 })
    expect(aliquoteInps(2029, anni)).toEqual(nuove)
    expect(stima({ ...solo(anno(2026)), anni }, 2027, incassi(10_000_00)).inpsMaturata).toBe(2_106_00)
  })

  it('correggere un anno chiuso segnala anche quello dopo, mai salvato', () => {
    const dopo = con({ mesiCoperti: [] })
    const r = rettificheAnniChiusi(con({}), dopo, 2028, () => incassi(10_000_00))
    expect(r.filter((x) => x.voce === 'Contributi INPS').map((x) => x.anno)).toEqual([2026, 2027])
    expect(rettificheAnniChiusi({ profilo: null, anni: [], versamenti: [] }, dopo, 2028, () => incassi(0))).toEqual([])
  })
})

describe('F24 già pagati, dalla configurazione', () => {
  let n = 0
  const id = () => `f24-${++n}`
  const importi = { saldoInps: 4_880_30, accontiInps: 3_904_24, saldoImposta: 936_00, accontiImposta: 936_00 }

  it('danno la stessa stima dei versamenti registrati uno a uno', () => {
    const versamenti = aggiungiF24([], 2026, importi, '2026-12-29', id)
    expect(stima({ ...ESEMPIO, versamenti }, 2026, incassi(36_000_00))).toEqual(stima(ESEMPIO, 2026, incassi(36_000_00)))
    expect(versamenti.map((v) => [v.ente, v.causale, v.annoRiferimento, v.data])).toEqual([
      ['inps', 'saldo', 2025, '2026-06-30'],
      ['inps', 'acconto', 2026, '2026-11-30'],
      ['imposta', 'saldo', 2025, '2026-06-30'],
      ['imposta', 'acconto', 2026, '2026-11-30'],
    ])
  })

  it('non contano due volte una voce già registrata, né salvano voci vuote', () => {
    const esistenti = [versamento('inps', 'saldo', 2025, 4_880_30)]
    const dopo = aggiungiF24(esistenti, 2026, { ...importi, saldoImposta: 0, accontiImposta: undefined }, '2026-12-29', id)
    expect(dopo.map((v) => [v.ente, v.causale, v.centesimi])).toEqual([
      ['inps', 'saldo', 4_880_30],
      ['inps', 'acconto', 3_904_24],
    ])
  })

  it('un saldo pagato l\'anno prima non occupa la voce, e la data non è mai futura', () => {
    const esistenti = [versamento('inps', 'saldo', 2024, 1_000_00, '2025-06-30')]
    const dopo = aggiungiF24(esistenti, 2026, { saldoInps: 500_00, accontiInps: 200_00 }, '2026-07-15', id)
    expect(dopo.slice(1).map((v) => v.data)).toEqual(['2026-06-30', '2026-07-15'])
  })
})

it('legge gli importi scritti a mano', () => {
  expect(['', '12', '12,5', '1.234,56', '1.234', '1234.56', '€ 10,00'].map(leggiImporto)).toEqual([
    0, 1200, 1250, 123456, 123400, 123456, 1000,
  ])
  expect(['abc', '-5', '1,234', '1,2,3'].map(leggiImporto)).toEqual([null, null, null, null])
})
