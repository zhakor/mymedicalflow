import { expect, it, vi } from 'vitest'
import { tasseService } from '../../../src/lib/tasseService'
import type { DatiFiscali } from '../../../src/types/tasse'
import { impostaArchivio, leggiArchivio, suCambioDati, suModificaUtente } from './archivio'

// Come l'alias di vite.config.ts: i servizi del PC scrivono nell'archivio del telefono
vi.mock('../../../src/lib/storageService', () => import('./archivio'))

const DATI: DatiFiscali = {
  profilo: { aperturaPiva: '2023-01-10', inquadramento: 'gestione_separata', prosecuzione: false, requisitiAgevolata: true },
  anni: [],
  versamenti: [{ id: 'v1', data: '2026-06-30', centesimi: 100_00, ente: 'inps', causale: 'saldo', annoRiferimento: 2025 }],
}

it('le tasse salvate dal telefono si pubblicano; quelle arrivate dal cloud aggiornano solo la vista', async () => {
  const pubblica = vi.fn()
  const vista = vi.fn()
  suModificaUtente(pubblica)
  suCambioDati(vista)

  await tasseService.salva(DATI)
  expect(tasseService.leggi()).toEqual(DATI)
  expect(Object.keys(leggiArchivio()).sort()).toEqual(['profiloFiscale', 'versamentiFiscali'])
  expect(pubblica).toHaveBeenCalled()

  pubblica.mockClear()
  vista.mockClear()
  impostaArchivio({ versamentiFiscali: '[]' })
  expect(tasseService.leggi()).toEqual({ profilo: null, anni: [], versamenti: [] })
  expect(vista).toHaveBeenCalledOnce()
  expect(pubblica).not.toHaveBeenCalled()
})
