import { useEffect, useMemo, useState } from 'react'
import { Calculator, Settings2 } from 'lucide-react'
import { clsx } from 'clsx'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { annoDi, calcolaAnno, datiAnno, incassiDaFatture } from '../../lib/calcoloTasse'
import type { Situazione } from '../../lib/calcoloTasse'
import { oggiIso } from '../../lib/esportaFatture'
import { fatturaService } from '../../lib/fatturaService'
import { useFatturaStore } from '../../stores/fatturaStore'
import { useTasseStore } from '../../stores/tasseStore'
import type { Versamento } from '../../types/tasse'
import { IncassiTab } from './IncassiTab'
import { AliquoteModal, FondoModal, IncassiEsterniModal, SpeseModal, VersamentoModal } from './Modali'
import { Panoramica, quotaSuggerita } from './Panoramica'
import { OCCUPAZIONI } from './ProfiloFiscaleCard'
import { ProfiloFiscaleModal } from './ProfiloFiscaleModal'
import { Calcolo, Profilo, Versamenti } from './Schede'
import { Avviso, Azione, importo } from './parti'

const SCHEDE = {
  panoramica: 'Panoramica',
  calcolo: 'Calcolo e spese',
  versamenti: 'Versamenti',
  incassi: 'Incassi',
  profilo: 'Profilo fiscale',
} as const
type Scheda = keyof typeof SCHEDE

export type Finestra =
  | { tipo: 'profilo' | 'spese' | 'esterni' | 'fondo' | 'aliquote' }
  | { tipo: 'versamento'; versamento: Versamento | null }

