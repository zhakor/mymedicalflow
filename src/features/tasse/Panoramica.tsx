import { useState } from 'react'
import { Badge } from '../../components/ui/Badge'
import { calcolaScadenze, quota, terminiSaldo } from '../../lib/calcoloTasse'
import type { Situazione, Stima } from '../../lib/calcoloTasse'
import type { AnnoFiscale, Versamento } from '../../types/tasse'
import { Azione, importo, Nota, Riga, Righe, Sezione } from './parti'
import { motion, useReducedMotionConfig } from 'motion/react'
import { ENTRATA_AMPIA } from '../../components/ui/Movimento'

/** Validati per daltonismo e contrasto su fondo chiaro e scuro. */
const COLORI = { netto: '#0d9488', inps: '#3b82f6', imposta: '#d97706', spese: '#8b5cf6' }

/** L'estremo prudente degli intervalli indicativi 25–28% e 33–36%. */
export const quotaSuggerita = (s: Stima | null) => (s?.aliquota === 5 ? 28 : 36)

export function Panoramica({
  situazione,
  anno,
  versamenti,
  onFondo,
}: {
  situazione: Situazione
  anno: AnnoFiscale
  versamenti: Versamento[]
  onFondo: () => void
}) {
  const { stima } = situazione
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {stima && <Ripartizione situazione={situazione} stima={stima} />}
        {anno.regime === 'forfettario' && <Fondo situazione={situazione} anno={anno} onFondo={onFondo} />}
      </div>
      {stima && <Scadenze stima={stima} anno={situazione.anno} versamenti={versamenti} />}
    </div>
  )
}

function Ripartizione({ situazione, stima }: { situazione: Situazione; stima: Stima }) {
  const { incassato, totaleSpese } = situazione
  const voci = [
    { nome: 'Netto stimato', valore: stima.netto, colore: COLORI.netto },
    { nome: 'Contributi INPS', valore: stima.inpsMaturata, colore: COLORI.inps },
    { nome: 'Imposta sostitutiva', valore: stima.imposta, colore: COLORI.imposta },
    { nome: 'Spese professionali', valore: totaleSpese, colore: COLORI.spese },
  ]
  const parte = (v: number) => `${((v / incassato) * 100).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`

  return (
    <Sezione titolo={`Dove vanno i tuoi incassi ${situazione.anno}`}>
      <div className="flex flex-col items-center gap-6 sm:flex-row">
        {/* Con un netto negativo o senza incassi una ciambella non avrebbe senso */}
        {incassato > 0 && stima.netto >= 0 && <Ciambella voci={voci} centro={parte(stima.netto)} parte={parte} />}
        <div className="w-full min-w-0 flex-1">
          <Righe>
            {voci.map((v) => (
              <Riga key={v.nome} voce={v.nome} colore={v.colore}>
                {importo(v.valore)}
              </Riga>
            ))}
          </Righe>
        </div>
      </div>
    </Sezione>
  )
}

function Ciambella({
  voci,
  centro,
  parte,
}: {
  voci: { nome: string; valore: number; colore: string }[]
  centro: string
  parte: (v: number) => string
}) {
  const raggio = 42
  const giro = 2 * Math.PI * raggio
  const totale = voci.reduce((t, v) => t + v.valore, 0)
  const visibili = voci.filter((v) => v.valore > 0)
  const spazio = visibili.length > 1 ? 1.5 : 0
  let inizio = 0
  const ridotto = useReducedMotionConfig()
  return (
    <svg
      viewBox="0 0 104 104"
      className="h-40 w-40 flex-shrink-0"
      role="img"
      aria-label={voci.map((v) => `${v.nome} ${parte(v.valore)}`).join(', ')}
    >
      <g transform="rotate(-90 52 52)">
        {visibili.map((v) => {
          const arco = (v.valore / totale) * giro
          const lungo = Math.max(arco - spazio, 0.5)
          const cerchio = (
            <motion.circle
              key={v.nome}
              cx="52"
              cy="52"
              r={raggio}
              fill="none"
              stroke={v.colore}
              strokeWidth="13"
              strokeDashoffset={-inizio}
              initial={ridotto ? false : { strokeDasharray: `0 ${giro}` }}
              animate={{ strokeDasharray: `${lungo} ${giro - lungo}` }}
              transition={ENTRATA_AMPIA}
            >
              <title>{`${v.nome}: ${importo(v.valore)} (${parte(v.valore)})`}</title>
            </motion.circle>
          )
          inizio += arco
          return cerchio
        })}
      </g>
      <text x="52" y="53" textAnchor="middle" className="fill-gray-900 text-[15px] font-bold dark:fill-white">
        {centro}
      </text>
      <text x="52" y="64" textAnchor="middle" className="fill-gray-500 text-[7.5px] dark:fill-gray-400">
        netto stimato
      </text>
    </svg>
  )
}

