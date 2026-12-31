import { datiAnno } from './calcoloTasse'
import { flushStorage, storageService } from './storageService'
import type { AnnoFiscale, DatiFiscali, ProfiloFiscale, Regime, Versamento } from '../types/tasse'

/**
 * Tre chiavi dell'archivio cifrato, che appartiene a un solo professionista:
 * copie di sicurezza e sincronizzazione le portano con sé. Anni e versamenti
 * sono array con `id`, così due dispositivi si fondono record per record.
 */
const CHIAVI = { profilo: 'profiloFiscale', anni: 'anniFiscali', versamenti: 'versamentiFiscali' } as const

export const tasseService = {
  leggi(): DatiFiscali {
    return {
      profilo: storageService.get<ProfiloFiscale>(CHIAVI.profilo),
      anni: storageService.get<AnnoFiscale[]>(CHIAVI.anni) ?? [],
      versamenti: storageService.get<Versamento[]>(CHIAVI.versamenti) ?? [],
    }
  },

  /** Regime dell'anno di una data AAAA-MM-GG. Un anno non ancora salvato segue quello prima, come in Tasse. */
  regimeAllaData(data: string): Regime | undefined {
    return datiAnno(Number(data.slice(0, 4)), tasseService.leggi().anni)?.regime
  },

  /** Scrive solo ciò che cambia e attende il disco: se fallisce, l'errore arriva a chi salva. */
  async salva(dati: DatiFiscali): Promise<void> {
    const attuali = tasseService.leggi()
    for (const campo of Object.keys(CHIAVI) as (keyof DatiFiscali)[]) {
      if (JSON.stringify(dati[campo]) === JSON.stringify(attuali[campo])) continue
      if (!storageService.set(CHIAVI[campo], dati[campo])) throw new Error('Salvataggio non riuscito.')
    }
    await flushStorage()
  },
}
