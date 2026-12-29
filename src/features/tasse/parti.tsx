import type { ReactNode } from 'react'
import { AlertTriangle, Info, Pencil } from 'lucide-react'
import { clsx } from 'clsx'
import { Card } from '../../components/ui/Card'
import { euro } from '../../lib/esportaFatture'

export const MESI = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic']

/** Importo con il meno davanti al simbolo. */
export const importo = (centesimi: number) => (centesimi < 0 ? `− ${euro(-centesimi)}` : euro(centesimi))

/** Come `importo`, pronto per un campo di testo: vuoto se zero. */
export const perCampo = (centesimi: number) => (centesimi === 0 ? '' : (centesimi / 100).toFixed(2).replace('.', ','))

/** Da decimillesimi: 2607 diventa «26,07%». */
export const percento = (decimillesimi: number) => `${(decimillesimi / 100).toLocaleString('it-IT', { maximumFractionDigits: 2 })}%`

export const NON_VALIDO = 'Scrivi un importo, per esempio 1.234,56.'

export function Azione({ onClick, icona, children }: { onClick: () => void; icona?: ReactNode; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex flex-shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-900/20 transition-colors max-sm:min-h-[44px]"
    >
      {icona ?? <Pencil size={14} />}
      {children}
    </button>
  )
}

export function Sezione({
  titolo,
  azione,
  children,
  className,
}: {
  titolo: ReactNode
  azione?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <Card className={clsx('max-sm:!p-4', className)}>
      <div className="mb-3 flex items-center justify-between gap-3 max-sm:flex-wrap">
        <h3 className="font-semibold text-gray-900 dark:text-white">{titolo}</h3>
        {azione}
      </div>
      {children}
    </Card>
  )
}

export function Righe({ children }: { children: ReactNode }) {
  return <dl className="divide-y divide-gray-100 dark:divide-gray-800">{children}</dl>
}

export function Riga({ voce, colore, children }: { voce: ReactNode; colore?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2 text-sm">
      <dt className="flex min-w-0 items-center gap-2 text-gray-600 dark:text-gray-400">
        {colore && <span className="h-2 w-2 flex-shrink-0 rounded-full" style={{ background: colore }} />}
        {voce}
      </dt>
      <dd className="flex-shrink-0 max-sm:max-w-[60%] text-right font-semibold tabular-nums text-gray-900 dark:text-white">{children}</dd>
    </div>
  )
}

export function Nota({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl bg-gray-50 dark:bg-gray-800/50 px-3.5 py-2.5 text-xs text-gray-500 dark:text-gray-400">
      {children}
    </p>
  )
}

export function Avviso({
  tono = 'attenzione',
  azione,
  children,
}: {
  tono?: 'attenzione' | 'info'
  azione?: ReactNode
  children: ReactNode
}) {
  const Icona = tono === 'info' ? Info : AlertTriangle
  return (
    <div
      role="status"
      className={clsx(
        'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm',
        tono === 'info'
          ? 'bg-teal-50 dark:bg-teal-900/20 border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300'
          : 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300',
      )}
    >
      <Icona size={16} className="mt-0.5 flex-shrink-0" />
      <div className="min-w-0 flex-1 space-y-1">{children}</div>
      {azione}
    </div>
  )
}
