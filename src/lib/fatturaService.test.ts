import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Invoice } from '../types/fattura'
import { fatturaService } from './fatturaService'

const archivio = vi.hoisted(() => ({ fatture: [] as unknown[] }))
vi.mock('./storageService', () => ({
  storageService: {
    get: (chiave: string) => (chiave === 'fatture' ? [...archivio.fatture] : null),
    set: (chiave: string, valore: unknown[]) => {
      if (chiave === 'fatture') archivio.fatture = valore
    },
  },
}))

const fattura = (invoiceNumber: string, invoiceType: Invoice['invoiceType'], extra: Partial<Invoice> = {}): Invoice => ({
  id: `id-${invoiceNumber}`,
  invoiceNumber,
  patientFiscalCode: '',
  patientFirstName: 'Mario',
  patientLastName: 'Rossi',
  description: 'Seduta',
  amount: 50,
  stampDuty: 0,
  status: 'in_attesa',
  issueDate: '2026-12-01',
  invoiceType,
  createdAt: '',
  updatedAt: '',
  ...extra,
})

const numeri = () => fatturaService.getFiltered().map((f) => f.invoiceNumber)

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-29T10:00:00') })
  archivio.fatture = []
})

afterEach(() => {
  vi.useRealTimers()
})

describe('serie separate per cartacee ed elettroniche', () => {
  it('ogni serie parte da 1 e conta per conto suo', () => {
    expect(fatturaService.getNextInvoiceNumber('cartacea')).toBe('1/2026')
    expect(fatturaService.getNextInvoiceNumber('elettronica')).toBe('1E/2026')
    archivio.fatture = [fattura('12/2026', 'cartacea'), fattura('1E/2026', 'elettronica'), fattura('2E/2026', 'elettronica')]
    expect(fatturaService.getNextInvoiceNumber('cartacea')).toBe('13/2026')
    expect(fatturaService.getNextInvoiceNumber('elettronica')).toBe('3E/2026')
  })

  it('un\'elettronica emessa prima della separazione tiene occupato il suo numero fra le cartacee', () => {
    archivio.fatture = [fattura('4/2026', 'cartacea'), fattura('5/2026', 'elettronica')]
    expect(fatturaService.getNextInvoiceNumber('cartacea')).toBe('6/2026')
    expect(fatturaService.getNextInvoiceNumber('elettronica')).toBe('1E/2026')
  })

  it('con l\'anno nuovo ripartono tutte e due', () => {
    archivio.fatture = [fattura('12/2026', 'cartacea'), fattura('7E/2026', 'elettronica')]
    vi.setSystemTime(new Date('2027-01-02T10:00:00'))
    expect(fatturaService.getNextInvoiceNumber('cartacea')).toBe('1/2027')
    expect(fatturaService.getNextInvoiceNumber('elettronica')).toBe('1E/2027')
  })

  it('le bozze contano solo per i numeri provvisori della loro serie', () => {
    archivio.fatture = [fattura('1E/2026', 'elettronica'), fattura('2E/2026', 'elettronica', { bozza: true })]
    expect(fatturaService.getNextInvoiceNumber('elettronica')).toBe('2E/2026')
    expect(fatturaService.getNextDraftNumber('elettronica')).toBe('3E/2026')
    expect(fatturaService.getNextDraftNumber('cartacea')).toBe('1/2026')
  })

  it('lo stesso progressivo nelle due serie non è un doppione', () => {
    archivio.fatture = [fattura('3/2026', 'cartacea')]
    expect(fatturaService.isDuplicateNumber('3E/2026')).toBe(false)
    archivio.fatture.push(fattura('3E/2026', 'elettronica'))
    expect(fatturaService.isDuplicateNumber('3e/2026')).toBe(true)
    expect(fatturaService.isDuplicateNumber('3E/2026', 'id-3E/2026')).toBe(false)
  })

  it('in elenco le serie si alternano per data, ognuna nel suo ordine', () => {
    archivio.fatture = [
      fattura('1E/2026', 'elettronica', { issueDate: '2026-11-15' }),
      fattura('30/2026', 'cartacea', { issueDate: '2026-11-10' }),
      fattura('31/2026', 'cartacea', { issueDate: '2026-11-20' }),
      // Retrodatata: resta comunque dopo la 31 nella sua serie
      fattura('32/2026', 'cartacea', { issueDate: '2026-11-05' }),
      fattura('2E/2026', 'elettronica', { issueDate: '2026-12-20' }),
      fattura('9E/2025', 'elettronica', { issueDate: '2025-12-30' }),
    ]
    expect(numeri()).toEqual(['2E/2026', '1E/2026', '32/2026', '31/2026', '30/2026', '9E/2025'])
  })
})