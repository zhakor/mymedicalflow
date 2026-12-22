import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Lock } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { attivaBlocco, disattivaBlocco, modificaBlocco } from '../../lib/bloccoService'
import { isTauri } from '../../lib/documentService'
import { useBloccoStore } from '../../stores/bloccoStore'
import { CampoPin } from './CampoPin'

const MINUTI = [1, 5, 10, 15, 30]

type Azione = 'attiva' | 'modifica' | 'togli'

const TITOLI: Record<Azione, string> = {
  attiva: 'Attiva il blocco',
  modifica: 'Salva',
  togli: 'Togli il PIN',
}

export function BloccoCard({ onFeedback }: { onFeedback: (testo: string, tipo?: 'success' | 'error') => void }) {
  const { attivo, bloccata, minuti, blocca, carica } = useBloccoStore()
  const [azione, setAzione] = useState<Azione | null>(null)
  const [pin, setPin] = useState('')
  const [nuovo, setNuovo] = useState('')
  const [ripetuto, setRipetuto] = useState('')
  const [scelti, setScelti] = useState(minuti)
  const [errore, setErrore] = useState<string | null>(null)
  const [inCorso, setInCorso] = useState(false)

  function apri(a: Azione | null) {
    setAzione(a)
    setPin('')
    setNuovo('')
    setRipetuto('')
    setScelti(minuti)
    setErrore(null)
  }

  // Un PIN scritto a metà non resta nei campi mentre l'app è bloccata
  useEffect(() => {
    if (bloccata) apri(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bloccata])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (nuovo !== ripetuto) {
      setErrore('I due PIN non coincidono.')
      return
    }
    setInCorso(true)
    setErrore(null)
    try {
      if (azione === 'attiva') await attivaBlocco(nuovo, scelti)
      else if (azione === 'modifica') await modificaBlocco(pin, nuovo || null, scelti)
      else await disattivaBlocco(pin)
      await carica()
      apri(null)
      onFeedback(
        azione === 'attiva' ? 'Blocco con PIN attivo.' : azione === 'togli' ? 'PIN rimosso.' : 'Blocco aggiornato.',
      )
    } catch (err) {
      setErrore(err instanceof Error ? err.message : String(err))
      setPin('')
    } finally {
      setInCorso(false)
    }
  }

  // Nel browser di sviluppo non c'è il backend che fa il controllo
  if (!isTauri()) return null

  return (
    <Card>
      <div className="flex items-center justify-between gap-3 mb-1">
        <h3 className="font-semibold text-gray-900 dark:text-white">Blocco con PIN</h3>
        <Badge variant={attivo ? 'success' : 'muted'}>{attivo ? 'Attivo' : 'Non attivo'}</Badge>
      </div>
      <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
        {attivo
          ? `L'app chiede il PIN all'apertura, dopo ${minuti} minut${minuti === 1 ? 'o' : 'i'} senza mouse né tastiera e prima di mostrare il codice di recupero.`
          : "Senza PIN, chi usa questo computer con il tuo account Windows aperto può vedere i dati dei pazienti. Con il PIN l'app si blocca all'apertura e quando ti allontani."}
      </p>

      {azione === null ? (
        <div className="flex flex-wrap gap-2">
          {attivo ? (
            <>
              <Button variant="secondary" size="sm" onClick={blocca}>
                <Lock size={14} />
                Blocca ora
              </Button>
              <Button variant="secondary" size="sm" onClick={() => apri('modifica')}>
                Cambia PIN o tempo
              </Button>
              <Button variant="ghost" size="sm" onClick={() => apri('togli')}>
                Togli il PIN
              </Button>
            </>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => apri('attiva')}>
              <Lock size={14} />
              Imposta un PIN
            </Button>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {azione !== 'attiva' && (
              <CampoPin id="pin-attuale" label="PIN attuale" autoFocus value={pin} onChange={setPin} />
            )}
            {azione !== 'togli' && (
              <>
                <div className={azione === 'modifica' ? 'sm:col-start-1' : undefined}>
                  <CampoPin
                    id="pin-nuovo"
                    label={azione === 'attiva' ? 'PIN (da 6 a 12 cifre)' : 'Nuovo PIN (vuoto: resta lo stesso)'}
                    autoFocus={azione === 'attiva'}
                    value={nuovo}
                    onChange={setNuovo}
                  />
                </div>
                <CampoPin id="pin-ripetuto" label="Ripeti il PIN" value={ripetuto} onChange={setRipetuto} />
                <div className="flex flex-col gap-1">
                  <label htmlFor="blocco-minuti" className="label">
                    Blocca dopo
                  </label>
                  <select
                    id="blocco-minuti"
                    className="input-field"
                    value={scelti}
                    onChange={(e) => setScelti(Number(e.target.value))}
                  >
                    {MINUTI.map((m) => (
                      <option key={m} value={m}>
                        {m} {m === 1 ? 'minuto' : 'minuti'}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>
          {azione === 'attiva' && (
            <p className="text-sm text-amber-700 dark:text-amber-400">
              Se dimentichi il PIN, l'app si apre solo con il codice di recupero. Controlla di averlo conservato fuori
              da questo PC prima di continuare.
            </p>
          )}
          {errore && <p className="text-sm text-red-500">{errore}</p>}
          <div className="flex gap-2">
            <Button
              type="submit"
              size="sm"
              variant={azione === 'togli' ? 'danger' : 'primary'}
              loading={inCorso}
              disabled={azione === 'attiva' ? !nuovo : !pin}
            >
              {TITOLI[azione]}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => apri(null)}>
              Annulla
            </Button>
          </div>
        </form>
      )}
    </Card>
  )
}
