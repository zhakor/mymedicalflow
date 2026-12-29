/**
 * Sistema Tessera Sanitaria — modello applicativo.
 *
 * Questi tipi appartengono al dominio dell'app, non al tracciato ministeriale:
 * la conversione verso `DocumentoSpesa730p` avviene nel modulo Rust, così una
 * futura modifica dell'XSD non si propaga qui.
 *
 * Riferimento: DocumentoSpesa730pSchema.xsd, Development Kit ver. 20240214
 * (src-tauri/resources/sistema_ts/TracciatiWS/WS_SincronoSingoloDato730).
 */

import type { Regime } from './tasse'

// ─── Stato della trasmissione ─────────────────────────────────────────────────

/**
 * Stato rispetto al Sistema TS. È indipendente dal tipo di fattura
 * (cartacea/elettronica): una fattura resta ciò che è, e separatamente può
 * essere soggetta o meno alla trasmissione.
 */
export type StatoSistemaTS =
  | 'non_previsto'
  | 'da_inviare'
  | 'inviata'
  | 'errore'
  | 'variata'
  | 'cancellata'

export const STATO_STS_LABELS: Record<StatoSistemaTS, string> = {
  non_previsto: 'Non prevista',
  da_inviare: 'Da inviare',
  inviata: 'Trasmessa',
  errore: 'Errore',
  variata: 'Variata',
  cancellata: 'Cancellata',
}

// ─── Voce di spesa ────────────────────────────────────────────────────────────

/** Codici ammessi da `tipoSpesa` nell'XSD. */
export type TipoSpesa =
  | 'TK' | 'FC' | 'FV' | 'AS' | 'SR' | 'CT'
  | 'PI' | 'IC' | 'AA' | 'AD' | 'SV' | 'SP'

/**
 * Etichette dei codici usati da un professionista sanitario.
 * `SP` è quello impiegato dai logopedisti: confermato da una trasmissione reale.
 */
export const TIPO_SPESA_LABELS: Partial<Record<TipoSpesa, string>> = {
  SP: 'SP — Prestazione sanitaria',
  AS: 'AS — ECG, spirometria, holter, test e simili',
  SR: 'SR — Assistenza specialistica ambulatoriale',
  CT: 'CT — Cure termali',
  AD: 'AD — Acquisto o affitto di dispositivi medici CE',
}

export const TIPO_SPESA_DEFAULT: TipoSpesa = 'SP'

export const TIPO_SPESA_OPTIONS = Object.entries(TIPO_SPESA_LABELS).map(
  ([value, label]) => ({ value, label: label ?? value }),
)

// ─── Dati inseriti dall'utente sulla fattura ──────────────────────────────────

export type PagamentoTracciato = 'SI' | 'NO'

export const PAGAMENTO_TRACCIATO_OPTIONS = [
  { value: 'SI', label: 'Sì — bancomat, carta, bonifico' },
  { value: 'NO', label: 'No — contanti' },
]

/** Codici ammessi da `tipoDocumento` nell'XSD: fattura o documento commerciale. */
export type TipoDocumentoTs = 'F' | 'D'

export const TIPO_DOCUMENTO_OPTIONS = [
  { value: 'F', label: 'Fattura' },
  { value: 'D', label: 'Documento commerciale' },
]

export const TIPO_DOCUMENTO_DEFAULT: TipoDocumentoTs = 'F'

/**
 * Dati aggiuntivi richiesti dal Sistema TS e non ricavabili dalla fattura.
 * Presenti solo quando la fattura è soggetta a trasmissione.
 */
