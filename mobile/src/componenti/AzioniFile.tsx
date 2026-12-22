import { Download, Share2 } from 'lucide-react'
import { Button } from '@desktop/components/ui/Button'
import { avvisa } from '../navigazione'

/**
 * «Salva» e «Condividi» per un file già pronto: la condivisione è permessa solo
 * subito dopo il tocco, e il tempo di crearlo lo farebbe scadere.
 */
export function AzioniFile({ file, inPreparazione }: { file: File | null; inPreparazione: boolean }) {
  const condivisibile = !!file && !!navigator.canShare?.({ files: [file] })

  async function condividi() {
    if (!file) return
    try {
      await navigator.share({ files: [file] })
    } catch (e) {
      // Chiudere il pannello di condivisione non è un errore
      if (e instanceof DOMException && e.name === 'AbortError') return
      avvisa('Condivisione non riuscita: usa «Salva».', 'errore')
    }
  }

  function salva() {
    if (!file) return
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = file.name
    a.click()
    // Safari legge il file dopo il tocco: l'indirizzo resta valido per un po'
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  return (
    <>
      <Button variant="secondary" className="flex-1 tocco px-3" onClick={salva} disabled={!file}>
        <Download size={18} />
        Salva
      </Button>
      {(condivisibile || !file) && (
        <Button className="flex-1 tocco px-3" onClick={condividi} disabled={!file} loading={inPreparazione}>
          {!inPreparazione && <Share2 size={18} />}
          Condividi
        </Button>
      )}
    </>
  )
}
