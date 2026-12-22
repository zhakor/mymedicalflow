import { beforeEach, expect, it, vi } from 'vitest'
import { avvisiEliminazione } from './eliminazionePaziente'
import { pazienteService } from './pazienteService'
import { storageService } from './storageService'

const COPIE = 'Nelle copie di sicurezza già fatte i dati restano finché le nuove non le sostituiscono.'
const rossi = { id: 'p1', firstName: 'Anna', lastName: 'Rossi', fiscalCode: 'RSSMRA80A01H501U' }
// Omonima: stesso nome, altra persona
const omonima = { id: 'p2', firstName: 'Anna', lastName: 'Rossi' }
const app = (id: string, patientId: string, appointmentDate: string) => ({
  id, patientId, patientFirstName: 'Anna', patientLastName: 'Rossi', appointmentDate, appointmentTime: '10:00',
})
const fattura = (id: string, dati: object) => ({
  id, invoiceNumber: `${id}/2026`, patientFirstName: 'Anna', patientLastName: 'Rossi', issueDate: '2026-11-26', ...dati,
})

beforeEach(() => {
  const dati = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => dati.get(k) ?? null,
    setItem: (k: string, v: string) => void dati.set(k, v),
    removeItem: (k: string) => void dati.delete(k),
  })
  storageService.set('pazienti', [rossi, omonima])
  storageService.set('appuntamenti', [app('a1', 'p1', '2026-01-10'), app('a2', 'p2', '2026-01-10'), app('a3', 'p1', '2099-01-10')])
  // La seconda è collegata solo dal codice fiscale, come le fatture storiche
  storageService.set('fatture', [fattura('f1', { patientId: 'p1' }), fattura('f2', { patientFiscalCode: 'rssmra80a01h501u' })])
})

const id = (chiave: string) => storageService.get<{ id: string }[]>(chiave)?.map((r) => r.id)

it('con il paziente spariscono i suoi appuntamenti, passati e futuri, e non quelli di un omonimo', () => {
  const fatture = storageService.get('fatture')
  expect(pazienteService.delete('p1')).toBe(true)
  expect(id('pazienti')).toEqual(['p2'])
  expect(id('appuntamenti')).toEqual(['a2'])
  expect(storageService.get('fatture')).toEqual(fatture)
})

it('un paziente che non esiste non tocca nulla', () => {
  expect(pazienteService.delete('assente')).toBe(false)
  expect(id('appuntamenti')).toEqual(['a1', 'a2', 'a3'])
})

it("l'avviso conta ciò che si elimina e ciò che resta", () => {
  expect(avvisiEliminazione(rossi)).toEqual([
    'Verranno eliminati anche i suoi 2 appuntamenti, passati e futuri.',
    'Le sue 2 fatture restano in archivio, con nome e codice fiscale, per gli obblighi fiscali.',
    COPIE,
  ])
  expect(avvisiEliminazione(omonima)).toEqual(['Verrà eliminato anche il suo appuntamento.', COPIE])
  expect(avvisiEliminazione({ id: 'p9' })).toEqual([COPIE])
})