export interface DatiSistemaTs {
  /** Data dell'incasso: può differire dalla data di emissione. */
  dataPagamento: string
  pagamentoTracciato: PagamentoTracciato
  /** L'assistito si oppone all'invio dei propri dati all'Agenzia delle Entrate. */
  opposizione: boolean
  /**
   * Assente sulle fatture registrate prima dell'introduzione del campo: in
   * trasmissione vale allora il valore predefinito.
   */
  tipoDocumento?: TipoDocumentoTs
  tipoSpesa: TipoSpesa
  /** Almeno uno dei due. L'XSD li vuole alternativi (`xs:choice`), ma se ci sono entrambi si inviano entrambi: scelta del committente. */
  aliquotaIva?: number
  naturaIva?: string
  pagamentoAnticipato?: boolean
}

/** Natura IVA di una prestazione sanitaria: il forfettario è fuori campo, l'ordinario esente (art. 10 DPR 633/72). */
const NATURA_PER_REGIME: Record<Regime, string> = { forfettario: 'N2.2', ordinario: 'N4' }

export function naturaPerRegime(regime: Regime | undefined): string | undefined {
  return regime && NATURA_PER_REGIME[regime]
}

/**
 * Natura da proporre al posto dell'IVA indicata, se non torna con il regime.
 * Nell'ordinario un'aliquota maggiore di zero è legittima, lo zero no.
 */
export function naturaDaProporre(dati: DatiSistemaTs, regime: Regime | undefined): string | undefined {
  const natura = naturaPerRegime(regime)
  const stona = regime === 'forfettario' ? dati.naturaIva !== natura : dati.aliquotaIva === 0 && dati.naturaIva !== natura
  return stona ? natura : undefined
}

/** Valori iniziali: quelli usati nella pratica corrente. Senza regime l'IVA resta da scegliere. */
export function datiSistemaTsPredefiniti(dataEmissione: string, regime?: Regime): DatiSistemaTs {
  return {
    dataPagamento: dataEmissione,
    pagamentoTracciato: 'SI',
    opposizione: false,
    tipoDocumento: TIPO_DOCUMENTO_DEFAULT,
    tipoSpesa: TIPO_SPESA_DEFAULT,
    naturaIva: naturaPerRegime(regime),
  }
}

// ─── Esito e storico ──────────────────────────────────────────────────────────

export type OperazioneTs = 'inserimento' | 'variazione' | 'cancellazione' | 'rimborso'

export const OPERAZIONE_TS_LABELS: Record<OperazioneTs, string> = {
  inserimento: 'Inserimento',
  variazione: 'Variazione',
  cancellazione: 'Cancellazione',
  rimborso: 'Rimborso',
}

export type AmbienteTs = 'mock' | 'locale' | 'test' | 'produzione'

export const AMBIENTE_TS_LABELS: Record<AmbienteTs, string> = {
  mock: 'Simulazione locale',
  locale: 'Server di prova sul computer',
  test: 'Ambiente di collaudo',
  produzione: 'Sistema TS reale',
}

/**
 * Vero quando un invio produce effetti fiscali veri.
 *
 * L'interfaccia segnala gli altri ambienti, non questo: per chi usa l'app la
 * produzione è la normalità, e un avviso a ogni invio di routine sarebbe
 * rumore che insegna a ignorare gli avvisi. L'informazione utile è l'anomalia,
 * cioè quando si sta lavorando su un ambiente che non trasmette davvero.
 */
export function ambienteReale(ambiente: AmbienteTs): boolean {
  return ambiente === 'produzione'
}

/** Cosa comporta davvero l'ambiente, per chi sta provando. */
export const AMBIENTE_TS_NOTE: Record<AmbienteTs, string> = {
  mock: 'Nessuna richiesta lascia il computer: le risposte sono simulate.',
  locale: 'La richiesta resta sul computer e non raggiunge il ministero.',
  test: 'La richiesta raggiunge il collaudo ministeriale, senza alcun effetto fiscale.',
  produzione: '',
}

/** Classificazione del campo `tipo` restituito dal Sistema TS per un messaggio. */
export type CategoriaMessaggioTs = 'errore' | 'avviso' | 'informazione' | 'sconosciuta'

