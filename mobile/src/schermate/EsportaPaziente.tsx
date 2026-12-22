import { useEffect, useState } from 'react'
import { avvisiEsportazione, FORMATI } from '@desktop/lib/esportaPaziente'
import type { FormatoExport } from '@desktop/lib/esportaPaziente'
import { pazienteService } from '@desktop/lib/pazienteService'
import { useDati } from '../dati/hooks'
import { AzioniFile } from '../componenti/AzioniFile'
import { Segmenti } from '../componenti/Campi'
import { Pagina, Sezione } from '../componenti/Pagina'

/** La copia dei dati di un paziente, da consegnare a chi la chiede. */
export function EsportaPaziente({ id }: { id: string }) {
  const versione = useDati()
  const [formato, setFormato] = useState<FormatoExport>('pdf')
  const [file, setFile] = useState<File | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  const p = pazienteService.getById(id)

  useEffect(() => {
    setFile(null)
    setErrore(null)
    const paziente = pazienteService.getById(id)
    if (!paziente) return
    let superato = false
    // Caricata solo qui: il PDF usa una libreria pesante che serve di rado
    import('@desktop/lib/pdfPaziente')
      .then((m) => m.creaFilePaziente(paziente, formato))
      .then(({ nome, tipo, contenuto }) => {
        if (!superato) setFile(new File([contenuto as BlobPart], nome, { type: tipo }))
      })
      .catch(() => {
        if (!superato) setErrore('File non creato: controlla la connessione e riapri questa schermata.')
      })
    return () => {
      superato = true
    }
    // `versione` cambia quando arrivano dati dal cloud
  }, [id, formato, versione])

  if (!p) {
    return (
      <Pagina titolo="Esporta dati">
        <p className="text-center text-sm text-gray-500 py-10 px-6">Questo paziente non è più in archivio.</p>
      </Pagina>
    )
  }

  return (
    <Pagina titolo="Esporta dati" piede={<AzioniFile file={file} inPreparazione={!file && !errore} />}>
      <div className="px-4 pb-6 space-y-4">
        <p className="px-1 text-sm text-gray-600 dark:text-gray-300">
          Copia dei dati di{' '}
          <span className="font-medium text-gray-900 dark:text-white">
            {p.firstName} {p.lastName}
          </span>
          : anagrafica, note, appuntamenti e fatture.
        </p>
        <Sezione titolo="Formato">
          <Segmenti
            valore={formato}
            onCambia={setFormato}
            opzioni={[
              { valore: 'pdf', etichetta: FORMATI.pdf.titolo },
              { valore: 'json', etichetta: FORMATI.json.titolo },
            ]}
          />
          <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">{FORMATI[formato].dettaglio}</p>
        </Sezione>
        <Sezione titolo="Prima di consegnarlo">
          <ul className="list-disc pl-4 space-y-1.5 text-sm text-gray-600 dark:text-gray-300">
            {avvisiEsportazione(p).map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </Sezione>
        {errore && (
          <p role="alert" className="card p-4 text-sm text-red-600 dark:text-red-400">
            {errore}
          </p>
        )}
      </div>
    </Pagina>
  )
}
