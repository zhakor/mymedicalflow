/**
 * Copia dei dati di un paziente, da consegnare a chi la chiede (GDPR, artt. 15
 * e 20): tutto ciò che l'archivio contiene su quella persona, e niente di altri.
 *
 * Il JSON porta i dati così come sono salvati; le sezioni qui sotto sono la
 * versione da leggere, disegnata da `pdfPaziente.ts`.
 */

import type { Appointment } from '../types/appuntamento'
import { STATO_PRESENZA_DEFAULT, STATO_PRESENZA_LABELS } from '../types/appuntamento'
import type { Invoice } from '../types/fattura'
import { INVOICE_STATUS_LABELS, INVOICE_TYPE_LABELS } from '../types/fattura'
import type { Guardian, Patient } from '../types/paziente'
import { GENDER_LABELS, WEEKDAY_LABELS } from '../types/paziente'
import type { TrasmissioneTs } from '../types/sistemaTs'
import { STATO_STS_LABELS } from '../types/sistemaTs'
import { appuntamentoService } from './appuntamentoService'
import { euro, oggiIso } from './esportaFatture'
import { fatturaService } from './fatturaService'
import { pazienteService } from './pazienteService'
import { profiloService } from './profiloService'
import { servizioService } from './servizioService'
import { sistemaTsService } from './sistemaTsService'

export type FormatoExport = 'pdf' | 'json'

export const FORMATI: Record<FormatoExport, { titolo: string; dettaglio: string }> = {
  pdf: { titolo: 'PDF', dettaglio: 'Da leggere o stampare: è la copia da dare di solito.' },
  json: { titolo: 'JSON', dettaglio: 'Per trasferire i dati in un altro programma. Contiene le stesse informazioni.' },
}

/** Da dire prima di creare il file, su PC e telefono. */
export function avvisiEsportazione(p: Pick<Patient, 'guardian'>): string[] {
  return [
    'Dallo solo al paziente o a chi lo rappresenta, dopo aver controllato chi lo chiede.',
    'Rileggi note e descrizioni degli appuntamenti: se parlano di altre persone, valuta se toglierle dalla copia.',
    ...(p.guardian ? ['Contiene anche i dati del tutore.'] : []),
    'Il file non è protetto da password: chi lo apre legge tutto.',
    'I file Word delle fatture non sono compresi, i loro dati sì.',
  ]
}

export interface DatiPaziente {
  esportatoIl: string
  professionista: string
  paziente: Patient
  appuntamenti: (Appointment & { servizio: string })[]
  fatture: (Omit<Invoice, 'generatedFile'> & { trasmissioneSistemaTs: TrasmissioneTs | null })[]
}

export function raccogliDati(p: Patient): DatiPaziente {
  const profilo = profiloService.get()
  const servizi = servizioService.getAll()
  return {
    esportatoIl: oggiIso(),
    professionista: `${profilo?.nome ?? ''} ${profilo?.cognome ?? ''}`.trim(),
    paziente: p,
    appuntamenti: appuntamentoService
      .getByPatientId(p.id)
      .map((a) => ({ ...a, servizio: servizioService.nomeDi(a, servizi) })),
    fatture: fatturaService
      .getByPatient(p.id, p.fiscalCode)
      // Trovate anche per codice fiscale: quelle di un altro paziente restano fuori
      .filter((f) => !f.patientId || f.patientId === p.id || !pazienteService.getById(f.patientId))
      .map(({ generatedFile: _, ...f }) => ({ ...f, trasmissioneSistemaTs: sistemaTsService.perFattura(f.id) })),
  }
}

// ─── Versione da leggere ──────────────────────────────────────────────────────

export interface SezionePaziente {
  titolo: string
  righe: [etichetta: string, valore: string][]
}

/** Una data rovinata resta com'è: non deve impedire la copia. */
const data = (iso?: string) =>
  iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('/') : (iso ?? '')
const piene = (righe: [string, string | undefined][]) => righe.filter((r): r is [string, string] => !!r[1])
const unisci = (parti: (string | false | undefined)[], fra = ' · ') => parti.filter(Boolean).join(fra)

const residenza = (r: Patient | Guardian) =>
  unisci([r.address, unisci([r.postalCode, r.city, r.province && `(${r.province})`], ' ')], ', ')

function rigaFattura(f: DatiPaziente['fatture'][number]): [string, string] {
  const ts = f.trasmissioneSistemaTs
  const intestata = unisci([f.patientFirstName, f.patientLastName], ' ')
  const bollo =
    f.stampDuty > 0 &&
    `bollo ${euro(Math.round(f.stampDuty * 100))}${f.stampDutyNumber ? ` (n. ${f.stampDutyNumber})` : ''}`
  return [
    unisci([f.invoiceNumber, data(f.issueDate)], ' del '),
    unisci(
      [
        unisci([f.azienda, intestata, f.patientFiscalCode]),
        f.description,
        unisci([euro(Math.round(f.amount * 100)), bollo]),
        unisci([
          INVOICE_TYPE_LABELS[f.invoiceType],
          f.bozza && 'Bozza',
          f.status === 'pagata' && f.dataPagamento ? `Pagata il ${data(f.dataPagamento)}` : INVOICE_STATUS_LABELS[f.status],
        ]),
        f.sistemaTs &&
          unisci([
            `Sistema Tessera Sanitaria: ${STATO_STS_LABELS[ts?.stato ?? 'da_inviare'].toLowerCase()}`,
            ts?.protocollo && `protocollo ${ts.protocollo}`,
            f.sistemaTs.opposizione && "con opposizione all'invio all'Agenzia delle Entrate",
          ]),
      ],
      '\n',
    ),
  ]
}

export function sezioniPaziente({ paziente: p, appuntamenti, fatture }: DatiPaziente): SezionePaziente[] {
  const g = p.guardian
  return [
    {
      titolo: 'Dati anagrafici',
      righe: piene([
        ['Nome', p.firstName],
        ['Cognome', p.lastName],
        ['Codice fiscale', p.fiscalCode],
        ['Data di nascita', data(p.birthDate)],
        ['Sesso', p.gender && GENDER_LABELS[p.gender]],
        ['Cellulare', p.phoneNumber],
        ['Residenza', residenza(p)],
        ['Età evolutiva', p.developmentalAge ? 'Sì' : 'No'],
        ['Giorno fisso', p.fixedSlot && `${WEEKDAY_LABELS[p.fixedSlot.weekday]} alle ${p.fixedSlot.time}`],
        ['Registrato il', data(p.createdAt)],
        ['Ultima modifica', data(p.updatedAt)],
      ]),
    },
    ...(g
      ? [
          {
            titolo: 'Tutore',
            righe: piene([
              ['Nome', g.firstName],
              ['Cognome', g.lastName],
              ['Codice fiscale', g.fiscalCode],
              ['Data di nascita', data(g.birthDate)],
              ['Sesso', g.gender && GENDER_LABELS[g.gender]],
              ['Cellulare', g.phoneNumber],
              ['Residenza', residenza(g)],
            ]),
          },
        ]
      : []),
    { titolo: 'Note', righe: piene([['', p.notes]]) },
    {
      titolo: 'Appuntamenti',
      righe: appuntamenti.map((a) => [
        `${data(a.appointmentDate)} ${a.appointmentTime}`,
        unisci([`${a.servizio} · ${STATO_PRESENZA_LABELS[a.presenza ?? STATO_PRESENZA_DEFAULT]}`, a.description], '\n'),
      ]),
    },
    { titolo: 'Fatture', righe: fatture.map(rigaFattura) },
  ]
}
