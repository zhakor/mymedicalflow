import { storageService } from './storageService'
import { numeraBozze } from '../sync/bozze'
import { sistemaTsService } from './sistemaTsService'
import {
  leggiNumeroFattura,
  prossimoNumeroFattura,
  serieDelTipo,
  type Invoice,
  type InvoiceInput,
  type InvoiceFilters,
  type InvoiceQuery,
  type InvoiceType,
  type PaginatedInvoices,
  type SerieFattura,
} from '../types/fattura'

export const STORAGE_KEY = 'fatture'

const KEY = STORAGE_KEY

// ─── Helpers interni ─────────────────────────────────────────────────────────

function generateId(): string {
  return `inv_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
}

function getAll(): Invoice[] {
  return (storageService.get<Invoice[]>(KEY) ?? []).filter(Boolean)
}

function saveAll(invoices: Invoice[]): void {
  storageService.set(KEY, invoices)
}

function matchesFilters(inv: Invoice, filters: InvoiceFilters): boolean {
  if (!inv) return false
  if (
    filters.fiscalCode &&
    !inv.patientFiscalCode?.toLowerCase().includes(filters.fiscalCode.toLowerCase())
  )
    return false
  if (
    filters.invoiceNumber &&
    !inv.invoiceNumber?.toLowerCase().includes(filters.invoiceNumber.toLowerCase())
  )
    return false
  if (
    filters.patientLastName &&
    !inv.patientLastName?.toLowerCase().includes(filters.patientLastName.toLowerCase())
  )
    return false
  if (filters.status && inv.status !== filters.status) return false
  if (filters.invoiceType && inv.invoiceType !== filters.invoiceType) return false
  // Le date sono in formato ISO "AAAA-MM-GG": il confronto fra stringhe
  // rispetta l'ordine cronologico, estremi inclusi.
  if (filters.issuedFrom && (inv.issueDate ?? '') < filters.issuedFrom) return false
  if (filters.issuedTo && (inv.issueDate ?? '') > filters.issuedTo) return false
  if (filters.sistemaTs && !corrispondeSistemaTs(inv, filters.sistemaTs)) return false
  return true
}

/** Confronto fra la fattura e il filtro sullo stato di trasmissione. */
function corrispondeSistemaTs(
  inv: Invoice,
  filtro: NonNullable<InvoiceFilters['sistemaTs']>,
): boolean {
  const stato = sistemaTsService.statoPerFattura(inv)
  switch (filtro) {
    case 'soggette':
      return stato !== 'non_previsto'
    case 'non_previste':
      return stato === 'non_previsto'
    case 'da_inviare':
      return stato === 'da_inviare'
    // Una variazione è comunque arrivata al Sistema TS
    case 'trasmesse':
      return stato === 'inviata' || stato === 'variata'
    case 'errore':
      return stato === 'errore'
    default:
      return true
  }
}

/**
 * Anno e progressivo di un numero "N/AAAA" o "NE/AAAA".
 *
 * Confrontarlo come testo mette "99/2026" fra "102/2026" e "105/2026", perché
 * '9' viene dopo '1': i due pezzi vanno letti come numeri.
 */
function chiaveNumero(invoiceNumber: string): { anno: number; progressivo: number } {
  const { progressivo, anno } = leggiNumeroFattura(invoiceNumber)
  return { anno: parseInt(anno, 10) || 0, progressivo }
}

/**
 * Unisce le due serie, già ordinate, in un solo elenco. I progressivi di serie
 * diverse non si confrontano: fra una cartacea e un'elettronica dello stesso
 * anno viene prima la più recente, e ogni serie resta nel suo ordine.
 */
function unisciSerie(ordinate: Invoice[]): Invoice[] {
  const diSerie = (serie: SerieFattura) => ordinate.filter((f) => leggiNumeroFattura(f.invoiceNumber).serie === serie)
  const elettroniche = diSerie('E')
  const unite: Invoice[] = []
  for (const f of diSerie('')) {
    const { anno } = chiaveNumero(f.invoiceNumber)
    while (elettroniche.length > 0) {
      const annoE = chiaveNumero(elettroniche[0].invoiceNumber).anno
      if (annoE < anno || (annoE === anno && elettroniche[0].issueDate <= f.issueDate)) break
      unite.push(elettroniche.shift()!)
    }
    unite.push(f)
  }
  return [...unite, ...elettroniche]
}

// ─── Servizio fatture ─────────────────────────────────────────────────────────

export const fatturaService = {
  /** Tutte le fatture che rispettano i filtri, nell'ordine della tabella. */
  getFiltered(filters: InvoiceFilters = {}): Invoice[] {
    const filtered = getAll().filter((inv) => matchesFilters(inv, filters))

    // Ordine del registro: anno e progressivo decrescenti. Il numero viene
    // prima della data perché è l'ordine con cui le fatture sono state emesse;
    // una fattura retrodatata altrimenti comparirebbe fuori sequenza.
    filtered.sort((a, b) => {
      const ka = chiaveNumero(a.invoiceNumber)
      const kb = chiaveNumero(b.invoiceNumber)
      if (ka.anno !== kb.anno) return kb.anno - ka.anno
      if (ka.progressivo !== kb.progressivo) return kb.progressivo - ka.progressivo
      return (
        new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime() ||
        a.id.localeCompare(b.id)
      )
    })
    return unisciSerie(filtered)
  },

  getInvoices(query: InvoiceQuery): PaginatedInvoices {
    const { page, pageSize, filters = {} } = query
    const filtered = fatturaService.getFiltered(filters)

    const totalItems = filtered.length
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
    const safePage = Math.min(page, totalPages)
    const start = (safePage - 1) * pageSize
    const data = filtered.slice(start, start + pageSize)

    return { data, totalItems, totalPages, page: safePage, pageSize }
  },

  getById(id: string): Invoice | null {
    return getAll().find((inv) => inv.id === id) ?? null
  },

  /**
   * Il prossimo numero definitivo nella serie del tipo: "N/AAAA" per le
   * cartacee, "NE/AAAA" per le elettroniche. Le bozze hanno numeri provvisori
   * e non contano.
   */
  getNextInvoiceNumber(tipo: InvoiceType): string {
    const emesse = getAll().filter((inv) => !inv.bozza)
    return prossimoNumeroFattura(
      emesse.map((inv) => inv.invoiceNumber),
      serieDelTipo(tipo),
      String(new Date().getFullYear()),
    )
  },

  /**
   * Numero provvisorio per una bozza emessa offline: dopo le definitive e le
   * altre bozze, così due bozze non si confondono. Al ritorno della rete
   * `numberDrafts` assegna quello definitivo.
   */
  getNextDraftNumber(tipo: InvoiceType): string {
    return prossimoNumeroFattura(
      getAll().map((inv) => inv.invoiceNumber),
      serieDelTipo(tipo),
      String(new Date().getFullYear()),
    )
  },

  hasDrafts(): boolean {
    return getAll().some((inv) => inv.bozza)
  },

  /**
   * Numera le bozze dopo l'ultima fattura emessa (CR §6.2): va chiamata con
   * l'archivio appena allineato col cloud. Per ogni bozza numerata: id e
   * numero provvisorio di prima (`da`).
   */
  numberDrafts(oggi: string, adesso: string): { id: string; da: string }[] {
    const tutte = getAll()
    const { fatture, numerate } = numeraBozze(tutte, oggi, adesso)
    if (numerate.length === 0) return []
    saveAll(fatture)
    const provvisori = new Map(tutte.map((f) => [f.id, f.invoiceNumber]))
    return numerate.map((n) => ({ id: n.id, da: provvisori.get(n.id) ?? '' }))
  },

  /**
   * Verifica se un numero fattura è già usato (esclude opzionalmente un id).
   */
  isDuplicateNumber(invoiceNumber: string, excludeId?: string): boolean {
    const cercato = invoiceNumber.toUpperCase()
    return getAll().some(
      (inv) => inv.invoiceNumber?.toUpperCase() === cercato && inv.id !== excludeId,
    )
  },

  create(input: InvoiceInput): Invoice {
    const now = new Date().toISOString()
    const invoice: Invoice = { ...input, id: generateId(), createdAt: now, updatedAt: now }
    saveAll([...getAll(), invoice])
    return invoice
  },

  update(id: string, input: Partial<InvoiceInput>): Invoice | null {
    const all = getAll()
    const idx = all.findIndex((inv) => inv.id === id)
    if (idx === -1) return null
    const updated: Invoice = { ...all[idx], ...input, id, updatedAt: new Date().toISOString() }
    all[idx] = updated
    saveAll(all)
    return updated
  },

  /** Completa la data di pagamento di più fatture con una sola scrittura. */
  setDatePagamento(date: ReadonlyMap<string, string>): void {
    const adesso = new Date().toISOString()
    saveAll(
      getAll().map((inv) => {
        const dataPagamento = date.get(inv.id)
        return dataPagamento ? { ...inv, dataPagamento, updatedAt: adesso } : inv
      }),
    )
  },

  /**
   * Perché la fattura non si può eliminare, o null. Finché è sul Sistema TS
   * eliminarla lascerebbe là una spesa che da qui non si può più cancellare.
   */
  motivoNonEliminabile(id: string): string | null {
    if (!sistemaTsService.presente(id)) return null
    return 'Questa fattura è registrata sul Sistema TS: prima cancellala da lì con «Cancella dal Sistema TS», sul PC.'
  },

  delete(id: string): boolean {
    if (fatturaService.motivoNonEliminabile(id)) return false
    const all = getAll()
    const filtered = all.filter((inv) => inv.id !== id)
    if (filtered.length === all.length) return false
    saveAll(filtered)
    return true
  },

  /** Salva il file generato nell'invoice. */
  saveGeneratedFile(id: string, file: Invoice['generatedFile']): Invoice | null {
    return fatturaService.update(id, { generatedFile: file })
  },

  getCount(): number {
    return getAll().length
  },

  /** Restituisce tutte le fatture di un paziente (per id o codice fiscale). */
  getByPatient(patientId?: string, fiscalCode?: string): Invoice[] {
    const fc = fiscalCode?.trim().toUpperCase()
    return getAll()
      .filter((inv) =>
        (patientId && inv.patientId === patientId) ||
        (fc && inv.patientFiscalCode?.toUpperCase() === fc),
      )
      .sort((a, b) => new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime())
  },
}
