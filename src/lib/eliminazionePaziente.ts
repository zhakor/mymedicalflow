/**
 * Cosa succede eliminando un paziente, da dire prima della conferma su PC e
 * telefono. La cancellazione è in `pazienteService.delete`.
 */

import { appuntamentoService } from './appuntamentoService'
import { fatturaService } from './fatturaService'
import type { Patient } from '../types/paziente'

export function avvisiEliminazione(p: Pick<Patient, 'id' | 'fiscalCode'>): string[] {
  const appuntamenti = appuntamentoService.getByPatientId(p.id).length
  const fatture = fatturaService.getByPatient(p.id, p.fiscalCode).length
  const avvisi: string[] = []
  if (appuntamenti === 1) avvisi.push('Verrà eliminato anche il suo appuntamento.')
  if (appuntamenti > 1) avvisi.push(`Verranno eliminati anche i suoi ${appuntamenti} appuntamenti, passati e futuri.`)
  if (fatture === 1) avvisi.push('La sua fattura resta in archivio, con nome e codice fiscale, per gli obblighi fiscali.')
  if (fatture > 1) avvisi.push(`Le sue ${fatture} fatture restano in archivio, con nome e codice fiscale, per gli obblighi fiscali.`)
  avvisi.push('Nelle copie di sicurezza già fatte i dati restano finché le nuove non le sostituiscono.')
  return avvisi
}
