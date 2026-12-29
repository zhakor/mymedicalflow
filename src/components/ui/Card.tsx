import { clsx } from 'clsx'
import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { elemento } from './Movimento'

interface CardProps {
  children: ReactNode
  className?: string
  padding?: 'sm' | 'md' | 'lg'
}

const paddingMap = {
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
}

/** Dentro una pagina che entra sale con le altre; altrove sta ferma. */
export function Card({ children, className, padding = 'md' }: CardProps) {
  return (
    <motion.div
      variants={elemento}
      className={clsx(
        'bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800',
        paddingMap[padding],
        className,
      )}
    >
      {children}
    </motion.div>
  )
}
