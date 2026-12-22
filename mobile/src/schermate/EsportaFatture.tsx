import { useEffect, useMemo, useState } from 'react'
import { EyeOff } from 'lucide-react'
import { iconaBlue } from '@desktop/assets/logos'
import { Input } from '@desktop/components/ui/Input'
import { calcolaTotali, conta, creaReport, euro, nomeFilePdf, oggiIso } from '@desktop/lib/esportaFatture'
import type { DatiReport } from '@desktop/lib/esportaFatture'
import { fatturaService } from '@desktop/lib/fatturaService'
import { profiloService } from '@desktop/lib/profiloService'
import type { InvoiceFilters } from '@desktop/types/fattura'
import { useDati } from '../dati/hooks'
import { AzioniFile } from '../componenti/AzioniFile'
import { Interruttore, Segmenti } from '../componenti/Campi'
import { Pagina, Sezione } from '../componenti/Pagina'

const messaggio = (e: unknown) => (e instanceof Error ? e.message : String(e))

async function creaFile(report: DatiReport, nome: string): Promise<File> {
  // Caricata solo qui: è una libreria pesante che serve di rado
  const [{ creaPdfFatture }, logo] = await Promise.all([
    import('@desktop/lib/pdfFatture'),
    fetch(iconaBlue).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())),
  ]).catch(() => {
    throw new Error('controlla la connessione e riapri questa schermata.')
  })
  return new File([(await creaPdfFatture(report, logo)) as BlobPart], nome, { type: 'application/pdf' })
}

/** Export del registro in PDF, da salvare o inviare (per esempio al commercialista). */
export function EsportaFatture({ filtri }: { filtri: InvoiceFilters }) {
  const versione = useDati()
  const filtriAttivi = Object.values(filtri).some(Boolean)
  const [quali, setQuali] = useState<'filtrate' | 'tutte'>(filtriAttivi ? 'filtrate' : 'tutte')
  const [dal, setDal] = useState('')
  const [al, setAl] = useState('')
  // Di base senza dati dei pazienti: per averli nel PDF bisogna sceglierlo
  const [censurato, setCensurato] = useState(true)

  const { report, nome, errore } = useMemo(() => {
    const applicati: InvoiceFilters = { ...(quali === 'filtrate' ? filtri : {}), issuedFrom: dal, issuedTo: al }
    try {
      return {
        nome: nomeFilePdf(applicati, censurato),
        report: creaReport({
          fatture: fatturaService.getFiltered(applicati),
          filtri: applicati,
          profilo: profiloService.get(),
          censurato,
          oggi: oggiIso(),
        }),
        errore: null,
      }
    } catch (e) {
      return { nome: '', report: null, errore: messaggio(e) }
    }
    // `versione` cambia quando arrivano dati dal cloud
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quali, filtri, dal, al, censurato, versione])

  // Il file si prepara prima del tocco: la condivisione è permessa solo subito
  // dopo il gesto, e il tempo di creare il PDF lo farebbe scadere. Appena
  // cambia una scelta quello vecchio non è più condivisibile.
  const [pronto, setPronto] = useState<{ report: DatiReport; file: File } | null>(null)
  const [erroreFile, setErroreFile] = useState<string | null>(null)
  useEffect(() => {
    setErroreFile(null)
    if (!report || report.fatture.length === 0) return
    let superato = false
    creaFile(report, nome).then(
      (file) => !superato && setPronto({ report, file }),
      (e) => !superato && setErroreFile(`PDF non creato: ${messaggio(e)}`),
    )
    return () => {
      superato = true
    }
  }, [report, nome])

  const file = pronto && pronto.report === report ? pronto.file : null
  const vuoto = report?.fatture.length === 0
  const problema = errore ?? erroreFile
  const inPreparazione = !file && !vuoto && !problema
  const totali = report && calcolaTotali(report.fatture)

  return (
    <Pagina
      titolo="Esporta fatture"
      piede={<AzioniFile file={file} inPreparazione={inPreparazione} />}
    >
      <div className="px-4 pb-6 space-y-4">
        <Sezione titolo="Quali fatture">
          <div className="space-y-4">
            {filtriAttivi && (
              <Segmenti
                valore={quali}
                onCambia={setQuali}
                opzioni={[
                  { valore: 'filtrate', etichetta: 'Risultati filtrati' },
                  { valore: 'tutte', etichetta: 'Tutte' },
                ]}
              />
            )}
            <div className="grid grid-cols-2 gap-3">
              <Input label="Emesse dal" type="date" value={dal} onChange={(e) => setDal(e.target.value)} />
              <Input label="Emesse al" type="date" value={al} onChange={(e) => setAl(e.target.value)} />
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {dal && al && dal > al
                ? 'La data iniziale è successiva a quella finale.'
                : 'Senza date si esportano le fatture di ogni periodo.'}
            </p>
          </div>
        </Sezione>

        <div>
          <Interruttore attivo={censurato} onCambia={setCensurato} icona={<EyeOff size={20} />}>
            Censura i dati personali
          </Interruttore>
          <p className="mt-2 px-1 text-xs text-gray-500 dark:text-gray-400">
            {censurato
              ? 'Adatto al commercialista: senza nomi, aziende e codici fiscali. Restano numero, data, bollo, tipo, stato e importi.'
              : 'Il PDF contiene i dati dei pazienti. Per inviarlo ad altri attiva la censura.'}
          </p>
        </div>

        {problema ? (
          <p role="alert" className="card p-4 text-sm text-red-600 dark:text-red-400">
            {problema}
          </p>
        ) : (
          totali && (
            <Sezione titolo={conta(totali.fatturato.fatture)}>
              {vuoto ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">Nessuna fattura da esportare con queste scelte.</p>
              ) : (
                <dl className="space-y-2 text-sm">
                  {(
                    [
                      ['Guadagnato, senza bolli', totali.guadagnato],
                      ['Bolli', totali.bolli],
                      ['Da incassare', totali.daIncassare],
                    ] as const
                  ).map(([voce, v]) => (
                    <div key={voce} className="flex justify-between gap-3">
                      <dt className="text-gray-500 dark:text-gray-400">{voce}</dt>
                      <dd className="font-semibold tabular-nums text-gray-900 dark:text-white">{euro(v.centesimi)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </Sezione>
          )
        )}
      </div>
    </Pagina>
  )
}