function Fondo({ situazione, anno, onFondo }: { situazione: Situazione; anno: AnnoFiscale; onFondo: () => void }) {
  const percento = anno.quotaFondo ?? quotaSuggerita(situazione.stima)
  const obiettivo = quota(Math.max(0, situazione.incassato), percento, 100)
  const manca = Math.max(0, obiettivo - anno.accantonato)
  const riempito = obiettivo > 0 ? Math.min(100, (anno.accantonato / obiettivo) * 100) : 0
  return (
    <Sezione titolo="Accantonamento" azione={<Azione onClick={onFondo}>Modifica</Azione>}>
      <div className="flex items-center gap-3">
        <p className="text-2xl font-bold tabular-nums text-gray-900 dark:text-white">{importo(obiettivo)}</p>
        <Badge>{percento}% degli incassi</Badge>
      </div>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        Obiettivo {situazione.anno}
        {anno.quotaFondo === undefined && ', con la quota suggerita'}
      </p>
      <div
        role="progressbar"
        aria-label="Fondo accantonato"
        aria-valuenow={Math.round(riempito)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="my-4 h-2 overflow-hidden rounded-full bg-teal-100 dark:bg-teal-900/40"
      >
        <motion.div
          className="h-full rounded-full bg-teal-600"
          initial={{ width: 0 }}
          animate={{ width: `${riempito}%` }}
          transition={ENTRATA_AMPIA}
        />
      </div>
      <Righe>
        <Riga voce="Già accantonato">{importo(anno.accantonato)}</Riga>
        <Riga voce="Da accantonare">{importo(manca)}</Riga>
      </Righe>
    </Sezione>
  )
}

function Scadenze({ stima, anno, versamenti }: { stima: Stima; anno: number; versamenti: Versamento[] }) {
  const pagamento = anno + 1
  const termini = terminiSaldo(pagamento)
  const [scelto, setScelto] = useState(termini[0].id)
  const termine = termini.find((t) => t.id === scelto) ?? termini[0]
  const [prima, seconda] = calcolaScadenze(stima, anno, versamenti, termine)
  const senzaAcconti = stima.accontiInps === null
  const righe = [
    {
      // «20 luglio (proroga)» diventa «20 luglio 2026 (proroga)»
      quando: termine.etichetta.split(',')[0].replace(/^\d+ [a-z]+/, `$& ${pagamento}`),
      cosa: senzaAcconti ? `Saldo ${anno}` : `Saldo ${anno} e primo acconto ${pagamento}`,
      s: prima,
    },
    ...(senzaAcconti ? [] : [{ quando: `30 novembre ${pagamento}`, cosa: `Secondo acconto ${pagamento}`, s: seconda }]),
  ]
  const versato = prima.versato + seconda.versato

  return (
    <Sezione
      titolo={`Scadenze ${pagamento}`}
      azione={
        <label className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
          Pago il saldo entro
          <select
            value={termine.id}
            onChange={(e) => setScelto(e.target.value)}
            className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2 py-1.5 text-sm text-gray-900 dark:text-white max-sm:min-h-[44px] max-sm:text-base"
          >
            {termini.map((t) => (
              <option key={t.id} value={t.id}>
                {t.etichetta}
              </option>
            ))}
          </select>
        </label>
      }
    >
      {/* Sul telefono la tabella nasconderebbe il totale oltre il bordo */}
      <ul className="divide-y divide-gray-100 dark:divide-gray-800 sm:hidden">
        {righe.map((r) => (
          <li key={r.quando} className="py-3 first:pt-0">
            <p className="flex items-center justify-between gap-3 font-semibold tabular-nums text-gray-900 dark:text-white">
              {r.quando}
              <span>{importo(r.s.totale)}</span>
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">{r.cosa}</p>
            <Righe>
              <Riga voce="Imposta">{importo(r.s.imposta)}</Riga>
              <Riga voce="INPS">{importo(r.s.inps)}</Riga>
              {r.s.maggiorazione > 0 && <Riga voce="Maggiorazione">{importo(r.s.maggiorazione)}</Riga>}
            </Righe>
          </li>
        ))}
        <li className="flex items-center justify-between gap-3 pt-3 text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
          {versato > 0 ? 'Ancora da versare' : 'Totale previsto'}
          <span>{importo(prima.totale + seconda.totale)}</span>
        </li>
      </ul>
      <div className="overflow-x-auto max-sm:hidden">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
              <th className="pb-2 text-left font-semibold">Scadenza</th>
              <th className="pb-2 text-right font-semibold">Imposta</th>
              <th className="pb-2 text-right font-semibold">INPS</th>
              <th className="pb-2 text-right font-semibold">Maggiorazione</th>
              <th className="pb-2 text-right font-semibold">Totale</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800 tabular-nums text-gray-700 dark:text-gray-300">
            {righe.map((r) => (
              <tr key={r.quando}>
                <td className="py-3">
                  <span className="block font-semibold text-gray-900 dark:text-white">{r.quando}</span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">{r.cosa}</span>
                </td>
                <td className="py-3 text-right">{importo(r.s.imposta)}</td>
                <td className="py-3 text-right">{importo(r.s.inps)}</td>
                <td className="py-3 text-right">{importo(r.s.maggiorazione)}</td>
                <td className="py-3 text-right font-semibold text-gray-900 dark:text-white">{importo(r.s.totale)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-gray-200 dark:border-gray-700 font-semibold text-gray-900 dark:text-white">
              <td className="pt-3" colSpan={4}>
                {versato > 0 ? 'Ancora da versare' : 'Totale previsto'}
              </td>
              <td className="pt-3 text-right tabular-nums">{importo(prima.totale + seconda.totale)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="mt-4">
        <Nota>
          {versato > 0 && `Già tolti ${importo(versato)} versati per queste scadenze. `}
          {pagamento === 2026
            ? 'La proroga al 20 luglio e al 20 agosto vale solo per chi rientra nel DL 89/2026.'
            : `Le date ${pagamento} sono una proiezione: controlla ogni anno termini e proroghe.`}{' '}
          Se un termine cade in un giorno festivo slitta al primo lavorativo.
        </Nota>
      </div>
    </Sezione>
  )
}
