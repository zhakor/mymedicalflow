import { create } from 'zustand'
import { tasseService } from '../lib/tasseService'
import type { DatiFiscali } from '../types/tasse'

interface TasseStore {
  dati: DatiFiscali
  carica: () => void
  salva: (dati: DatiFiscali) => Promise<void>
}

export const useTasseStore = create<TasseStore>((set) => ({
  dati: { profilo: null, anni: [], versamenti: [] },
  carica: () => set({ dati: tasseService.leggi() }),
  salva: async (dati) => {
    await tasseService.salva(dati)
    set({ dati })
  },
}))
