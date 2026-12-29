/** Sezione Tasse: dati fiscali del professionista. Tutti gli importi sono in centesimi interi. */

export type Regime = 'forfettario' | 'ordinario'
export type Occupazione = 'solo_piva' | 'dipendente' | 'pensionato' | 'altra_copertura'

/** Dati che non cambiano da un anno all'altro. */
export interface ProfiloFiscale {
  aperturaPiva: string // AAAA-MM-GG
  /** La stima vale solo per Gestione Separata INPS e coefficiente 78%. */
  inquadramento: 'gestione_separata' | 'altro'
  /** Mera prosecuzione di un'attività precedente: esclude il 5%. */
  prosecuzione: boolean
  /** Tutti i requisiti del 5% sono stati verificati. */
  requisitiAgevolata: boolean
}

/** Risposte da verificare ogni anno, solo nel forfettario. */
export interface DatiForfettario {
  /** Redditi da lavoro e assimilati (artt. 49 e 50 TUIR) dell'anno prima, dalle CU. */
  redditiPrecedenti: 'entro' | 'oltre'
  /** Rapporto cessato l'anno prima, senza nuovi lavori, pensioni o altri rapporti in corso. */
  cessazioneVerificata: boolean
  /** Compensi della partita IVA dell'anno prima, ragguagliati ad anno. */
  compensiPrecedenti: 'entro' | 'oltre' | 'non_applicabile'
  /** Attività prevalente verso datori attuali, dei due anni precedenti o collegati. */
  prevalenza: 'nessuna' | 'eccezione' | 'anno_precedente' | 'anno_corrente'
  /** Mesi (1–12) con altra previdenza obbligatoria o pensione. */
  mesiCoperti: number[]
  /** Aliquota ipotizzata per gli acconti INPS dell'anno dopo. */
  accontiInps: 'uguale' | 'ridotta' | 'piena'
  accontiImposta: '50_50' | '40_60'
}

/** In decimillesimi: 2607 = 26,07%. */
export interface AliquoteInps {
  /** Mesi con altra previdenza obbligatoria o pensione. */
  ridotta: number
  piena: number
}

export const VOCI_SPESA = {
  albo: 'Albo professionale',
  assicurazione: 'Assicurazione RC',
  commercialista: 'Commercialista',
  software: 'Software e invio STS',
  altre: 'Altre spese',
} as const
export type VoceSpesa = keyof typeof VOCI_SPESA

export interface AnnoFiscale {
  /** L'anno, per esempio "2026": la sincronizzazione unisce i record per id. */
  id: string
  regime: Regime
  occupazione: Occupazione
  /** Solo indicativa, mai usata nei calcoli. */
  ral?: 'entro' | 'oltre'
  forfettario?: DatiForfettario
  /** Solo se scritte dall'utente; altrimenti quelle di `aliquoteInps`. */
  aliquoteInps?: AliquoteInps
  spese: Partial<Record<VoceSpesa, number>>
  /** Incassi professionali dell'anno che non sono fra le fatture dell'app. */
  incassiEsterni: number
  /** Percentuale degli incassi da mettere da parte. */
  quotaFondo?: number
  accantonato: number
}

/** Un pagamento già fatto con F24. */
export interface Versamento {
  id: string
  data: string // AAAA-MM-GG
  centesimi: number
  ente: 'imposta' | 'inps'
  causale: 'saldo' | 'acconto'
  /** Anno a cui si riferisce, che può non essere quello del pagamento. */
  annoRiferimento: number
}

export interface DatiFiscali {
  profilo: ProfiloFiscale | null
  anni: AnnoFiscale[]
  versamenti: Versamento[]
}
