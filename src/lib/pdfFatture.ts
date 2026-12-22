/**
 * Il PDF «Fatture emesse» disegnato direttamente, senza motore di stampa: serve
 * all'app del telefono, dove WebView2 non c'è e la stampa di iOS non rispetta
 * il formato orizzontale. Stessa griglia di `reportFatture.ts`, testo
 * selezionabile, nessun dato fuori dal dispositivo.
 *
 * Le misure sono i pixel del modello (96 dpi) con l'origine in alto a sinistra;
 * `Foglio` le converte nei punti del PDF.
 */

import { LineCapStyle, PDFDocument, rgb, StandardFonts } from 'pdf-lib'
import type { Color, PDFFont, PDFImage, PDFPage } from 'pdf-lib'
import { calcolaTotali, COLONNE, conta, dataItaliana, euro, impagina, LARGHEZZE, percentuale, periodo } from './esportaFatture'
import type { DatiReport, RigaReport } from './esportaFatture'

const PT = 0.75
const LARGHEZZA = 1122.52
const ALTEZZA = 793.7
const SINISTRA = 46
const DESTRA = LARGHEZZA - 46
const UTILE = DESTRA - SINISTRA
const PIEDE = 740
const INTESTAZIONE = 38
const INTERLINEA = 17

const colore = (hex: string): Color =>
  rgb(...([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]))

const INCHIOSTRO = colore('#101d31')
const TESTO = colore('#344356')
const TENUE = colore('#58687a')
const LINEA = colore('#e1e6eb')
const TEAL = colore('#0d9488')
const VERDE = colore('#147547')
const AMBRA = colore('#915606')
const BLU = colore('#2267b6')
const BIANCO = colore('#ffffff')

