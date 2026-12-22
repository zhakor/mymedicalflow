import { beforeEach, expect, it, vi } from 'vitest'
import { tasseService } from './tasseService'
import { sostituisciArchivio, storageService } from './storageService'
import type { AnnoFiscale, DatiFiscali } from '../types/tasse'

beforeEach(() => {
  const dati = new Map<string, string>()
  // Come nel browser: le chiavi salvate sono proprietà enumerabili
  vi.stubGlobal(
    'localStorage',
    new Proxy({} as Storage, {
      get: (_t, p) =>
        p === 'getItem' ? (k: string) => dati.get(k) ?? null
        : p === 'setItem' ? (k: string, v: string) => void dati.set(k, v)
        : p === 'removeItem' ? (k: string) => void dati.delete(k)
        : undefined,
      ownKeys: () => [...dati.keys()],
      getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
    }),
  )
})

const anno = (id: string): AnnoFiscale => ({
  id, regime: 'ordinario', occupazione: 'solo_piva', spese: {}, incassiEsterni: 0, accantonato: 0,
})
const DATI: DatiFiscali = {
  profilo: { aperturaPiva: '2025-01-01', inquadramento: 'gestione_separata', prosecuzione: false, requisitiAgevolata: true },
  anni: [anno('2025'), anno('2026')],
  versamenti: [],
}

it('senza salvataggio non esiste nessun profilo', () => {
  expect(tasseService.leggi()).toEqual({ profilo: null, anni: [], versamenti: [] })
  expect(storageService.istantanea()).toEqual({})
})

it('rilegge il profilo e conserva lo storico degli anni', async () => {
  await tasseService.salva(DATI)
  expect(tasseService.leggi()).toEqual(DATI)
  await tasseService.salva({ ...DATI, anni: [DATI.anni[0], { ...DATI.anni[1], accantonato: 100 }] })
  expect(tasseService.leggi().anni[0]).toEqual(DATI.anni[0])
})

it("l'archivio di un altro professionista non vede questi dati", async () => {
  await tasseService.salva(DATI)
  const primo = JSON.stringify(storageService.istantanea())
  await sostituisciArchivio(JSON.stringify({ profilo: '{"nome":"Altro"}' }))
  expect(tasseService.leggi().profilo).toBeNull()
  await sostituisciArchivio(primo)
  expect(tasseService.leggi()).toEqual(DATI)
})
