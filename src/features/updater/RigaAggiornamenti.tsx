import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { versioneApp } from '../../lib/updaterService'
import { RigaImpostazione } from '../impostazioni/RigaImpostazione'
import { useAggiornamentoStore } from '../../stores/aggiornamentoStore'
import { RefreshCw } from 'lucide-react'

/**
 * Controllo manuale degli aggiornamenti.
 * La versione è letta dal runtime Tauri, mai scritta a mano nel componente.
 */
export function RigaAggiornamenti() {
  const [versione, setVersione] = useState<string | null>(null)
  const stato = useAggiornamentoStore((s) => s.stato)
  const controlla = useAggiornamentoStore((s) => s.controlla)

  useEffect(() => {
    let annullato = false
    versioneApp()
      .then((v) => {
        if (!annullato) setVersione(v)
      })
      .catch(() => {
        if (!annullato) setVersione(null)
      })
    return () => {
      annullato = true
    }
  }, [])

  const inControllo = stato === 'controllo'

  return (
    <RigaImpostazione
      icona={<RefreshCw size={18} />}
      titolo="Aggiornamenti"
      valore={`Versione installata: ${versione ?? '—'}. L'app controlla da sola a ogni avvio.`}
    >
      <Button variant="secondary" size="sm" onClick={() => controlla({ manuale: true })} loading={inControllo}>
        {inControllo ? 'Controllo…' : 'Controlla ora'}
      </Button>
    </RigaImpostazione>
  )
}
