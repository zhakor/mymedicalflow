/**
 * Blocco dell'app con un PIN. Il controllo è nel backend (src-tauri/src/blocco.rs):
 * finché l'app è bloccata non consegna né l'archivio né il codice di recupero.
 */

import { isTauri } from './documentService'

export interface StatoBlocco {
  attivo: boolean
  bloccata: boolean
  /** Minuti di inattività dopo i quali l'app si blocca. */
  minuti: number
}

async function invoca<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(cmd, args)
}

/** Nel browser di sviluppo non c'è backend: nessun blocco. */
export async function statoBlocco(): Promise<StatoBlocco> {
  if (!isTauri()) return { attivo: false, bloccata: false, minuti: 5 }
  return invoca<StatoBlocco>('blocco_stato')
}

export const attivaBlocco = (pin: string, minuti: number) => invoca<void>('blocco_attiva', { pin, minuti })

export const modificaBlocco = (pin: string, nuovo: string | null, minuti: number) =>
  invoca<void>('blocco_modifica', { pin, nuovo, minuti })

export const disattivaBlocco = (pin: string) => invoca<void>('blocco_disattiva', { pin })

export const sblocca = (pin: string) => invoca<void>('blocco_sblocca', { pin })

/** PIN dimenticato: il codice di recupero apre l'app e toglie il PIN. */
export const sbloccaConCodice = (codice: string) => invoca<void>('blocco_recupera', { codice })

export const bloccaBackend = () => invoca<void>('blocco_blocca')
