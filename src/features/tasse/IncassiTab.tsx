import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { annoDi } from '../../lib/calcoloTasse'
import type { Incassi } from '../../lib/calcoloTasse'
import { dataItaliana, oggiIso } from '../../lib/esportaFatture'
import { fatturaService } from '../../lib/fatturaService'
import { useFatturaStore } from '../../stores/fatturaStore'
import type { Invoice } from '../../types/fattura'
import type { AnnoFiscale } from '../../types/tasse'
import { Avviso, Azione, importo, MESI, Nota, Riga, Righe, Sezione } from './parti'

const incassato = (f: Invoice) => Math.round(f.amount * 100) + Math.round((f.stampDuty ?? 0) * 100)

export function IncassiTab({
  annoSolare,
  incassi,
  anno,
  fatture,
  onEsterni,
}: {
  annoSolare: number
  incassi: Incassi
  anno: AnnoFiscale | undefined
  fatture: Invoice[]
  onEsterni: () => void
}) {
  const massimo = Math.max(...incassi.mesi, 1)
  const senzaData = fatture.filter((f) => incassi.senzaData.includes(f.id))
  // Nell'app le elettroniche non registrano il bollo: qui si segnalano soltanto
  const elettronicheSenzaBollo = fatture.filter(
    (f) => f.invoiceType === 'elettronica' && annoDi(f.issueDate) === annoSolare && f.amount > 77.47 && !f.stampDuty,
  ).length

  return (
    <div className="space-y-6">
      {senzaData.length > 0 && <DateMancanti key={senzaData.map((f) => f.id).join()} fatture={senzaData} />}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Sezione titolo={`Incassi mese per mese ${annoSolare}`}>
          <ul className="space-y-2">
            {incassi.mesi.map((valore, i) => (
              <li key={MESI[i]} className="flex items-center gap-3 text-sm">
                <span className="w-8 text-gray-500 dark:text-gray-400">{MESI[i]}</span>
                <span className="h-2 flex-1 rounded-r bg-transparent">
                  <span
                    className="block h-2 rounded-r bg-teal-600"
                    style={{ width: `${Math.max(0, (valore / massimo) * 100)}%` }}
                  />
                </span>
                <span className="w-24 text-right font-medium tabular-nums text-gray-900 dark:text-white">{importo(valore)}</span>
              </li>
            ))}
          </ul>
        </Sezione>
        <div className="space-y-6">
          <Sezione titolo="Totale incassato" azione={anno && <Azione onClick={onEsterni}>Altri incassi</Azione>}>
            <Righe>
              <Riga voce="Fatture dell'app, bolli compresi">{importo(incassi.totale)}</Riga>
              <Riga voce="Altri incassi inseriti a mano">{importo(anno?.incassiEsterni ?? 0)}</Riga>
              <Riga voce={<strong className="text-gray-900 dark:text-white">Totale</strong>}>
                {importo(incassi.totale + (anno?.incassiEsterni ?? 0))}
              </Riga>
            </Righe>
          </Sezione>
          <Nota>
            Conta la data di pagamento, non quella di emissione: una fattura del {annoSolare - 1} pagata nel {annoSolare} è
            un incasso {annoSolare}. Le fatture in attesa restano fuori.
          </Nota>
          {elettronicheSenzaBollo > 0 && (
            <Avviso tono="info">
              {elettronicheSenzaBollo === 1 ? '1 fattura elettronica' : `${elettronicheSenzaBollo} fatture elettroniche`} oltre
              77,47 € senza bollo registrato. Se l'hai pagato, aggiungilo fra le altre spese; se l'hai riaddebitato al
              paziente, anche fra gli altri incassi.
            </Avviso>
          )}
        </div>
      </div>
    </div>
  )
}

/** Le fatture pagate prima di questa versione non hanno una data di pagamento. */
function DateMancanti({ fatture }: { fatture: Invoice[] }) {
  const loadInvoices = useFatturaStore((s) => s.loadInvoices)
  const [date, setDate] = useState<Record<string, string>>({})
  const oggi = oggiIso()
  const valida = (d: string | undefined) => !!d && d >= '2000-01-01' && d <= oggi
  const pronte = fatture.filter((f) => valida(date[f.id]))

  const perAnno = new Map<number, number>()
  for (const f of pronte) {
    const a = annoDi(date[f.id])
    perAnno.set(a, (perAnno.get(a) ?? 0) + incassato(f))
  }

  function salva() {
    fatturaService.setDatePagamento(new Map(pronte.map((f) => [f.id, date[f.id]])))
    loadInvoices()
  }

  return (
    <Sezione
      titolo={`Fatture pagate senza data (${fatture.length})`}
      azione={
        <Azione onClick={() => setDate(Object.fromEntries(fatture.map((f) => [f.id, date[f.id] || f.issueDate])))}>
          Proponi la data di emissione
        </Azione>
      }
    >
      <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">
        Non sono nel totale finché non indichi quando le hai incassate.
      </p>
      <ul className="max-h-72 divide-y divide-gray-100 dark:divide-gray-800 overflow-y-auto">
        {fatture.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-2 pr-2 text-sm">
            <span className="min-w-0">
              <span className="block font-medium text-gray-900 dark:text-white">Fattura {f.invoiceNumber}</span>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                {f.patientLastName} {f.patientFirstName} · emessa il {dataItaliana(f.issueDate)} · {importo(incassato(f))}
              </span>
            </span>
            <input
              type="date"
              max={oggi}
              aria-label={`Data di pagamento della fattura ${f.invoiceNumber}`}
              value={date[f.id] ?? ''}
              onChange={(e) => setDate((d) => ({ ...d, [f.id]: e.target.value }))}
              className="input-field w-40 py-1.5"
            />
          </li>
        ))}
      </ul>
      {pronte.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 dark:border-gray-800 pt-4">
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Si aggiungono:{' '}
            {[...perAnno]
              .sort((a, b) => a[0] - b[0])
              .map(([a, v]) => `${importo(v)} al ${a}${a < annoDi(oggi) ? ' (anno chiuso)' : ''}`)
              .join(', ')}
          </p>
          <Button size="sm" onClick={salva}>
            Salva {pronte.length === 1 ? '1 data' : `${pronte.length} date`}
          </Button>
        </div>
      )}
    </Sezione>
  )
}
