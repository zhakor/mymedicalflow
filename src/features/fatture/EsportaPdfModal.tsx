import { useEffect, useRef, useState } from 'react'
import { FileDown, X } from 'lucide-react'
import { clsx } from 'clsx'
import { Button } from '../../components/ui/Button'
import { censura, conta, creaReport, nomeFilePdf, oggiIso } from '../../lib/esportaFatture'
import { fatturaService } from '../../lib/fatturaService'
import { impostazioniService } from '../../lib/impostazioniService'
import { profiloService } from '../../lib/profiloService'
import { esportaPdf } from '../../lib/reportFatture'
import type { InvoiceFilters } from '../../types/fattura'
import { Finestra, Pannello } from '../../components/ui/Movimento'

interface EsportaPdfModalProps {
  /** Filtri applicati alla tabella, non quelli ancora da confermare. */
  filtri: InvoiceFilters
  filtriAttivi: boolean
  onClose: () => void
  onEsportato: (message: string) => void
}

export function EsportaPdfModal({ filtri, filtriAttivi, onClose, onEsportato }: EsportaPdfModalProps) {
  const [soloFiltrate, setSoloFiltrate] = useState(filtriAttivi)
  // Di base senza dati dei pazienti: per averli nel PDF bisogna sceglierlo
  const [censurato, setCensurato] = useState(true)
  const [inCorso, setInCorso] = useState(false)
  // Lo stato si aggiorna al render successivo: il doppio clic lo ferma il ref
  const occupato = useRef(false)
  const [errore, setErrore] = useState<string | null>(null)

  const tutte = fatturaService.getFiltered()
  const filtrate = filtriAttivi ? fatturaService.getFiltered(filtri) : tutte
  const selezione = soloFiltrate ? filtrate : tutte
  const bozze = selezione.filter((f) => f.bozza).length
  const esempio = selezione.find((f) => f.patientFiscalCode)
  const nomeEsempio = esempio ? `${esempio.patientFirstName} ${esempio.patientLastName}` : 'Mario Rossi'
  const cfEsempio = esempio?.patientFiscalCode ?? 'RSSMRA80A01H501U'

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !occupato.current) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  async function esporta() {
    if (occupato.current) return
    occupato.current = true
    setInCorso(true)
    setErrore(null)
    try {
      const applicati = soloFiltrate ? filtri : {}
      const report = creaReport({
        fatture: selezione,
        filtri: applicati,
        profilo: profiloService.get(),
        censurato,
        oggi: oggiIso(),
      })
      const percorso = await esportaPdf(report, nomeFilePdf(applicati, censurato), impostazioniService.get().cartellaSalvataggio)
      if (percorso) onEsportato(`PDF con ${conta(report.fatture.length)} salvato in ${percorso}`)
    } catch (e) {
      setErrore(e instanceof Error ? e.message : String(e))
    } finally {
      occupato.current = false
      setInCorso(false)
    }
  }

  return (
    <Finestra
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget && !inCorso) onClose() }}
    >
      <Pannello
        role="dialog"
        aria-modal="true"
        aria-labelledby="esporta-pdf-titolo"
        className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-lg border border-gray-100 dark:border-gray-800 p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="esporta-pdf-titolo" className="font-semibold text-gray-900 dark:text-white">
              Esporta fatture in PDF
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Il documento conterrà{' '}
              <span className="font-medium text-gray-900 dark:text-white">{conta(selezione.length)}</span>, con il
              riepilogo del guadagnato e dei bolli all'inizio.
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={inCorso}
            aria-label="Chiudi"
            className="w-7 h-7 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors flex-shrink-0"
          >
            <X size={15} />
          </button>
        </div>

        {filtriAttivi && (
          <fieldset className="mt-5" disabled={inCorso}>
            <legend className="label">Quali fatture</legend>
            <div className="grid grid-cols-2 gap-3">
              <Scelta
                nome="selezione"
                attiva={soloFiltrate}
                onScegli={() => setSoloFiltrate(true)}
                titolo="Risultati filtrati"
                dettaglio={conta(filtrate.length)}
              />
              <Scelta
                nome="selezione"
                attiva={!soloFiltrate}
                onScegli={() => setSoloFiltrate(false)}
                titolo="Tutte le fatture"
                dettaglio={conta(tutte.length)}
              />
            </div>
          </fieldset>
        )}

        <fieldset className="mt-5" disabled={inCorso}>
          <legend className="label">Dati personali (nome, cognome, azienda, codice fiscale)</legend>
          <div className="grid grid-cols-2 gap-3">
            <Scelta
              nome="dati-personali"
              attiva={censurato}
              onScegli={() => setCensurato(true)}
              titolo="Censurati"
              dettaglio={`${censura(nomeEsempio)}\n${censura(cfEsempio)}`}
            />
            <Scelta
              nome="dati-personali"
              attiva={!censurato}
              onScegli={() => setCensurato(false)}
              titolo="Visibili"
              dettaglio={`${nomeEsempio}\n${cfEsempio}`}
            />
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
            {censurato
              ? 'Adatto al commercialista: restano numero, data, bollo, tipo, stato e importi.'
              : 'Il PDF contiene i dati dei pazienti. Per inviarlo ad altri scegli «Censurati».'}
          </p>
        </fieldset>

        {bozze > 0 && (
          <p className="text-xs text-amber-600 dark:text-amber-400 mt-4">
            {bozze === 1
              ? 'È compresa una bozza: ha un numero provvisorio e nel PDF è segnata «Bozza».'
              : `Sono comprese ${bozze} bozze: hanno un numero provvisorio e nel PDF sono segnate «Bozza».`}
          </p>
        )}

        {errore && (
          <p role="alert" className="mt-4 px-4 py-3 rounded-xl text-sm border bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-700 dark:text-red-400">
            {errore}
          </p>
        )}

        <div className="flex justify-end gap-3 mt-6">
          <Button variant="secondary" onClick={onClose} disabled={inCorso}>
            Annulla
          </Button>
          <Button onClick={esporta} loading={inCorso}>
            {!inCorso && <FileDown size={16} />}
            Esporta PDF
          </Button>
        </div>
      </Pannello>
    </Finestra>
  )
}

export function Scelta({
  nome,
  attiva,
  onScegli,
  titolo,
  dettaglio,
}: {
  nome: string
  attiva: boolean
  onScegli: () => void
  titolo: string
  dettaglio: string
}) {
  return (
    <label
      className={clsx(
        'block rounded-xl border px-4 py-3 cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-teal-500',
        attiva
          ? 'border-teal-500 bg-teal-50 dark:bg-teal-900/20'
          : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800/60',
      )}
    >
      <input type="radio" name={nome} checked={attiva} onChange={onScegli} className="sr-only" />
      <span className="block text-sm font-medium text-gray-900 dark:text-white">{titolo}</span>
      <span className="block text-xs text-gray-500 dark:text-gray-400 mt-0.5 whitespace-pre-line">{dettaglio}</span>
    </label>
  )
}