/** `finestre`: chi le tiene aperte, se non la pagina stessa (sul telefono la cronologia). */
export function TassePage({ finestre }: { finestre?: [Finestra | null, (f: Finestra | null) => void] }) {
  const dati = useTasseStore((s) => s.dati)
  const { profilo, anni, versamenti } = dati
  // `result` cambia a ogni modifica delle fatture, anche arrivata dal cloud
  const elenco = useFatturaStore((s) => s.result)
  const loadInvoices = useFatturaStore((s) => s.loadInvoices)
  useEffect(() => loadInvoices(), [loadInvoices])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fatture = useMemo(() => fatturaService.getFiltered(), [elenco])

  const corrente = annoDi(oggiIso())
  const [anno, setAnno] = useState(corrente)
  const [schedaScelta, setScheda] = useState<Scheda>('panoramica')
  // La configurazione si apre da sola finché non esiste un profilo
  const proprie = useState<Finestra | null>(profilo ? null : { tipo: 'profilo' })
  const [finestra, setFinestra] = finestre ?? proprie

  const incassi = useMemo(() => incassiDaFatture(anno, fatture), [anno, fatture])
  const situazione = useMemo(() => calcolaAnno(anno, dati, incassi), [anno, dati, incassi])
  const scelte = datiAnno(anno, anni)
  const ripreso = scelte && !anni.includes(scelte)
  // L'ordinario non ha stime: restano spese, incassi e profilo
  const schede: Scheda[] =
    situazione.stato === 'ordinario' ? ['calcolo', 'incassi', 'profilo'] : (Object.keys(SCHEDE) as Scheda[])
  const scheda = schede.includes(schedaScelta) ? schedaScelta : schede[0]

  const anniDisponibili = useMemo(() => {
    const visti = new Set([
      corrente,
      corrente - 1,
      ...anni.map((a) => Number(a.id)),
      ...fatture.map((f) => annoDi(f.dataPagamento ?? f.issueDate)),
      ...versamenti.map((v) => annoDi(v.data)),
    ])
    return [...visti].filter((a) => a <= corrente).sort((a, b) => b - a)
  }, [corrente, anni, fatture, versamenti])

  const chiudi = () => setFinestra(null)
  const configura = () => setFinestra({ tipo: 'profilo' })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {scelte ? `Regime ${scelte.regime} · ${OCCUPAZIONI[scelte.occupazione]}` : 'Imposta e contributi'}
          </p>
          <h2 className="mt-1 text-2xl font-bold text-gray-900 dark:text-white max-sm:hidden">Tasse</h2>
        </div>
        {profilo && (
          <div className="flex items-center gap-3">
            <select
              aria-label="Anno"
              value={anno}
              onChange={(e) => setAnno(Number(e.target.value))}
              className="input-field w-auto py-2.5"
            >
              {anniDisponibili.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            <Button variant="secondary" onClick={configura}>
              <Settings2 size={16} />
              Configura profilo
            </Button>
          </div>
        )}
      </div>

      {!profilo ? (
        <Card className="text-center" padding="lg">
          <Calculator size={32} className="mx-auto text-teal-600" />
          <h3 className="mt-3 font-semibold text-gray-900 dark:text-white">Configura il tuo profilo fiscale</h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-gray-500 dark:text-gray-400">
            Poche domande, una volta sola. Poi qui trovi la stima di contributi, imposta, netto e scadenze a partire dalle
            fatture pagate.
          </p>
          <Button className="mt-5" onClick={configura}>
            Inizia
          </Button>
        </Card>
      ) : (
        <>
          {!scelte && (
            <Avviso azione={<Azione onClick={configura}>Verifica il {anno}</Azione>}>
              <p>
                Mancano i dati del {anno}. Quelli che non cambiano sono già compilati: bastano le risposte dell'anno.
              </p>
            </Avviso>
          )}
          {ripreso && (
            <Avviso tono="info" azione={<Azione onClick={configura}>Modifica</Azione>}>
              <p>
                Per il {anno} valgono i dati e le aliquote dell'anno prima. Cambiali solo se qualcosa è diverso: le aliquote
                INPS sono in Calcolo e spese.
              </p>
            </Avviso>
          )}
          {incassi.senzaData.length > 0 && scheda !== 'incassi' && (
            <Avviso azione={<Azione onClick={() => setScheda('incassi')}>Completa</Azione>}>
              <p>
                {incassi.senzaData.length === 1
                  ? 'Una fattura pagata non ha la data di pagamento'
                  : `${incassi.senzaData.length} fatture pagate non hanno la data di pagamento`}
                : il totale incassato è incompleto.
              </p>
            </Avviso>
          )}
          {situazione.motivi.length > 0 && (
            <Avviso azione={<Azione onClick={configura}>Rivedi i dati</Azione>}>
              <p className="font-semibold">Stima sospesa</p>
              {situazione.motivi.map((m) => (
                <p key={m}>{m}</p>
              ))}
            </Avviso>
          )}
          {situazione.avvisi.map((a) => (
            <Avviso key={a}>
              <p>{a}</p>
            </Avviso>
          ))}
          {situazione.stato === 'ordinario' && (
            <Avviso tono="info">
              <p>
                Nel regime ordinario vedi solo incassi e spese. IRPEF, addizionali, IVA e detrazioni restano al
                commercialista.
              </p>
            </Avviso>
          )}

          <Riepilogo situazione={situazione} incompleto={incassi.senzaData.length > 0} />

          <div role="tablist" aria-label="Sezioni" className="flex flex-wrap gap-x-1 border-b border-gray-200 dark:border-gray-800 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden">
            {schede.map((s) => (
              <button
                key={s}
                role="tab"
                aria-selected={scheda === s}
                onClick={() => setScheda(s)}
                className={clsx(
                  'whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
                  scheda === s
                    ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                    : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white',
                )}
              >
                {SCHEDE[s]}
              </button>
            ))}
          </div>

          <div role="tabpanel">
            {scheda === 'incassi' ? (
              <IncassiTab
                annoSolare={anno}
                incassi={incassi}
                anno={scelte}
                fatture={fatture}
                onEsterni={() => setFinestra({ tipo: 'esterni' })}
              />
            ) : scheda === 'versamenti' ? (
              <Versamenti
                situazione={situazione}
                versamenti={versamenti}
                onNuovo={() => setFinestra({ tipo: 'versamento', versamento: null })}
                onModifica={(versamento) => setFinestra({ tipo: 'versamento', versamento })}
              />
            ) : !scelte ? (
              <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                Verifica prima i dati del {anno}.
              </p>
            ) : scheda === 'panoramica' ? (
              <Panoramica
                key={anno}
                situazione={situazione}
                anno={scelte}
                versamenti={versamenti}
                onFondo={() => setFinestra({ tipo: 'fondo' })}
              />
            ) : scheda === 'calcolo' ? (
              <Calcolo situazione={situazione} anno={scelte} onSpese={() => setFinestra({ tipo: 'spese' })} onAliquote={() => setFinestra({ tipo: 'aliquote' })} />
            ) : (
              <Profilo situazione={situazione} profilo={profilo} anno={scelte} onModifica={configura} />
            )}
          </div>

          <p className="text-xs text-gray-500 dark:text-gray-400">
            Stima di pianificazione: non sostituisce la dichiarazione né il commercialista, e non conferma che il regime
            spetti.
          </p>
        </>
      )}

      {finestra?.tipo === 'profilo' && <ProfiloFiscaleModal anno={anno} onClose={chiudi} />}
      {finestra?.tipo === 'versamento' && (
        <VersamentoModal anno={anno} versamento={finestra.versamento} onClose={chiudi} />
      )}
      {scelte && finestra?.tipo === 'spese' && <SpeseModal anno={scelte} onClose={chiudi} />}
      {scelte && finestra?.tipo === 'esterni' && <IncassiEsterniModal anno={scelte} onClose={chiudi} />}
      {scelte && finestra?.tipo === 'aliquote' && <AliquoteModal anno={scelte} onClose={chiudi} />}
      {scelte && finestra?.tipo === 'fondo' && (
        <FondoModal anno={scelte} quotaSuggerita={quotaSuggerita(situazione.stima)} onClose={chiudi} />
      )}
    </div>
  )
}

