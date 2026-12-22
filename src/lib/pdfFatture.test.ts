import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import type { Invoice, InvoiceFilters } from '../types/fattura'
import { creaReport } from './esportaFatture'
import { creaPdfFatture } from './pdfFatture'

const logo = readFileSync('src-tauri/icons/logo icona blu.png')

const fattura = (n: number, extra: Partial<Invoice> = {}): Invoice => ({
  id: String(n),
  invoiceNumber: `${n}/2026`,
  patientFiscalCode: 'RSSMRA80A01H501U',
  patientFirstName: 'Mario',
  patientLastName: 'Rossi',
  description: 'Seduta',
  amount: 90,
  stampDuty: 2,
  stampDutyNumber: '01260000000008',
  status: 'pagata',
  issueDate: '2026-11-10',
  invoiceType: 'cartacea',
  createdAt: '',
  updatedAt: '',
  ...extra,
})

const pdf = (fatture: Invoice[], filtri: InvoiceFilters = {}, censurato = false) =>
  creaPdfFatture(
    creaReport({
      fatture,
      filtri,
      censurato,
      oggi: '2026-12-01',
      profilo: { nome: 'Matteo', cognome: 'Vivanet', professione: 'logopedista', partitaIva: '', dataNascita: '' },
    }),
    logo,
  )

/** Tutti i testi scritti nel PDF, uno per riga: è ciò che si può selezionare e copiare. */
function testi(byte: Uint8Array): string {
  const grezzo = Buffer.from(byte)
  const trovati: string[] = []
  for (let i = grezzo.indexOf('stream\n'); i >= 0; i = grezzo.indexOf('stream\n', i + 7)) {
    let contenuto: string
    try {
      contenuto = inflateSync(grezzo.subarray(i + 7)).toString('latin1')
    } catch {
      continue
    }
    for (const [, hex] of contenuto.matchAll(/<([0-9A-F]+)> Tj/g)) trovati.push(Buffer.from(hex, 'hex').toString('latin1'))
  }
  return trovati.join('\n')
}

describe('PDF delle fatture sul telefono', () => {
  it('300 fatture: ognuna una sola volta, intestazione e pagina su ogni foglio', async () => {
    const byte = await pdf(Array.from({ length: 300 }, (_, i) => fattura(300 - i)))
    const pagine = (await PDFDocument.load(byte)).getPageCount()
    const t = testi(byte).split('\n')
    const numeri = t.filter((r) => /^\d+\/2026$/.test(r))
    expect(numeri).toEqual(Array.from({ length: 300 }, (_, i) => `${300 - i}/2026`))
    expect(t.filter((r) => r === 'CODICE FISCALE')).toHaveLength(pagine)
    expect(t).toContain(`Pagina ${pagine} di ${pagine}`)
    expect(t.filter((r) => r === 'Riepilogo')).toHaveLength(1)
  })

  it('censurato: nel file non resta nessun dato personale, neanche dai filtri', async () => {
    const fatture = [
      fattura(1),
      fattura(2, { invoiceType: 'elettronica', azienda: 'Studio Alfa', patientFirstName: '', patientLastName: '', patientFiscalCode: '' }),
    ]
    const filtri = { patientLastName: 'Rossi' }
    // Senza censura la stessa ricerca li trova: la prova sa riconoscerli
    const visibile = testi(await pdf(fatture, filtri))
    const censurato = testi(await pdf(fatture, filtri, true))
    for (const dato of ['Mario', 'Rossi', 'Studio Alfa', 'RSSMRA80A01H501U']) {
      expect(visibile).toContain(dato)
      expect(censurato).not.toContain(dato)
    }
    expect(censurato).toContain('Dati personali censurati')
    expect(censurato).toContain('01260000000008')
  })

  it('caratteri fuori dal font, nomi lunghi, importi enormi e zero fatture non fermano l’export', async () => {
    const t = testi(
      await pdf([
        fattura(1, { patientFirstName: 'Matić Łucja', patientLastName: 'Дмитрий' }),
        fattura(2, { patientFirstName: 'Maria'.repeat(20), amount: 123456789.99 }),
      ]),
    )
    expect(t).toContain('Matic')
    expect((await PDFDocument.load(await pdf([]))).getPageCount()).toBe(1)
  })
})
