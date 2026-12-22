import { inflateSync } from 'node:zlib'
import { PDFDocument } from 'pdf-lib'
import { beforeEach, expect, it, vi } from 'vitest'
import type { Patient } from '../types/paziente'
import { avvisiEsportazione, raccogliDati, sezioniPaziente } from './esportaPaziente'
import { creaFilePaziente, creaPdfPaziente } from './pdfPaziente'
import { storageService } from './storageService'

const rossi: Patient = {
  id: 'p1', firstName: 'Mario', lastName: 'Rossi', fiscalCode: 'RSSMRA80A01H501U', phoneNumber: '3331234567',
  gender: 'male', birthDate: '1980-01-01', developmentalAge: true, address: 'Via Prova 1', postalCode: '40100',
  city: 'Bologna', province: 'BO', notes: 'Prima riga\nSeconda riga', fixedSlot: { weekday: 2, time: '15:30' },
  guardian: { firstName: 'Anna', lastName: 'Verdi', phoneNumber: '3339999999', city: 'Modena' },
  createdAt: '2026-01-02T10:00:00.000Z', updatedAt: '2026-02-03T10:00:00.000Z',
}
const omonimo: Patient = { ...rossi, id: 'p2', notes: 'SEGRETO', guardian: undefined }
const app = (id: string, patientId: string, extra = {}) => ({
  id, patientId, patientFirstName: 'Mario', patientLastName: 'Rossi', appointmentType: 'sessione',
  appointmentDate: '2026-03-04', appointmentTime: '15:30', createdAt: '', updatedAt: '', ...extra,
})
const fattura = (id: string, extra = {}) => ({
  id, invoiceNumber: `${id}/2026`, patientFiscalCode: 'RSSMRA80A01H501U', patientFirstName: 'Mario', patientLastName: 'Rossi',
  description: 'Seduta', amount: 90, stampDuty: 2, stampDutyNumber: '0126', status: 'pagata', issueDate: '2026-03-05',
  dataPagamento: '2026-03-06', invoiceType: 'cartacea', createdAt: '', updatedAt: '', ...extra,
})

beforeEach(() => {
  const dati = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => dati.get(k) ?? null,
    setItem: (k: string, v: string) => void dati.set(k, v),
    removeItem: (k: string) => void dati.delete(k),
  })
  storageService.set('pazienti', [rossi, omonimo])
  storageService.set('appuntamenti', [app('a1', 'p1', { presenza: 'presente', description: 'Esercizi' }), app('a2', 'p2')])
  storageService.set('fatture', [
    fattura('1', { patientId: 'p1', generatedFile: { fileBase64: 'WORDSEGRETO' }, sistemaTs: { opposizione: true } }),
    fattura('2'),
    fattura('3', { patientId: 'p2' }),
    fattura('4', { patientId: 'eliminato' }),
  ])
})

/** I testi scritti nel PDF: ciò che si può leggere e copiare. */
function testi(byte: Uint8Array): string {
  const grezzo = Buffer.from(byte)
  let tutto = ''
  for (let i = grezzo.indexOf('stream\n'); i >= 0; i = grezzo.indexOf('stream\n', i + 7)) {
    try {
      const c = inflateSync(grezzo.subarray(i + 7)).toString('latin1')
      for (const [, hex] of c.matchAll(/<([0-9A-F]+)> Tj/g)) tutto += Buffer.from(hex, 'hex').toString('latin1') + '\n'
    } catch {
      // Non è un flusso di testo
    }
  }
  return tutto
}

it('raccoglie tutto del paziente e nulla di chi ha lo stesso nome e codice fiscale', () => {
  const d = raccogliDati(rossi)
  expect(d.paziente).toEqual(rossi)
  expect(d.appuntamenti.map((a) => a.id)).toEqual(['a1'])
  // La 2 è storica, senza collegamento; la 4 è di una scheda eliminata e ricreata
  expect(d.fatture.map((f) => f.id).sort()).toEqual(['1', '2', '4'])
  expect(JSON.stringify(d)).not.toContain('SEGRETO')
})

it('ogni campo compilato del paziente e del tutore si legge nelle sezioni', () => {
  const testo = JSON.stringify(sezioniPaziente(raccogliDati(rossi))).replace(/\u00a0/g, ' ')
  for (const v of [
    'Mario', 'Rossi', 'RSSMRA80A01H501U', '3331234567', 'Maschio', '01/01/1980', 'Via Prova 1, 40100 Bologna (BO)', 'Prima riga',
    'Martedì alle 15:30', '02/01/2026', '03/02/2026', 'Anna', 'Verdi', '3339999999', 'Modena', '04/03/2026 15:30', 'Presente',
    'Esercizi', '1/2026 del 05/03/2026', '€ 90,00 · bollo € 2,00 (n. 0126)', 'Pagata il 06/03/2026', 'con opposizione',
  ]) expect(testo).toContain(v)
})

it('il PDF conserva gli a capo, non perde voci e numera le pagine', async () => {
  storageService.set('appuntamenti', Array.from({ length: 200 }, (_, i) => app(`a${i}`, 'p1', { description: `Voce ${i}.` })))
  const byte = await creaPdfPaziente(raccogliDati({ ...rossi, notes: `Prima riga\nSeconda riga\n\n${'parola '.repeat(900)}` }))
  const pagine = (await PDFDocument.load(byte)).getPageCount()
  const t = testi(byte)
  expect(pagine).toBeGreaterThan(5)
  expect(t).toContain('Prima riga\nSeconda riga\n')
  expect(t.match(/parola/g)).toHaveLength(900)
  for (let i = 0; i < 200; i++) expect(t).toContain(`Voce ${i}.`)
  expect(t).toContain(`Pagina ${pagine} di ${pagine}`)
})

it('un paziente con pochi dati, anche rovinati, si esporta lo stesso', async () => {
  const minimo = { id: 'p9', firstName: 'Zoë', lastName: 'Kovač 😀', developmentalAge: false, birthDate: 'boh', createdAt: '', updatedAt: '' }
  const t = testi(await creaPdfPaziente(raccogliDati(minimo)))
  expect(t).toContain('Kova')
  expect(t).toContain('boh')
  expect(t.match(/Nessun dato in archivio/g)).toHaveLength(3)
})

it('il nome del file non dice di chi sono i dati e il JSON si rilegge', async () => {
  const f = await creaFilePaziente(rossi, 'json')
  expect(f.nome).toMatch(/^Dati_paziente_\d{4}-\d{2}-\d{2}\.json$/)
  expect(JSON.parse(new TextDecoder().decode(f.contenuto)).paziente).toEqual(rossi)
})

it("l'avviso sul tutore compare solo se c'è", () => {
  expect(avvisiEsportazione(rossi).join()).toContain('tutore')
  expect(avvisiEsportazione(omonimo).join()).not.toContain('tutore')
})
