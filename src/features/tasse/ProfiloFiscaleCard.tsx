import { useState } from 'react'
import { Calculator } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { annoDi, datiAnno } from '../../lib/calcoloTasse'
import { dataItaliana, oggiIso } from '../../lib/esportaFatture'
import { useTasseStore } from '../../stores/tasseStore'
import type { AnnoFiscale, ProfiloFiscale } from '../../types/tasse'
import { ProfiloFiscaleModal } from './ProfiloFiscaleModal'
import { MESI, Riga, Righe } from './parti'
import { RigaImpostazione } from '../impostazioni/RigaImpostazione'
import { AnimatePresence } from 'motion/react'

export const OCCUPAZIONI: Record<AnnoFiscale['occupazione'], string> = {
  solo_piva: 'Solo partita IVA',
  dipendente: 'Dipendente + P.IVA',
  pensionato: 'Pensione + P.IVA',
  altra_copertura: 'Altra previdenza + P.IVA',
}

/** «Mag–Dic», «Gen, Mar–Giu», «Tutto l'anno». */
export function descriviMesi(mesi: number[]): string {
  if (mesi.length === 0) return 'Nessuno'
  if (mesi.length === 12) return "Tutto l'anno"
  const tratti: [number, number][] = []
  for (const m of mesi) {
    const ultimo = tratti[tratti.length - 1]
    if (ultimo && ultimo[1] === m - 1) ultimo[1] = m
    else tratti.push([m, m])
  }
  return tratti.map(([da, a]) => (da === a ? MESI[da - 1] : `${MESI[da - 1]}–${MESI[a - 1]}`)).join(', ')
}

export function RigheProfilo({ profilo, anno }: { profilo: ProfiloFiscale; anno: AnnoFiscale | undefined }) {
  return (
    <Righe>
      <Riga voce="Partita IVA aperta il">{dataItaliana(profilo.aperturaPiva)}</Riga>
      {anno && (
        <>
          <Riga voce="Regime">{anno.regime === 'forfettario' ? 'Forfettario' : 'Ordinario'}</Riga>
          <Riga voce="Occupazione">{OCCUPAZIONI[anno.occupazione]}</Riga>
          {anno.ral && <Riga voce="RAL">{anno.ral === 'entro' ? 'Fino a 35.000 €' : 'Oltre 35.000 €'}</Riga>}
        </>
      )}
    </Righe>
  )
}

/** Nelle Impostazioni: lo stesso profilo della sezione Tasse. */
export function RigaProfiloFiscale() {
  const { profilo, anni } = useTasseStore((s) => s.dati)
  const [aperto, setAperto] = useState(false)
  const anno = annoDi(oggiIso())
  const corrente = datiAnno(anno, anni)

  const valore = !profilo
    ? 'Da configurare: serve alla sezione Tasse per stimare imposta e contributi.'
    : [
        corrente && (corrente.regime === 'forfettario' ? 'Forfettario' : 'Ordinario'),
        corrente && OCCUPAZIONI[corrente.occupazione],
        `partita IVA dal ${dataItaliana(profilo.aperturaPiva)}`,
      ]
        .filter(Boolean)
        .join(' · ')

  return (
    <RigaImpostazione icona={<Calculator size={18} />} titolo="Profilo fiscale" valore={valore}>
      <Button variant="secondary" size="sm" onClick={() => setAperto(true)}>
        {!profilo ? 'Configura' : corrente ? 'Modifica' : `Verifica il ${anno}`}
      </Button>
      {/* Qui dentro e non accanto alla riga: prenderebbe il separatore fra le voci */}
      <AnimatePresence>
        {aperto && <ProfiloFiscaleModal key="profilo" anno={anno} onClose={() => setAperto(false)} />}
      </AnimatePresence>
    </RigaImpostazione>
  )
}
