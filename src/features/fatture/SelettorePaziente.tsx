import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { clsx } from 'clsx'
import { AnimatePresence, motion } from 'motion/react'
import { ENTRATA, USCITA } from '../../components/ui/Movimento'
import { pazienteService } from '../../lib/pazienteService'
import type { Patient } from '../../types/paziente'
import { cercaPazienti, etichettaPaziente } from './elencoPazienti'

/** Il paziente della fattura: un campo che apre la lista dei pazienti con la ricerca. */
export function SelettorePaziente({
  valore,
  selezionato,
  errore,
  onScelto,
}: {
  /** Testo del campo: resta quello della fattura anche se il paziente non è più in elenco. */
  valore: string
  selezionato: string
  errore?: string
  onScelto: (p: Patient) => void
}) {
  const [aperto, setAperto] = useState(false)
  const [cerca, setCerca] = useState('')
  const [attivo, setAttivo] = useState(0)
  const campo = useRef<HTMLButtonElement>(null)
  const riquadro = useRef<HTMLDivElement>(null)
  const lista = useRef<HTMLUListElement>(null)

  // Si rilegge a ogni apertura: la sincronizzazione può aver portato pazienti nuovi
  const tutti = useMemo(
    () => (aperto ? pazienteService.getPatients({ page: 1, pageSize: 10_000, filters: {} }).data : []),
    [aperto],
  )
  const elenco = useMemo(() => cercaPazienti(tutti, cerca), [tutti, cerca])

  useEffect(() => {
    if (!aperto) return
    // Nelle finestre basse la lista può finire sotto il bordo
    riquadro.current?.scrollIntoView({ block: 'nearest' })
    setAttivo(Math.max(0, elenco.findIndex((p) => p.id === selezionato)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aperto])

  useEffect(() => {
    lista.current?.children[attivo]?.scrollIntoView({ block: 'nearest' })
  }, [attivo, elenco])

  function apri() {
    setCerca('')
    setAperto(true)
  }

  function chiudi() {
    setAperto(false)
    campo.current?.focus()
  }

  function scegli(p: Patient) {
    onScelto(p)
    chiudi()
  }

  function handleTasti(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const passo = e.key === 'ArrowDown' ? 1 : -1
      setAttivo((i) => Math.min(Math.max(i + passo, 0), Math.max(elenco.length - 1, 0)))
    } else if (e.key === 'Enter') {
      // Non deve salvare la fattura
      e.preventDefault()
      if (elenco[attivo]) scegli(elenco[attivo])
    } else if (e.key === 'Escape') {
      // Chiude la lista, non la finestra della fattura
      e.stopPropagation()
      chiudi()
    }
  }

  return (
    <div
      className="relative flex flex-col gap-1"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setAperto(false)
      }}
    >
      <label htmlFor="paziente-fattura" className="label">
        Paziente<span className="text-red-500 ml-0.5">*</span>
      </label>
      <button
        ref={campo}
        id="paziente-fattura"
        type="button"
        aria-haspopup="listbox"
        aria-expanded={aperto}
        onClick={() => (aperto ? setAperto(false) : apri())}
        className={clsx('input-field flex items-center gap-2 text-left', errore && 'border-red-500 focus:ring-red-500')}
      >
        <span className={clsx('min-w-0 flex-1 truncate', !valore && 'text-gray-400')} title={valore || undefined}>
          {valore || 'Scegli un paziente'}
        </span>
        <ChevronDown size={16} className={clsx('flex-shrink-0 text-gray-400 transition-transform', aperto && 'rotate-180')} />
      </button>
      {/* Un pulsante non può essere obbligatorio: questo campo fa comparire qui, come
          negli altri, l'avviso del browser quando si salva senza paziente */}
      <input
        required
        tabIndex={-1}
        aria-hidden
        value={valore}
        onChange={() => {}}
        className="pointer-events-none absolute left-1/2 top-[4.25rem] h-px w-px opacity-0"
      />
      {errore && <p className="text-sm text-red-500 mt-0.5">{errore}</p>}

      <AnimatePresence>
        {aperto && (
          <motion.div
            key="lista"
            ref={riquadro}
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1, transition: ENTRATA }}
            exit={{ opacity: 0, scale: 0.98, pointerEvents: 'none', transition: USCITA }}
            className="absolute inset-x-0 top-[4.75rem] z-20 origin-top scroll-mb-4 rounded-xl border border-gray-200 bg-white shadow-xl dark:border-gray-700 dark:bg-gray-900"
          >
            <div className="relative border-b border-gray-100 p-2 dark:border-gray-800">
              <Search size={16} className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                autoFocus
                type="text"
                role="combobox"
                aria-label="Cerca paziente"
                aria-expanded
                aria-controls="elenco-pazienti"
                aria-activedescendant={elenco[attivo] ? `paziente-${elenco[attivo].id}` : undefined}
                autoComplete="off"
                placeholder="Cerca per nome, cognome o codice fiscale"
                value={cerca}
                onChange={(e) => {
                  setCerca(e.target.value)
                  setAttivo(0)
                }}
                onKeyDown={handleTasti}
                className="input-field py-2 pl-9 text-sm"
              />
            </div>
            <ul ref={lista} id="elenco-pazienti" role="listbox" className="h-60 overflow-y-scroll overscroll-contain p-1.5">
              {elenco.map((p, i) => (
                <li
                  key={p.id}
                  id={`paziente-${p.id}`}
                  role="option"
                  aria-selected={p.id === selezionato}
                  title={etichettaPaziente(p.firstName, p.lastName, p.fiscalCode)}
                  // Il fuoco resta sulla ricerca: perderlo chiuderebbe la lista prima del clic
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => setAttivo(i)}
                  onClick={() => scegli(p)}
                  className={clsx(
                    'flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-gray-100',
                    i === attivo && 'bg-teal-50 dark:bg-teal-900/30',
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">
                    {etichettaPaziente(p.firstName, p.lastName, p.fiscalCode)}
                  </span>
                  {p.id === selezionato && <Check size={15} className="flex-shrink-0 text-teal-600 dark:text-teal-400" />}
                </li>
              ))}
              {elenco.length === 0 && (
                <li className="px-3 py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                  {tutti.length === 0 ? 'Nessun paziente registrato: aggiungilo prima in Pazienti.' : 'Nessun paziente trovato.'}
                </li>
              )}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
