import { useEffect, useState } from 'react'
import { FileDown, X } from 'lucide-react'
import { clsx } from 'clsx'
import { Button } from '../../components/ui/Button'
import { salvaConNome } from '../../lib/documentService'
import { avvisiEsportazione, FORMATI } from '../../lib/esportaPaziente'
import type { FormatoExport } from '../../lib/esportaPaziente'
import type { Patient } from '../../types/paziente'
import { Scelta } from '../fatture/EsportaPdfModal'
import { Finestra, Pannello } from '../../components/ui/Movimento'

/** La copia dei dati di un paziente, da consegnare a chi la chiede. */
export function EsportaPazienteModal({ paziente, onClose }: { paziente: Patient; onClose: () => void }) {
  const [formato, setFormato] = useState<FormatoExport>('pdf')
  const [inCorso, setInCorso] = useState(false)
  const [esito, setEsito] = useState<{ testo: string; errore: boolean } | null>(null)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !inCorso) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, inCorso])

  async function esporta() {
    setInCorso(true)
    setEsito(null)
    try {
      const { creaFilePaziente } = await import('../../lib/pdfPaziente')
      const { nome, contenuto } = await creaFilePaziente(paziente, formato)
      const percorso = await salvaConNome(contenuto, nome, 'Salva i dati del paziente')
      if (percorso) setEsito({ testo: `File salvato in ${percorso}`, errore: false })
    } catch (e) {
      setEsito({ testo: e instanceof Error ? e.message : String(e), errore: true })
    } finally {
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
        aria-labelledby="esporta-paziente-titolo"
        className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-lg max-h-full overflow-y-auto border border-gray-100 dark:border-gray-800 p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="esporta-paziente-titolo" className="font-semibold text-gray-900 dark:text-white">
              Esporta i dati del paziente
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Copia dei dati di{' '}
              <span className="font-medium text-gray-900 dark:text-white">
                {paziente.firstName} {paziente.lastName}
              </span>
              : anagrafica, note, appuntamenti e fatture.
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

        <fieldset className="mt-5" disabled={inCorso}>
          <legend className="label">Formato</legend>
          <div className="grid grid-cols-2 gap-3">
            {(['pdf', 'json'] as const).map((f) => (
              <Scelta
                key={f}
                nome="formato-paziente"
                attiva={formato === f}
                onScegli={() => setFormato(f)}
                titolo={FORMATI[f].titolo}
                dettaglio={FORMATI[f].dettaglio}
              />
            ))}
          </div>
        </fieldset>

        <p className="label mt-5">Prima di consegnarlo</p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm text-gray-600 dark:text-gray-400">
          {avvisiEsportazione(paziente).map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>

        {esito && (
          <p
            role={esito.errore ? 'alert' : 'status'}
            className={clsx(
              'mt-4 px-4 py-3 rounded-xl text-sm border break-words',
              esito.errore
                ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-700 dark:text-red-400'
                : 'bg-teal-50 dark:bg-teal-900/20 border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-400',
            )}
          >
            {esito.testo}
          </p>
        )}

        <div className="flex justify-end gap-3 mt-6">
          <Button variant="secondary" onClick={onClose} disabled={inCorso}>
            {esito && !esito.errore ? 'Chiudi' : 'Annulla'}
          </Button>
          <Button onClick={esporta} loading={inCorso}>
            {!inCorso && <FileDown size={16} />}
            Esporta
          </Button>
        </div>
      </Pannello>
    </Finestra>
  )
}
