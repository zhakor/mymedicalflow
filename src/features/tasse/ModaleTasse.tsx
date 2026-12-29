import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { annoDi, incassiDaFatture, rettificheAnniChiusi } from '../../lib/calcoloTasse'
import type { Rettifica } from '../../lib/calcoloTasse'
import { oggiIso } from '../../lib/esportaFatture'
import { fatturaService } from '../../lib/fatturaService'
import { useTasseStore } from '../../stores/tasseStore'
import type { DatiFiscali } from '../../types/tasse'
import { importo } from './parti'
import { motion } from 'motion/react'
import { Finestra, pannello, useInerteInUscita } from '../../components/ui/Movimento'

/** Si applica ai dati del momento: nel frattempo può averne portati la sincronizzazione. */
export type Modifica = (dati: DatiFiscali) => DatiFiscali

interface ModaleTasseProps {
  titolo: string
  descrizione?: ReactNode
  etichettaSalva?: string
  /** Restituisce la modifica da salvare, o null se manca qualcosa o c'è un altro passaggio. */
  prepara: () => Modifica | null
  elimina?: Modifica
  onIndietro?: () => void
  onClose: () => void
  children: ReactNode
}

/**
 * Finestra di tutte le modifiche fiscali. Un salvataggio che cambia un anno
 * già chiuso passa sempre dall'anteprima delle conseguenze.
 */
export function ModaleTasse({
  titolo,
  descrizione,
  etichettaSalva = 'Salva',
  prepara,
  elimina,
  onIndietro,
  onClose,
  children,
}: ModaleTasseProps) {
  const salva = useTasseStore((s) => s.salva)
  const [conferma, setConferma] = useState<{ modifica: Modifica; rettifiche: Rettifica[]; elimina: boolean } | null>(null)
  const [inCorso, setInCorso] = useState(false)
  // Lo stato si aggiorna al render successivo: il doppio clic lo ferma il ref
  const occupato = useRef(false)
  const [errore, setErrore] = useState<string | null>(null)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !occupato.current) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  async function applica(modifica: Modifica) {
    if (occupato.current) return
    occupato.current = true
    setInCorso(true)
    setErrore(null)
    try {
      await salva(modifica(useTasseStore.getState().dati))
      onClose()
    } catch (e) {
      setErrore(e instanceof Error ? e.message : String(e))
      setInCorso(false)
    } finally {
      occupato.current = false
    }
  }

  function proponi(modifica: Modifica, eliminazione = false) {
    const { dati } = useTasseStore.getState()
    const fatture = fatturaService.getFiltered()
    const rettifiche = rettificheAnniChiusi(dati, modifica(dati), annoDi(oggiIso()), (a) => incassiDaFatture(a, fatture))
    if (rettifiche.length > 0 || eliminazione) setConferma({ modifica, rettifiche, elimina: eliminazione })
    else void applica(modifica)
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (conferma) {
      void applica(conferma.modifica)
      return
    }
    const modifica = prepara()
    if (modifica) proponi(modifica)
  }

  return (
    <Finestra className="fixed inset-0 z-50 flex items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] bg-black/40 backdrop-blur-sm">
      <motion.form
        ref={useInerteInUscita<HTMLFormElement>()}
        variants={pannello}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modale-tasse-titolo"
        noValidate
        onSubmit={onSubmit}
        className="flex max-h-[min(90vh,100%)] w-full max-w-xl flex-col rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6">
          <div>
            <h2 id="modale-tasse-titolo" className="text-lg font-semibold text-gray-900 dark:text-white">
              {conferma ? (conferma.elimina ? 'Elimina versamento' : 'Modifichi un anno chiuso') : titolo}
            </h2>
            {!conferma && descrizione && (
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{descrizione}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={inCorso}
            aria-label="Chiudi"
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {/* Nascosti e non smontati: tornando indietro le risposte restano */}
          <div className={conferma ? 'hidden' : 'space-y-4'}>{children}</div>
          {conferma && <Anteprima rettifiche={conferma.rettifiche} elimina={conferma.elimina} />}
          {errore && (
            <p role="alert" className="mt-4 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 px-4 py-3 text-sm text-red-700 dark:text-red-400">
              {errore}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-gray-100 dark:border-gray-800 px-6 py-4">
          <div>
            {!conferma && elimina && (
              <Button type="button" variant="ghost" className="text-red-600 dark:text-red-400" onClick={() => proponi(elimina, true)}>
                Elimina
              </Button>
            )}
          </div>
          <div className="flex gap-3">
            <Button
              type="button"
              variant="secondary"
              disabled={inCorso}
              onClick={conferma ? () => setConferma(null) : (onIndietro ?? onClose)}
            >
              {conferma || onIndietro ? 'Indietro' : 'Annulla'}
            </Button>
            <Button type="submit" variant={conferma?.elimina ? 'danger' : 'primary'} loading={inCorso}>
              {conferma ? (conferma.elimina ? 'Elimina' : 'Conferma e salva') : etichettaSalva}
            </Button>
          </div>
        </div>
      </motion.form>
    </Finestra>
  )
}

function Anteprima({ rettifiche, elimina }: { rettifiche: Rettifica[]; elimina: boolean }) {
  const valore = (v: number | null) => (v === null ? 'Nessuna stima' : importo(v))
  return (
    <div className="space-y-4 text-sm text-gray-600 dark:text-gray-400">
      {elimina && <p>Il versamento non conterà più nei calcoli.</p>}
      {rettifiche.length > 0 && (
        <>
          <p>
            Cambiano i risultati di anni già conclusi. Se hai già presentato la dichiarazione, parlane con il
            commercialista.
          </p>
          <table className="w-full">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
                <th className="pb-2 font-semibold">Voce</th>
                <th className="pb-2 text-right font-semibold">Prima</th>
                <th className="pb-2 text-right font-semibold">Dopo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {rettifiche.map((r) => (
                <tr key={`${r.anno}-${r.voce}`}>
                  <td className="py-2">
                    {r.voce} {r.anno}
                  </td>
                  <td className="py-2 text-right tabular-nums">{valore(r.prima)}</td>
                  <td className="py-2 text-right font-semibold tabular-nums text-gray-900 dark:text-white">{valore(r.dopo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}
