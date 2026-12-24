/**
 * Servizio generazione fatture Word (.docx) tramite docxtemplater + pizzip.
 * Funziona completamente offline senza backend.
 *
 * Il template deve usare i placeholder con sintassi [nome_placeholder].
 * Il contenuto del template deve essere disponibile come base64 nelle Impostazioni.
 *
 * Placeholder supportati:
 *   [genere]              → "o" / "a" / "*"
 *   [nome_cognome]        → Nome e Cognome paziente
 *   [indirizzo]           → Indirizzo paziente
 *   [cap]                 → CAP paziente
 *   [citta]               → Città paziente
 *   [prov]                → Provincia paziente
 *   [data_odierna]        → Data di emissione in formato italiano (il nome resta per i modelli già in uso)
 *   [numero_fattura]      → Numero fattura
 *   [desc]                → Descrizione fattura
 *   [importo]             → Importo (senza valuta)
 *   [bollo]               → Bollo (0 se non presente)
 *   [num_bollo]           → Numero bollo (stringa vuota se non presente)
 *   [totale_bollo_fattura]→ Importo + Bollo
 */

import PizZip from 'pizzip'
import Docxtemplater from 'docxtemplater'
import type { Invoice } from '../types/fattura'
import type { Patient } from '../types/paziente'

export interface DocTemplateData {
  genere: string
  nome_cognome: string
  cod_fiscale: string
  indirizzo: string
  cap: string
  citta: string
  prov: string
  data_odierna: string
  numero_fattura: string
  desc: string
  importo: string
  bollo: string
  num_bollo: string
  totale_bollo_fattura: string
  /** L'assistito si oppone all'invio al Sistema TS: va scritto sulla fattura. */
  opposizione: boolean
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function formatAmount(n: number): string {
  return n.toFixed(2).replace('.', ',')
}

/**
 * Costruisce il DTO dei dati per il template.
 */
export function buildTemplateData(invoice: Invoice, patient?: Patient | null): DocTemplateData {
  // Genere: male→"o", female→"a", altri→"*"
  let genere = '*'
  if (patient?.gender === 'male') genere = 'o'
  else if (patient?.gender === 'female') genere = 'a'

  // AAAA-MM-GG si legge come mezzanotte UTC: va scritta nello stesso fuso
  const dataEmissione = new Date(invoice.issueDate).toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })

  const totale = invoice.amount + (invoice.stampDuty ?? 0)

  return {
    genere,
    nome_cognome: `${invoice.patientFirstName} ${invoice.patientLastName}`.trim(),
    cod_fiscale: invoice.patientFiscalCode ?? patient?.fiscalCode ?? '',
    indirizzo: patient?.address ?? '',
    cap: patient?.postalCode ?? '',
    citta: patient?.city ?? '',
    prov: patient?.province ?? '',
    data_odierna: dataEmissione,
    numero_fattura: invoice.invoiceNumber,
    desc: invoice.description,
    importo: formatAmount(invoice.amount),
    bollo: formatAmount(invoice.stampDuty ?? 0),
    num_bollo: invoice.stampDutyNumber ?? '',
    totale_bollo_fattura: formatAmount(totale),
    opposizione: invoice.sistemaTs?.opposizione ?? false,
  }
}

/** Annotazione dell'opposizione sul documento fiscale (art. 3, c. 2, lett. b, DM 31/7/2015). */
export const TESTO_OPPOSIZIONE =
  "L'assistito si oppone alla trasmissione dei propri dati al Sistema Tessera Sanitaria, ai sensi dell'art. 3 del DM 31 luglio 2015."

const PARAGRAFO_OPPOSIZIONE = `<w:p><w:pPr><w:spacing w:before="240"/></w:pPr><w:r><w:t>${TESTO_OPPOSIZIONE}</w:t></w:r></w:p>`

/** Mette o toglie l'annotazione in fondo al testo, senza toccare il resto. */
function scriviOpposizione(zip: PizZip, presente: boolean): void {
  const parte = zip.file(/^word\/document\d*\.xml$/)[0]
  let xml = parte.asText().replace(PARAGRAFO_OPPOSIZIONE, '')
  if (presente) {
    // Dopo l'ultimo blocco: in fondo al corpo restano solo le impostazioni di pagina
    const fine = Math.max(...['</w:p>', '</w:tbl>', '</w:sdt>'].map((t) => xml.lastIndexOf(t) + t.length))
    xml = xml.slice(0, fine) + PARAGRAFO_OPPOSIZIONE + xml.slice(fine)
  }
  zip.file(parte.name, xml)
}

/**
 * Come sopra, su un Word già generato. Non si rigenera dal modello: il modello
 * o i dati del paziente possono essere cambiati da allora.
 */
export function annotaOpposizione(docxBase64: string, presente: boolean): string {
  const zip = new PizZip(base64ToUint8Array(docxBase64))
  scriviOpposizione(zip, presente)
  return zip.generate({ type: 'base64', compression: 'DEFLATE' })
}

