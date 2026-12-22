import { useState } from 'react'
import type { FormEvent } from 'react'
import { Lock } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { sblocca, sbloccaConCodice } from '../../lib/bloccoService'
import { CampoPin } from './CampoPin'

/** All'avvio e dopo l'inattività: si entra con il PIN o col codice di recupero. */
export function SchermataBlocco({ onSbloccata }: { onSbloccata: () => void }) {
  const [conCodice, setConCodice] = useState(false)
  const [valore, setValore] = useState('')
  const [errore, setErrore] = useState<string>()
  const [inCorso, setInCorso] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setInCorso(true)
    setErrore(undefined)
    try {
      await (conCodice ? sbloccaConCodice(valore) : sblocca(valore))
      onSbloccata()
    } catch (err) {
      setErrore(err instanceof Error ? err.message : String(err))
      if (!conCodice) setValore('')
    } finally {
      setInCorso(false)
    }
  }

  return (
    <div className="h-full overflow-y-auto flex items-center justify-center p-4 bg-gray-100 dark:bg-gray-950">
      <Card className="w-full max-w-sm">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 bg-teal-50 dark:bg-teal-900/30 rounded-xl flex items-center justify-center text-teal-600 dark:text-teal-400 flex-shrink-0">
              <Lock size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="font-semibold text-gray-900 dark:text-white">MyMedicalFlow è bloccata</h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                {conCodice
                  ? 'Il codice di recupero apre l\'app e toglie il PIN. Potrai sceglierne uno nuovo nelle Impostazioni.'
                  : 'Inserisci il PIN per continuare.'}
              </p>
            </div>
          </div>

          {conCodice ? (
            <Input
              key="codice"
              id="blocco-codice"
              label="Codice di recupero"
              autoComplete="off"
              autoFocus
              placeholder="XXXX-XXXX-XXXX-…"
              className="font-mono"
              value={valore}
              onChange={(e) => setValore(e.target.value)}
              error={errore}
            />
          ) : (
            <CampoPin key="pin" id="blocco-pin" label="PIN" autoFocus value={valore} onChange={setValore} error={errore} />
          )}

          <Button type="submit" className="w-full" loading={inCorso} disabled={!valore.trim()}>
            Sblocca
          </Button>
          <button
            type="button"
            onClick={() => {
              setConCodice(!conCodice)
              setValore('')
              setErrore(undefined)
            }}
            className="block w-full text-center text-sm text-gray-500 dark:text-gray-400 hover:text-teal-600 dark:hover:text-teal-400"
          >
            {conCodice ? 'Torna al PIN' : 'PIN dimenticato?'}
          </button>
        </form>
      </Card>
    </div>
  )
}
