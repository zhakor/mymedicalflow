import { Plus } from 'lucide-react'
import { annoDi, COSTO_BOLLO } from '../../lib/calcoloTasse'
import type { Situazione } from '../../lib/calcoloTasse'
import { dataItaliana } from '../../lib/esportaFatture'
import { VOCI_SPESA } from '../../types/tasse'
import type { AnnoFiscale, ProfiloFiscale, Versamento, VoceSpesa } from '../../types/tasse'
import { descriviMesi, RigheProfilo } from './ProfiloFiscaleCard'
import { Avviso, Azione, importo, Nota, percento, Riga, Righe, Sezione } from './parti'

// ─── Calcolo e spese ──────────────────────────────────────────────────────────

export function Calcolo({
  situazione,
  anno,
  onSpese,
  onAliquote,
}: {
  situazione: Situazione
  anno: AnnoFiscale
  onSpese: () => void
  onAliquote: () => void
}) {
  const { stima, bolli } = situazione
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {stima && (
        <Sezione titolo="Come si arriva all'imposta">
          <Righe>
            <Riga voce="Incassato">{importo(situazione.incassato)}</Riga>
            <Riga voce="Reddito lordo (78%)">{importo(stima.redditoLordo)}</Riga>
            <Riga voce={`Contributi INPS versati nel ${situazione.anno}`}>{importo(0 - stima.inpsVersata)}</Riga>
            <Riga voce="Reddito imponibile">{importo(stima.imponibile)}</Riga>
            <Riga voce={`Imposta sostitutiva (${stima.aliquota}%)`}>{importo(stima.imposta)}</Riga>
          </Righe>
          {stima.contributiEccedenti > 0 && (
            <div className="mt-3">
              <Avviso>
                I contributi versati superano il reddito di {importo(stima.contributiEccedenti)}. L'eccedenza non è
                compensata qui: chiedi al commercialista se puoi dedurla altrove.
              </Avviso>
            </div>
          )}
        </Sezione>
      )}

      <Sezione titolo="Spese professionali" azione={<Azione onClick={onSpese}>Modifica</Azione>}>
        <Righe>
          {(Object.keys(VOCI_SPESA) as VoceSpesa[]).map((v) => (
            <Riga key={v} voce={VOCI_SPESA[v]}>
              {importo(anno.spese[v] ?? 0)}
            </Riga>
          ))}
          <Riga voce={`Bolli (${bolli} × 2 €)`}>{importo(bolli * COSTO_BOLLO)}</Riga>
          <Riga voce={<strong className="text-gray-900 dark:text-white">Totale</strong>}>{importo(situazione.totaleSpese)}</Riga>
        </Righe>
      </Sezione>

      {stima && (
        <>
          <Sezione titolo="Contributi INPS maturati" azione={<Azione onClick={onAliquote}>Aliquote</Azione>}>
            <Righe>
              <Riga voce={`Mesi con altra copertura (${stima.mesiCoperti} su ${stima.mesiAttivi}), ${percento(stima.aliquoteInps.ridotta)}`}>
                {importo(stima.baseRidotta)}
              </Riga>
              <Riga voce={`Reddito degli altri mesi, ${percento(stima.aliquoteInps.piena)}`}>{importo(stima.basePiena)}</Riga>
              <Riga voce="Contributi maturati">{importo(stima.inpsMaturata)}</Riga>
            </Righe>
          </Sezione>

          <Sezione titolo="Risultato dell'attività">
            <Righe>
              <Riga voce="Netto di competenza">{importo(stima.netto)}</Riga>
              <Riga voce="Cassa professionale">{importo(stima.cassa)}</Riga>
            </Righe>
            <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
              Il netto toglie imposta e contributi maturati sul {situazione.anno}, anche se li pagherai dopo. La cassa toglie
              quelli pagati davvero nel {situazione.anno}, anche se di altri anni.
            </p>
          </Sezione>
        </>
      )}
    </div>
  )
}

// ─── Versamenti ───────────────────────────────────────────────────────────────

const ENTI: Record<Versamento['ente'], string> = { imposta: 'Imposta sostitutiva', inps: 'INPS' }

