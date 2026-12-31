import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fatturaService } from './fatturaService'
import { avvisoCertificato, datiPerTrasmissione, sistemaTsService, trasmetti, validaPerTrasmissione } from './sistemaTsService'
import { storageService } from './storageService'
import { tasseService } from './tasseService'
import { datiSistemaTsPredefiniti, esitoDaVerificare, naturaDaProporre } from '../types/sistemaTs'
import type { OperazioneTs, StatoSistemaTS } from '../types/sistemaTs'
import type { Invoice, InvoiceInput } from '../types/fattura'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/core', () => ({ invoke }))

beforeEach(() => {
  const dati = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => dati.get(k) ?? null,
    setItem: (k: string, v: string) => void dati.set(k, v),
    removeItem: (k: string) => void dati.delete(k),
  })
  invoke.mockReset()
})

const crea = (): Invoice =>
  fatturaService.create({
    invoiceNumber: '1/2026', invoiceType: 'cartacea', patientFiscalCode: 'RSSMRA80A01H501U',
    patientFirstName: 'Mario', patientLastName: 'Rossi', description: 'Seduta', amount: 80, stampDuty: 2,
    status: 'pagata', issueDate: '2026-03-31', sistemaTs: datiSistemaTsPredefiniti('2026-03-31', 'forfettario'),
  } satisfies InvoiceInput)

function tentativo(f: Invoice, operazione: OperazioneTs, riuscito: boolean, stato: StatoSistemaTS, esitoIncerto?: boolean) {
  sistemaTsService.registraTentativo(
    f.id,
    { operazione, ambiente: 'produzione', istante: '2026-04-01T10:00:00.000Z', riuscito, esitoIncerto, protocollo: riuscito ? 'P1' : undefined },
    stato,
  )
}

describe('documento presente sul Sistema TS', () => {
  it('una variazione fallita non fa perdere né le operazioni né il protocollo', () => {
    const f = crea()
    tentativo(f, 'inserimento', true, 'inviata')
    tentativo(f, 'variazione', false, 'errore')
    expect(sistemaTsService.statoPerFattura(f)).toBe('errore')
    expect(sistemaTsService.operazioniAmmessePerFattura(f)).toEqual(['variazione', 'cancellazione'])
    sistemaTsService.rimuoviSeNonInviata(f.id)
    expect(sistemaTsService.perFattura(f.id)?.protocollo).toBe('P1')
  })

  it('un primo invio fallito si può solo ripetere', () => {
    const f = crea()
    tentativo(f, 'inserimento', false, 'errore')
    expect(sistemaTsService.operazioniAmmessePerFattura(f)).toEqual(['inserimento'])
    sistemaTsService.rimuoviSeNonInviata(f.id)
    expect(sistemaTsService.perFattura(f.id)).toBeNull()
  })

  it('si elimina solo dopo averla cancellata dal Sistema TS', () => {
    const f = crea()
    tentativo(f, 'inserimento', true, 'inviata')
    tentativo(f, 'cancellazione', false, 'errore')
    expect(fatturaService.delete(f.id)).toBe(false)
    expect(fatturaService.getById(f.id)).not.toBeNull()
    tentativo(f, 'cancellazione', true, 'cancellata')
    expect(sistemaTsService.operazioniAmmessePerFattura(f)).toEqual(['inserimento'])
    expect(fatturaService.motivoNonEliminabile(f.id)).toBeNull()
    expect(fatturaService.delete(f.id)).toBe(true)
  })

  it("l'esito incerto resta nello storico fino alla prossima operazione riuscita", async () => {
    storageService.set('profilo', { partitaIva: '01234567897', codiceFiscale: 'RSSMRA80A01H501U', dispositivo: 1 })
    const f = crea()
    invoke.mockRejectedValue({ genere: 'rete', messaggio: 'Tempo scaduto', esitoIncerto: true })
    await expect(trasmetti(f)).rejects.toMatchObject({ esitoIncerto: true })
    tentativo(f, 'inserimento', false, 'errore')
    expect(esitoDaVerificare(sistemaTsService.perFattura(f.id))).toBe(true)
    sistemaTsService.rimuoviSeNonInviata(f.id)
    expect(sistemaTsService.perFattura(f.id)).not.toBeNull()
    tentativo(f, 'inserimento', true, 'inviata')
    expect(esitoDaVerificare(sistemaTsService.perFattura(f.id))).toBe(false)
  })
})

