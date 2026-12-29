import type { ReactNode } from 'react'

/** Una voce delle Impostazioni: cos'è, com'è impostata adesso e i comandi per cambiarla. */
export function RigaImpostazione({
  icona,
  titolo,
  valore,
  children,
}: {
  icona: ReactNode
  titolo: string
  valore: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4 first:pt-0 last:pb-0">
      <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-900/30 dark:text-teal-400">
        {icona}
      </span>
      <div className="min-w-[12rem] flex-1">
        <h4 className="text-sm font-medium text-gray-900 dark:text-white">{titolo}</h4>
        <div className="mt-0.5 break-words text-sm text-gray-500 dark:text-gray-400">{valore}</div>
      </div>
      <div className="flex flex-shrink-0 items-center gap-2">{children}</div>
    </div>
  )
}