const cerchio = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`

/** Rettangolo con gli angoli arrotondati; `sotto: 0` lascia squadrati quelli in basso. */
function arrotondato(l: number, h: number, r: number, sotto = r): string {
  return (
    `M${r} 0H${l - r}A${r} ${r} 0 0 1 ${l} ${r}V${h - sotto}` +
    (sotto ? `A${r} ${r} 0 0 1 ${l - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}` : `H0`) +
    `V${r}A${r} ${r} 0 0 1 ${r} 0Z`
  )
}

/** Le icone del modello, in un quadrato di 24. */
const ICONE = {
  calendario: 'M6 5H18A3 3 0 0 1 21 8V18A3 3 0 0 1 18 21H6A3 3 0 0 1 3 18V8A3 3 0 0 1 6 5ZM7.5 3V7M16.5 3V7M3 10H21',
  file: 'M6 3H14L19 8V20A1 1 0 0 1 18 21H6A1 1 0 0 1 5 20V4A1 1 0 0 1 6 3ZM14 3V9H19M9 13H15M9 17H14',
  schermo: 'M5 4H19A2 2 0 0 1 21 6V15A2 2 0 0 1 19 17H5A2 2 0 0 1 3 15V6A2 2 0 0 1 5 4ZM12 17V20M8 20H16',
  pagato: `${cerchio(12, 12, 9)}M8 12L11 15L16 9`,
  attesa: `${cerchio(12, 12, 9)}M12 7V12L15 14`,
  grafico: 'M3 3V21H21M8 16V11M13 16V5M18 16V9',
  bollo: 'M5 21H19M6 17H18V16A3 3 0 0 0 15 13H13.5L14.2 8A2.25 2.25 0 1 0 9.8 8L10.5 13H9A3 3 0 0 0 6 16Z',
}

interface Caratteri {
  normale: PDFFont
  grassetto: PDFFont
  mono: PDFFont
}

/**
 * I caratteri standard del PDF coprono le lingue dell'Europa occidentale. Un
 * segno che non hanno (ć, ș…) perde l'accento invece di far fallire l'export.
 */
export function stampabile(testo: string, font: PDFFont): string {
  const noti = new Set(font.getCharacterSet())
  return [...testo.replace(/\s+/g, ' ')]
    .map((c) => {
      if (noti.has(c.codePointAt(0)!)) return c
      const base = c.normalize('NFD')[0]
      return noti.has(base.codePointAt(0)!) ? base : '?'
    })
    .join('')
}

/** Va a capo fra le parole; una parola più larga dello spazio viene spezzata. */
export function righeDiTesto(testo: string, font: PDFFont, corpo: number, spazio: number): string[] {
  const entra = (s: string) => font.widthOfTextAtSize(s, corpo) <= spazio
  const righe: string[] = []
  let riga = ''
  for (const parola of testo.split(' ')) {
    if (riga && !entra(`${riga} ${parola}`)) {
      righe.push(riga)
      riga = ''
    }
    riga = riga ? `${riga} ${parola}` : parola
    while (!entra(riga)) {
      let n = riga.length - 1
      while (n > 1 && !entra(riga.slice(0, n))) n--
      righe.push(riga.slice(0, n))
      riga = riga.slice(n)
    }
  }
  righe.push(riga)
  return righe
}

interface OpzioniTesto {
  corpo: number
  font?: PDFFont
  colore?: Color
  /** Con `destra` la x è il bordo destro del testo. */
  allinea?: 'sinistra' | 'destra' | 'centro'
  /** Larghezza massima: il corpo si riduce finché il testo ci sta. */
  spazio?: number
}

class Foglio {
  constructor(
    private pagina: PDFPage,
    readonly c: Caratteri,
  ) {}

  /** Scrive con la linea di base in `y` e restituisce la larghezza occupata. */
  testo(s: string, x: number, y: number, o: OpzioniTesto): number {
    const font = o.font ?? this.c.normale
    const t = stampabile(s, font)
    let corpo = o.corpo
    let largo = font.widthOfTextAtSize(t, corpo)
    if (o.spazio && largo > o.spazio) {
      corpo *= o.spazio / largo
      largo = o.spazio
    }
    const inizio = o.allinea === 'destra' ? x - largo : o.allinea === 'centro' ? x - largo / 2 : x
    this.pagina.drawText(t, {
      x: inizio * PT,
      y: (ALTEZZA - y) * PT,
      size: corpo * PT,
      font,
      color: o.colore ?? INCHIOSTRO,
    })
    return largo
  }

  forma(tracciato: string, x: number, y: number, o: { fondo?: Color; bordo?: Color; spessore?: number; scala?: number }) {
    this.pagina.drawSvgPath(tracciato, {
      x: x * PT,
      y: (ALTEZZA - y) * PT,
      scale: (o.scala ?? 1) * PT,
      color: o.fondo,
      borderColor: o.bordo,
      borderWidth: o.bordo ? (o.spessore ?? 1) : 0,
      borderLineCap: LineCapStyle.Round,
    })
  }

  icona(nome: keyof typeof ICONE, x: number, y: number, lato: number, tinta: Color) {
    this.forma(ICONE[nome], x, y, { bordo: tinta, spessore: 1.8, scala: lato / 24 })
  }

  linea(x1: number, x2: number, y: number, tinta = LINEA) {
    this.pagina.drawLine({
      start: { x: x1 * PT, y: (ALTEZZA - y) * PT },
      end: { x: x2 * PT, y: (ALTEZZA - y) * PT },
      thickness: PT,
      color: tinta,
    })
  }

  immagine(img: PDFImage, x: number, y: number, lato: number) {
    const { width, height } = img.scaleToFit(lato * PT, lato * PT)
    this.pagina.drawImage(img, { x: x * PT, y: (ALTEZZA - y - lato) * PT, width, height })
  }
}

/** Intestazione ripetuta su ogni pagina. */
function intestazione(f: Foglio, d: DatiReport, logo: PDFImage, filtri: string[]) {
  const { grassetto } = f.c
  f.immagine(logo, SINISTRA, 32, 39)
  f.testo('MyMedicalFlow', SINISTRA + 49, 59, { corpo: 21, font: grassetto, colore: colore('#2e7bce') })
  f.testo(d.professionista, DESTRA, 48, { corpo: 14, font: grassetto, allinea: 'destra', spazio: 600 })
  const ruolo = d.ruolo.charAt(0).toUpperCase() + d.ruolo.slice(1)
  f.testo(ruolo, DESTRA, 65, { corpo: 12, colore: TENUE, allinea: 'destra', spazio: 600 })
  f.linea(SINISTRA, DESTRA, 86)

  f.testo('Fatture emesse', SINISTRA, 134, { corpo: 29, font: grassetto })
  const largoConta = f.testo(conta(d.fatture.length), DESTRA, 129, { corpo: 14, font: grassetto, colore: TESTO, allinea: 'destra' })
  const separa = DESTRA - largoConta - 15
  f.forma('M0 0V20', separa, 114, { bordo: colore('#d6dee4') })
  const largoPeriodo = f.testo(periodo(d), separa - 15, 129, { corpo: 14, font: grassetto, colore: TESTO, allinea: 'destra' })
  f.icona('calendario', separa - 15 - largoPeriodo - 26, 115, 18, TEAL)

  filtri.forEach((r, i) => f.testo(r, SINISTRA, 165 + i * 16, { corpo: 12, colore: TENUE }))
}

const ALTEZZA_RIEPILOGO = 146

function riepilogo(f: Foglio, d: DatiReport, y: number) {
  const { grassetto } = f.c
  const t = calcolaTotali(d.fatture)
  f.icona('grafico', SINISTRA, y + 2, 20, TEAL)
  const largo = f.testo('Riepilogo', SINISTRA + 28, y + 18, { corpo: 18, font: grassetto })
  f.testo('Importi senza bolli', SINISTRA + 36 + largo, y + 18, { corpo: 12.5, colore: TENUE })
  if (t.quota !== null) {
    const incassato = f.testo('incassato', DESTRA, y + 17, { corpo: 12.5, colore: TENUE, allinea: 'destra' })
    const quota = f.testo(percentuale(t.quota), DESTRA - incassato - 4, y + 17, {
      corpo: 12.5, font: grassetto, colore: colore('#0c796f'), allinea: 'destra',
    })
    const barra = DESTRA - incassato - quota - 159
    f.forma(arrotondato(144, 7, 3.5), barra, y + 9, { fondo: colore('#f6cb70') })
    const pieno = (144 * t.quota) / 100
    if (pieno >= 7) f.forma(arrotondato(pieno, 7, 3.5), barra, y + 9, { fondo: TEAL })
  }

  const voci: [string, { fatture: number; centesimi: number }, keyof typeof ICONE, string, string][] = [
    ['Guadagnato', t.guadagnato, 'pagato', '#087e75', '#d3f5ee'],
    ['Bolli', t.bolli, 'bollo', '#2267b6', '#e6f0fb'],
    ['Da incassare', t.daIncassare, 'attesa', '#af6b0e', '#fff3d8'],
    ['Fatturato', t.fatturato, 'file', '#526174', '#eef1f4'],
  ]
  const lato = (UTILE - 36) / 4
  voci.forEach(([titolo, v, nome, tinta, fondo], i) => {
    const x = SINISTRA + i * (lato + 12)
    const alto = y + 36
    f.forma(arrotondato(lato, 90, 12), x, alto, {
      fondo: i ? BIANCO : colore('#effbf9'),
      bordo: i ? LINEA : colore('#b6e7df'),
    })
    f.forma(arrotondato(40, 40, 10), x + 14, alto + 25, { fondo: colore(fondo) })
    f.icona(nome, x + 22.5, alto + 33.5, 23, colore(tinta))
    const l = f.testo(titolo, x + 65, alto + 36, { corpo: 13, font: grassetto, colore: colore('#445367') })
    f.testo(`· ${conta(v.fatture)}`, x + 69 + l, alto + 36, { corpo: 12, colore: TENUE, spazio: lato - 82 - l })
    f.testo(euro(v.centesimi), x + 65, alto + 65, {
      corpo: 23, font: grassetto, colore: i ? INCHIOSTRO : colore('#0a766e'), spazio: lato - 78,
    })
  })
}

/** Bordo sinistro di ogni colonna, più quello destro della tabella. */
const X = LARGHEZZE.reduce((x, l) => [...x, x[x.length - 1] + (UTILE * l) / 100], [SINISTRA])
const larga = (i: number) => X[i + 1] - X[i] - 10

function intestazioneTabella(f: Foglio, y: number) {
  f.forma(arrotondato(UTILE, INTESTAZIONE, 12, 0), SINISTRA, y, { fondo: colore('#f4f6f8') })
  COLONNE.forEach((c, i) => {
    const ultima = i === COLONNE.length - 1
    f.testo(c.toUpperCase(), ultima ? DESTRA - 16 : X[i] + (i ? 5 : 16), y + 23, {
      corpo: 11, font: f.c.grassetto, colore: colore('#526174'), allinea: ultima ? 'destra' : 'sinistra',
      spazio: larga(i) - (i && !ultima ? 0 : 11),
    })
  })
}

interface RigaPronta {
  dati: RigaReport
  paziente: string[]
  altezza: number
}

function riga(f: Foglio, r: RigaPronta, y: number) {
  const { grassetto, mono } = f.c
  const d = r.dati
  const meta = y + r.altezza / 2
  const base = meta + 4.5
  f.linea(SINISTRA, DESTRA, y, colore('#e8ecf0'))

  f.testo(d.numero, X[0] + 16, d.bozza ? base - 4 : base, { corpo: 13, font: grassetto, spazio: larga(0) - 11 })
  if (d.bozza) f.testo('Bozza', X[0] + 16, base + 7, { corpo: 10, font: grassetto, colore: AMBRA })
  f.testo(dataItaliana(d.data), X[1] + 5, base, { corpo: 13, colore: TESTO, spazio: larga(1) })
  const primaRiga = base - ((r.paziente.length - 1) * INTERLINEA) / 2
  r.paziente.forEach((t, i) => f.testo(t, X[2] + 5, primaRiga + i * INTERLINEA, { corpo: 13, colore: colore('#1c2a3c') }))
  const codice = { corpo: 12, font: mono, colore: colore('#48576a') }
  f.testo(d.cf || '—', X[3] + 5, base, { ...codice, spazio: larga(3) })
  f.testo(d.bollo || '—', X[4] + 5, base, { ...codice, spazio: larga(4) })

  const elettronica = d.tipo === 'elettronica'
  const tintaTipo = elettronica ? BLU : colore('#536274')
  f.icona(elettronica ? 'schermo' : 'file', X[5] + 5, meta - 7.5, 15, tintaTipo)
  f.testo(elettronica ? 'Elettronica' : 'Cartacea', X[5] + 26, base, { corpo: 12.5, colore: tintaTipo })

  const pagata = d.stato === 'pagata'
  const stato = pagata ? 'Pagata' : 'In attesa'
  const largo = grassetto.widthOfTextAtSize(stato, 11.5) + 30
  f.forma(arrotondato(largo, 21, 10.5), X[6] + 5, meta - 10.5, { fondo: colore(pagata ? '#e3f8ec' : '#fff3d4') })
  f.forma(cerchio(3, 3, 3), X[6] + 14, meta - 3, { fondo: colore(pagata ? '#1a9d60' : '#e8a21d') })
  f.testo(stato, X[6] + 26, meta + 4, { corpo: 11.5, font: grassetto, colore: pagata ? VERDE : AMBRA })

  f.testo(euro(d.centesimi), DESTRA - 16, base, {
    corpo: 13, font: grassetto, allinea: 'destra', spazio: larga(7) - 11,
  })
}

/** Crea il documento. `logo` è il PNG del simbolo blu. */
export async function creaPdfFatture(d: DatiReport, logo: ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle('Fatture emesse')
  doc.setCreator('MyMedicalFlow')
  doc.setLanguage('it-IT')
  const c: Caratteri = {
    normale: await doc.embedFont(StandardFonts.Helvetica),
    grassetto: await doc.embedFont(StandardFonts.HelveticaBold),
    mono: await doc.embedFont(StandardFonts.Courier),
  }
  const simbolo = await doc.embedPng(logo)

  const filtri = d.filtri
    ? righeDiTesto(stampabile(`Filtri applicati · ${d.filtri}`, c.normale), c.normale, 12, UTILE)
    : []
  const righe: RigaPronta[] = d.fatture.map((dati) => {
    const paziente = righeDiTesto(stampabile(dati.paziente || '—', c.normale), c.normale, 13, larga(2))
    return { dati, paziente, altezza: Math.max(37, paziente.length * INTERLINEA + 10) }
  })

  // Dove prosegue il contenuto dopo l'intestazione; 15 = respiro sopra il piè di pagina
  const inizio = filtri.length ? 169 + filtri.length * 16 : 161
  const altre = PIEDE - 15 - inizio - INTESTAZIONE
  const pagine = impagina(righe.length ? righe.map((r) => r.altezza) : [90], altre - ALTEZZA_RIEPILOGO, altre)

  pagine.forEach(([da, a], i) => {
    const f = new Foglio(doc.addPage([LARGHEZZA * PT, ALTEZZA * PT]), c)
    intestazione(f, d, simbolo, filtri)
    let y = inizio
    if (i === 0) {
      riepilogo(f, d, y)
      y += ALTEZZA_RIEPILOGO
    }
    const alto = y
    intestazioneTabella(f, y)
    y += INTESTAZIONE
    if (righe.length === 0) {
      f.linea(SINISTRA, DESTRA, y)
      f.testo('Nessuna fattura corrisponde ai filtri selezionati.', LARGHEZZA / 2, y + 49, { corpo: 13, colore: TENUE, allinea: 'centro' })
      y += 90
    }
    for (const r of righe.slice(da, a)) {
      riga(f, r, y)
      y += r.altezza
    }
    f.forma(arrotondato(UTILE, y - alto, 12), SINISTRA, alto, { bordo: colore('#dce3e9') })
    if (i < pagine.length - 1) {
      f.testo(`Fatture ${da + 1}–${a} di ${righe.length} · Segue a pagina ${i + 2}`, DESTRA, y + 23, { corpo: 12, colore: TENUE, allinea: 'destra' })
    }

    f.linea(SINISTRA, DESTRA, PIEDE)
    const piede = { corpo: 11.7, colore: TENUE }
    f.testo(`Esportato il ${dataItaliana(d.esportatoIl)}`, SINISTRA, PIEDE + 25, piede)
    if (d.censurato) f.testo('Dati personali censurati', LARGHEZZA / 2, PIEDE + 25, { ...piede, allinea: 'centro' })
    f.testo(`Pagina ${i + 1} di ${pagine.length}`, DESTRA, PIEDE + 25, { ...piede, allinea: 'destra' })
  })

  return doc.save()
}