/**
 * Un messaggio applicativo del Sistema TS. `accettata` e `messaggi` sono
 * dimensioni indipendenti: un'operazione accettata può portare avvisi, e un
 * rifiuto può contenere più di un messaggio.
 */
export interface MessaggioTs {
  codice: string
  descrizione: string
  /** Valore originale restituito dal Sistema TS (es. "E", "W", "I"). */
  tipo: string
  categoria: CategoriaMessaggioTs
}

/**
 * Un tentativo di comunicazione. Conserva metadati, mai il contenuto XML:
 * conterrebbe codice fiscale e dati sanitari.
 */
export interface TentativoTs {
  id: string
  operazione: OperazioneTs
  ambiente: AmbienteTs
  istante: string
  riuscito: boolean
  /** Nessuna risposta certa: il Sistema TS potrebbe aver registrato l'operazione. */
  esitoIncerto?: boolean
  protocollo?: string
  /** Tutti i messaggi restituiti dal Sistema TS per questo tentativo. */
  messaggi?: MessaggioTs[]
  /** @deprecated sostituito da `messaggi`; resta per i tentativi salvati prima dell'introduzione dell'elenco. */
  codice?: string
  /** @deprecated sostituito da `messaggi`; resta per i tentativi salvati prima dell'introduzione dell'elenco. */
  descrizione?: string
}

/**
 * Stato corrente della trasmissione di una fattura, con il proprio storico.
 * Vive in una collezione separata: la fattura non deve riempirsi di dettagli
 * tecnici del Sistema TS.
 */
export interface TrasmissioneTs {
  id: string
  fatturaId: string
  stato: StatoSistemaTS
  protocollo?: string
  dataInvio?: string
  codiceEsito?: string
  descrizioneEsito?: string
  tentativi: TentativoTs[]
  createdAt: string
  updatedAt: string
}

// ─── Regole ───────────────────────────────────────────────────────────────────

/**
 * Dal 01/01/2021 tipo documento e opposizione sono obbligatori.
 * La regola è indicata nella pagina di inserimento del portale Sistema TS e
 * dipende dalla data di pagamento, non da quella di emissione.
 */
export const DATA_OBBLIGO_TIPO_DOCUMENTO = '2021-01-01'

export function richiedeTipoDocumentoEOpposizione(dataPagamento: string): boolean {
  return dataPagamento >= DATA_OBBLIGO_TIPO_DOCUMENTO
}

/**
 * Numero da trasmettere: il Sistema TS identifica il documento con
 * `pIva + dataEmissione + dispositivo + numDocumento`, quindi il valore deve
 * restare stabile nel tempo. L'app numera come "40/2026" ma sul portale viene
 * trasmesso "40": si invia perciò la sola parte prima della barra, altrimenti
 * una variazione successiva non ritroverebbe il documento.
 */
export function numeroDocumentoPerSts(invoiceNumber: string): string {
  return invoiceNumber.split('/')[0].trim()
}

/**
 * Vero se il documento è registrato presso il Sistema TS. Lo dice l'ultima
 * operazione riuscita, non lo stato: una variazione fallita porta a `errore`
 * ma lascia il documento dov'era.
 */
export function presenteSulSistemaTs(t: TrasmissioneTs | null): boolean {
  const riuscite = (t?.tentativi ?? []).filter((x) => x.riuscito)
  return riuscite.length > 0 && riuscite[riuscite.length - 1].operazione !== 'cancellazione'
}

/** Vero se, dopo l'ultima operazione riuscita, un tentativo è rimasto senza risposta certa. */
export function esitoDaVerificare(t: TrasmissioneTs | null): boolean {
  const tentativi = t?.tentativi ?? []
  const ultimaRiuscita = tentativi.map((x) => x.riuscito).lastIndexOf(true)
  return tentativi.slice(ultimaRiuscita + 1).some((x) => x.esitoIncerto)
}