/**
 * Genera il documento .docx sostituendo i placeholder nel template base64.
 * Restituisce il documento generato come stringa base64.
 * Lancia eccezione se il template non è valido.
 */
export function generateDocument(templateBase64: string, data: DocTemplateData): string {
  // Rimuove eventuale prefisso data URL rimasto
  const rawBase64 = templateBase64.includes(',')
    ? templateBase64.split(',')[1]
    : templateBase64

  const templateBytes = base64ToUint8Array(rawBase64)
  const zip = new PizZip(templateBytes)

  const doc = new Docxtemplater(zip, {
    delimiters: { start: '[', end: ']' },
    paragraphLoop: true,
    linebreaks: true,
    // Tag non riconosciuti → stringa vuota invece di errore
    nullGetter: () => '',
    // Non loggare errori di template non critici
    errorLogging: false,
  })

  try {
    doc.render(data as unknown as Record<string, string>)
  } catch (renderErr: unknown) {
    // docxtemplater lancia oggetti speciali, convertiamo in errore leggibile
    const e = renderErr as { properties?: { errors?: Array<{ message?: string }> }; message?: string }
    const details =
      e?.properties?.errors?.map((x) => x.message).filter(Boolean).join('; ') ??
      e?.message ??
      String(renderErr)
    throw new Error(`Template non valido: ${details}`)
  }

  const generato = doc.getZip() as PizZip
  if (data.opposizione) scriviOpposizione(generato, true)

  const output = generato.generate({
    type: 'base64',
    compression: 'DEFLATE',
  })

  return output
}

/**
 * Scarica/apre il file .docx.
 * - In Tauri (desktop): salva nella cartella Download e apre con l'app predefinita.
 *   Se il comando Rust non è disponibile, fallback al blob URL.
 * - In browser: usa blob URL + <a download>.
 */
export const isTauri = (): boolean =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

function blobDownload(base64Content: string, fileName: string): void {
  const binary = atob(base64Content)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/**
 * Apre il dialogo nativo di selezione cartella tramite tauri-plugin-dialog.
 * Nessun processo PowerShell — usa direttamente IFileOpenDialog di Windows.
 * Restituisce il percorso scelto o null se l'utente annulla / non in Tauri.
 */
export async function pickDirectory(): Promise<string | null> {
  if (!isTauri()) return null
  try {
    const { open } = await import('@tauri-apps/plugin-dialog')
    const result = await open({ directory: true, multiple: false, title: 'Seleziona la cartella per salvare le fatture' })
    if (typeof result === 'string') return result
    return null
  } catch (e) {
    console.error('[documentService] pick_directory fallito:', e)
    return null
  }
}

/**
 * Chiede dove salvare e scrive il file. Restituisce il percorso, o null se si
 * annulla. Nel browser di sviluppo lo scarica.
 */
export async function salvaConNome(contenuto: Uint8Array, nome: string, titolo: string): Promise<string | null> {
  if (!isTauri()) {
    const url = URL.createObjectURL(new Blob([contenuto as BlobPart]))
    const a = document.createElement('a')
    a.href = url
    a.download = nome
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    return nome
  }
  const estensione = nome.split('.').pop() ?? ''
  const { save } = await import('@tauri-apps/plugin-dialog')
  const percorso = await save({
    title: titolo,
    defaultPath: nome,
    filters: [{ name: estensione.toUpperCase(), extensions: [estensione] }],
  })
  if (!percorso) return null
  // La barra resta con la cartella: «D:» da sola non è la radice del disco
  const taglio = Math.max(percorso.lastIndexOf('\\'), percorso.lastIndexOf('/')) + 1
  let binario = ''
  for (const b of contenuto) binario += String.fromCharCode(b)
  const { invoke } = await import('@tauri-apps/api/core')
  // Il comando dei Word scrive qualunque file; `open: false` lo salva soltanto
  return invoke<string>('save_and_open_docx', {
    fileName: percorso.slice(taglio),
    base64Content: btoa(binario),
    saveDir: percorso.slice(0, taglio),
    open: false,
  })
}

export async function downloadDocx(
  base64Content: string,
  fileName: string,
  saveDir?: string,
  opzioni: { apri?: boolean } = {},
): Promise<void> {
  if (isTauri()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      await invoke<string>('save_and_open_docx', {
        fileName,
        base64Content,
        saveDir: saveDir ?? null,
        open: opzioni.apri ?? true,
      })
      return
    } catch (e) {
      // Se il comando non esiste nel binario corrente, avvisa l'utente
      const msg = typeof e === 'string' ? e : (e instanceof Error ? e.message : String(e))
      console.error('[documentService] save_and_open_docx fallito:', e)
      throw new Error(`Riavvia l'app per abilitare l'apertura dei file. (${msg})`)
    }
  }
  blobDownload(base64Content, fileName)
}
