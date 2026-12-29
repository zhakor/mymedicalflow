import { describe, expect, it } from 'vitest'
import type { Patient } from '../../types/paziente'
import { cercaPazienti, etichettaPaziente } from './elencoPazienti'

const paziente = (id: string, firstName: string, lastName: string, fiscalCode?: string) =>
  ({ id, firstName, lastName, fiscalCode }) as Patient

const elenco = [
  paziente('1', 'Niccolò', 'Verdi', 'VRDNCL90A01H501A'),
  paziente('2', 'Anna', 'Rossi', 'RSSNNA80A41H501B'),
  paziente('3', 'Anna', 'Rossi', 'RSSNNA91B42F257C'),
  paziente('4', 'Bruno', 'De Luca'),
]
const trovati = (cerca: string) => cercaPazienti(elenco, cerca).map((p) => p.id)

describe('lista dei pazienti nella fattura', () => {
  it('mostra nome, cognome e codice fiscale', () => {
    expect(etichettaPaziente('Anna', 'Rossi', 'rssnna80a41h501b')).toBe('Anna Rossi - RSSNNA80A41H501B')
    expect(etichettaPaziente('Bruno', 'De Luca')).toBe('Bruno De Luca - senza codice fiscale')
    expect(etichettaPaziente('', '', '')).toBe('')
  })

  it('senza ricerca li dà tutti in ordine alfabetico', () => {
    expect(trovati('')).toEqual(['2', '3', '4', '1'])
  })

  it('cerca nome e cognome in qualunque ordine, senza badare a maiuscole e accenti', () => {
    expect(trovati('ROSSI anna')).toEqual(['2', '3'])
    expect(trovati('niccolo')).toEqual(['1'])
    expect(trovati('de lu')).toEqual(['4'])
    expect(trovati('bianchi')).toEqual([])
  })

  it('distingue gli omonimi con il codice fiscale', () => {
    expect(trovati('anna rssnna91')).toEqual(['3'])
  })
})