export function Versamenti({
  situazione,
  versamenti,
  onNuovo,
  onModifica,
}: {
  situazione: Situazione
  versamenti: Versamento[]
  onNuovo: () => void
  onModifica: (v: Versamento) => void
}) {
  const { anno, stima } = situazione
  const fatti = versamenti.filter((v) => annoDi(v.data) === anno).sort((a, b) => a.data.localeCompare(b.data))
  const totale = fatti.reduce((t, v) => t + v.centesimi, 0)

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Sezione
        titolo={`Pagati nel ${anno}`}
        azione={
          <Azione icona={<Plus size={14} />} onClick={onNuovo}>
            Aggiungi
          </Azione>
        }
      >
        {fatti.length === 0 ? (
          <p className="py-4 text-sm text-gray-500 dark:text-gray-400">
            Nessun versamento registrato. Aggiungi gli F24 pagati nel {anno}: i contributi INPS versati riducono l'imposta.
          </p>
        ) : (
          <Righe>
            {fatti.map((v) => (
              <Riga
                key={v.id}
                voce={
                  <button type="button" onClick={() => onModifica(v)} className="text-left hover:text-teal-700 dark:hover:text-teal-400">
                    <span className="block font-medium text-gray-900 dark:text-white">
                      {ENTI[v.ente]}, {v.causale} {v.annoRiferimento}
                    </span>
                    <span className="text-xs">{dataItaliana(v.data)} · Modifica</span>
                  </button>
                }
              >
                {importo(v.centesimi)}
              </Riga>
            ))}
            <Riga voce={<strong className="text-gray-900 dark:text-white">Totale</strong>}>{importo(totale)}</Riga>
          </Righe>
        )}
      </Sezione>

      {stima && (
        <Sezione titolo="Saldo e acconti stimati">
          <Righe>
            <Riga voce={`Saldo imposta ${anno}`}>{importo(stima.saldoImposta)}</Riga>
            <Riga voce={`Saldo INPS ${anno}`}>{importo(stima.saldoInps)}</Riga>
            {stima.creditoImposta > 0 && <Riga voce={`Acconti imposta ${anno} in più`}>{importo(stima.creditoImposta)}</Riga>}
            {stima.creditoInps > 0 && <Riga voce={`Acconti INPS ${anno} in più`}>{importo(stima.creditoInps)}</Riga>}
            {stima.accontiImposta && (
              <Riga voce={`Acconti imposta ${anno + 1}`}>{stima.accontiImposta.map(importo).join(' + ')}</Riga>
            )}
            {stima.accontiInps && <Riga voce={`Acconti INPS ${anno + 1}`}>{stima.accontiInps.map(importo).join(' + ')}</Riga>}
          </Righe>
          <div className="mt-3">
            <Nota>
              Il saldo toglie solo gli acconti pagati per il {anno}.
              {(stima.creditoImposta > 0 || stima.creditoInps > 0) &&
                ' Gli importi in più non sono compensati con altre voci: lo fa il commercialista in dichiarazione.'}
            </Nota>
          </div>
        </Sezione>
      )}
    </div>
  )
}

// ─── Profilo fiscale ──────────────────────────────────────────────────────────

export function Profilo({
  situazione,
  profilo,
  anno,
  onModifica,
}: {
  situazione: Situazione
  profilo: ProfiloFiscale
  anno: AnnoFiscale
  onModifica: () => void
}) {
  const f = anno.forfettario
  const prima = situazione.anno - 1
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Sezione titolo="Profilo" azione={<Azione onClick={onModifica}>Modifica</Azione>}>
        <RigheProfilo profilo={profilo} anno={anno} />
      </Sezione>
      {f && (
        <Sezione titolo={`Controlli per il ${situazione.anno}`}>
          <Righe>
            <Riga voce={`Redditi da lavoro ${prima}`}>
              {f.redditiPrecedenti === 'entro'
                ? 'Fino a 35.000 €'
                : `Oltre 35.000 €, ${f.cessazioneVerificata ? 'rapporto cessato' : 'cessazione da verificare'}`}
            </Riga>
            <Riga voce={`Compensi P.IVA ${prima}`}>
              {{ entro: 'Fino a 85.000 €', oltre: 'Oltre 85.000 €', non_applicabile: 'Primo anno' }[f.compensiPrecedenti]}
            </Riga>
            <Riga voce="Datori ed ex datori">
              {
                {
                  nessuna: 'Nessuna prevalenza',
                  eccezione: 'Eccezione verificata',
                  anno_precedente: `Prevalenti nel ${prima}`,
                  anno_corrente: `Prevalenti nel ${situazione.anno}`,
                }[f.prevalenza]
              }
            </Riga>
            <Riga voce="Aliquota agevolata 5%">
              {profilo.prosecuzione
                ? 'Esclusa, mera prosecuzione'
                : profilo.requisitiAgevolata
                  ? `Verificata, fino al ${annoDi(profilo.aperturaPiva) + 4}`
                  : 'Non spetta o non verificata'}
            </Riga>
            <Riga voce="Mesi con altra previdenza">{descriviMesi(f.mesiCoperti)}</Riga>
          </Righe>
          <div className="mt-3">
            <Nota>Sono le tue risposte, non una conferma che il regime spetti.</Nota>
          </div>
        </Sezione>
      )}
    </div>
  )
}