describe('natura IVA', () => {
  it('parte dal regime, e senza regime resta da scegliere', () => {
    expect(datiSistemaTsPredefiniti('2026-03-31', 'forfettario')).toMatchObject({ naturaIva: 'N2.2' })
    expect(datiSistemaTsPredefiniti('2026-03-31', 'forfettario').aliquotaIva).toBeUndefined()
    expect(datiSistemaTsPredefiniti('2026-03-31', 'ordinario').naturaIva).toBe('N4')
    const f = { ...crea(), sistemaTs: datiSistemaTsPredefiniti('2026-03-31') }
    expect(validaPerTrasmissione(f, null).mancanti).toContain('Aliquota IVA o natura IVA, almeno una')
  })

  it('basta una fra aliquota e natura, e insieme partono tutte e due', () => {
    const conIva = (iva: { aliquotaIva?: number; naturaIva?: string }) => {
      const f = crea()
      return { ...f, sistemaTs: { ...datiSistemaTsPredefiniti('2026-03-31'), ...iva } }
    }
    const manca = 'Aliquota IVA o natura IVA, almeno una'
    expect(validaPerTrasmissione(conIva({ aliquotaIva: 0 }), null).mancanti).not.toContain(manca)
    expect(validaPerTrasmissione(conIva({ naturaIva: 'N2.2' }), null).mancanti).not.toContain(manca)
    expect(validaPerTrasmissione(conIva({ naturaIva: ' ' }), null).mancanti).toContain(manca)
    const entrambe = conIva({ aliquotaIva: 0, naturaIva: 'N2.2' })
    expect(validaPerTrasmissione(entrambe, null).mancanti.filter((m) => m.includes('IVA o'))).toEqual([])
    expect(datiPerTrasmissione(entrambe, null)).toMatchObject({ aliquotaIva: 0, naturaIva: 'N2.2' })
  })

  it('segnala le fatture salvate con aliquota 0', () => {
    const base = datiSistemaTsPredefiniti('2026-03-31')
    expect(naturaDaProporre({ ...base, aliquotaIva: 0 }, 'forfettario')).toBe('N2.2')
    expect(naturaDaProporre({ ...base, naturaIva: 'N4' }, 'forfettario')).toBe('N2.2')
    expect(naturaDaProporre({ ...base, naturaIva: 'N2.2' }, 'forfettario')).toBeUndefined()
    expect(naturaDaProporre({ ...base, aliquotaIva: 0 }, 'ordinario')).toBe('N4')
    expect(naturaDaProporre({ ...base, aliquotaIva: 22 }, 'ordinario')).toBeUndefined()
    expect(naturaDaProporre({ ...base, aliquotaIva: 0, naturaIva: 'N4' }, 'ordinario')).toBeUndefined()
    expect(naturaDaProporre({ ...base, aliquotaIva: 0 }, undefined)).toBeUndefined()
  })

  it("il regime è quello dell'anno della fattura", () => {
    storageService.set('anniFiscali', [{ id: '2025', regime: 'ordinario' }, { id: '2026', regime: 'forfettario' }])
    expect(tasseService.regimeAllaData('2025-12-31')).toBe('ordinario')
    expect(tasseService.regimeAllaData('2026-01-01')).toBe('forfettario')
    // Il 2027 non è ancora salvato: vale il 2026, come nella pagina Tasse
    expect(tasseService.regimeAllaData('2027-01-01')).toBe('forfettario')
    expect(tasseService.regimeAllaData('2024-12-31')).toBeUndefined()
  })
})

it('il certificato si segnala da 45 giorni prima', () => {
  const scadenza = Date.UTC(2027, 0, 23, 15, 27, 17)
  const c = { scadenza, scaduto: false }
  expect(avvisoCertificato(c, Date.UTC(2026, 10, 1))).toBeNull()
  expect(avvisoCertificato(c, Date.UTC(2026, 11, 24))).toContain('scade il 23/01/2027')
  expect(avvisoCertificato({ scadenza, scaduto: true }, Date.UTC(2027, 1, 1))).toContain('è scaduto il 23/01/2027')
})
