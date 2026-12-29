import { useId } from 'react'
import { clsx } from 'clsx'
import { motion } from 'motion/react'
import { ENTRATA } from './Movimento'

/** Barra di schede sopra al contenuto di una pagina. */
export function Schede<T extends string>({
  etichetta,
  schede,
  attiva,
  onScegli,
}: {
  /** Nome della barra per i lettori di schermo. */
  etichetta: string
  schede: { id: T; nome: string }[]
  attiva: T
  onScegli: (id: T) => void
}) {
  // Una barra sola per identificativo: due con lo stesso si ruberebbero la riga
  const gruppo = useId()
  return (
    <div role="tablist" aria-label={etichetta} className="flex flex-wrap gap-x-1 border-b border-gray-200 dark:border-gray-800 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden">
      {schede.map(({ id, nome }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={attiva === id}
          onClick={() => onScegli(id)}
          className={clsx(
            'relative whitespace-nowrap border-b-2 border-transparent px-4 py-2.5 text-sm font-medium transition-colors',
            attiva === id
              ? 'text-teal-700 dark:text-teal-400'
              : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white',
          )}
        >
          {nome}
          {attiva === id && (
            <motion.span layoutId={gruppo} transition={ENTRATA} className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-teal-600" />
          )}
        </button>
      ))}
    </div>
  )
}