function Riepilogo({ situazione, incompleto }: { situazione: Situazione; incompleto: boolean }) {
  const { stima, stato } = situazione
  const assente = stato === 'ordinario' ? 'Non calcolato' : 'In attesa dei dati'
  const carte = [
    {
      nome: 'Incassato',
      valore: importo(situazione.incassato),
      nota: incompleto ? 'Mancano alcune date' : `Pagamenti ricevuti nel ${situazione.anno}`,
    },
    {
      nome: 'Contributi INPS',
      valore: stima && importo(stima.inpsMaturata),
      nota: stima ? 'Maturati, Gestione Separata' : stato === 'sospesa' ? 'Stima sospesa' : assente,
    },
    {
      nome: 'Imposta sostitutiva',
      valore: stima && importo(stima.imposta),
      nota: stima ? `Aliquota ${stima.aliquota}%` : stato === 'sospesa' ? 'Stima sospesa' : assente,
    },
    stato === 'ordinario'
      ? { nome: 'Spese', valore: importo(situazione.totaleSpese), nota: 'Bolli compresi' }
      : {
          nome: 'Netto stimato',
          valore: stima && importo(stima.netto),
          nota: stima ? 'Dopo imposta, contributi e spese' : stato === 'sospesa' ? 'Stima sospesa' : assente,
          evidenza: true,
        },
  ]
  return (
    <div className="grid grid-cols-2 gap-4 max-sm:gap-3 xl:grid-cols-4">
      {carte.map((c) => {
        const piena = 'evidenza' in c && !!c.valore
        return (
          <Card key={c.nome} padding="sm" className={clsx(piena && '!border-teal-700 !bg-teal-700')}>
            <p className={clsx('text-sm', piena ? 'text-teal-50' : 'text-gray-500 dark:text-gray-400')}>{c.nome}</p>
            <p className={clsx('mt-1 text-2xl font-bold tabular-nums max-sm:text-lg', piena ? 'text-white' : 'text-gray-900 dark:text-white')}>
              {c.valore ?? '–'}
            </p>
            <p className={clsx('mt-1 text-xs', piena ? 'text-teal-50' : 'text-gray-500 dark:text-gray-400')}>{c.nota}</p>
          </Card>
        )
      })}
    </div>
  )
}
