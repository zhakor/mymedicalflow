import type { Patient } from '../../types/paziente'

/** «Mario Rossi - RSSMRA80A01H501U»: il codice fiscale distingue gli omonimi. */
export function etichettaPaziente(nome: string, cognome: string, codiceFiscale?: string): string {
  const completo = `${nome} ${cognome}`.trim()
  return completo && `${completo} - ${codiceFiscale?.toUpperCase() || 'senza codice fiscale'}`
}

/** Minuscolo e senza accenti: «niccolo» trova «Niccolò». */
const semplice = (testo: string) =>
  testo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** Pazienti con tutte le parole cercate, in qualunque ordine, dalla A alla Z come si leggono. */
export function cercaPazienti(pazienti: Patient[], cerca: string): Patient[] {
  const parole = semplice(cerca).split(/\s+/).filter(Boolean)
  return pazienti
    .filter((p) => {
      const testo = semplice(`${p.firstName} ${p.lastName} ${p.fiscalCode ?? ''}`)
      return parole.every((parola) => testo.includes(parola))
    })
    .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, 'it'))
}
