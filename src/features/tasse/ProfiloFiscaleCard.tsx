import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { annoDi } from '../../lib/calcoloTasse'
import { dataItaliana, oggiIso } from '../../lib/esportaFatture'
import { useTasseStore } from '../../stores/tasseStore'
import type { AnnoFiscale, ProfiloFiscale } from '../../types/tasse'
import { ProfiloFiscaleModal } from './ProfiloFiscaleModal'
import { Azione, MESI, Riga, Righe, Sezione } from './parti'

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
export function ProfiloFiscaleCard() {
  const { profilo, anni } = useTasseStore((s) => s.dati)
  const [aperto, setAperto] = useState(false)
  const anno = annoDi(oggiIso())
  const corrente = anni.find((a) => a.id === String(anno))

  return (
    <Sezione
      titolo="Profilo fiscale"
      azione={profilo && <Azione onClick={() => setAperto(true)}>{corrente ? 'Modifica' : `Verifica il ${anno}`}</Azione>}
    >
      {profilo ? (
        <RigheProfilo profilo={profilo} anno={corrente} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Serve alla sezione Tasse per stimare imposta e contributi.
          </p>
          <Button variant="secondary" size="sm" onClick={() => setAperto(true)}>
            Configura profilo
          </Button>
        </div>
      )}
      {aperto && <ProfiloFiscaleModal anno={anno} onClose={() => setAperto(false)} />}
    </Sezione>
  )
}
