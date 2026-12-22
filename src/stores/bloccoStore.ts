import { create } from 'zustand'
import { bloccaBackend, statoBlocco, type StatoBlocco } from '../lib/bloccoService'

interface BloccoStore extends StatoBlocco {
  carica: () => Promise<void>
  blocca: () => void
}

export const useBloccoStore = create<BloccoStore>((set) => ({
  attivo: false,
  bloccata: false,
  minuti: 5,

  carica: async () => set(await statoBlocco()),

  // Prima si copre lo schermo, poi si avvisa il backend
  blocca: () => {
    set({ bloccata: true })
    bloccaBackend().catch((err) => console.error('[Blocco]', err))
  },
}))
