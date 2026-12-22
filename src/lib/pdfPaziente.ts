/**
 * Il file con i dati di un paziente, PDF o JSON, uguale su PC e telefono. Si
 * crea sul dispositivo, senza rete. A parte da `esportaPaziente.ts` perché
 * pdf-lib è pesante e si carica solo quando serve.
 */

import { PDFDocument, rgb, StandardFonts } from 'pdf-lib'
import type { PDFFont, PDFPage } from 'pdf-lib'
import type { Patient } from '../types/paziente'
import { dataItaliana, oggiIso } from './esportaFatture'
import { raccogliDati, sezioniPaziente } from './esportaPaziente'
import type { DatiPaziente, FormatoExport } from './esportaPaziente'
import { righeDiTesto, stampabile } from './pdfFatture'

// A4 verticale, misure in punti con l'origine in basso
const LARGHEZZA = 595.28
const ALTEZZA = 841.89
const MARGINE = 50
const COLONNA = 170
const FONDO = 70
const CORPO = 10
const INTERLINEA = 14

const INCHIOSTRO = rgb(0.063, 0.114, 0.192)
const TENUE = rgb(0.345, 0.408, 0.478)
const LINEA = rgb(0.882, 0.902, 0.922)

export async function creaPdfPaziente(d: DatiPaziente): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle('Dati del paziente')
  doc.setCreator('MyMedicalFlow')
  doc.setLanguage('it-IT')
  const normale = await doc.embedFont(StandardFonts.Helvetica)
  const grassetto = await doc.embedFont(StandardFonts.HelveticaBold)

  let pagina: PDFPage = doc.addPage([LARGHEZZA, ALTEZZA])
  let y = ALTEZZA - 60

  /** Se non restano `serve` punti sopra il piè di pagina passa alla successiva. */
  function spazio(serve: number) {
    if (y - serve >= FONDO) return
    pagina = doc.addPage([LARGHEZZA, ALTEZZA])
    y = ALTEZZA - 60
  }
  const scrivi = (t: string, x: number, corpo = CORPO, font: PDFFont = normale, color = INCHIOSTRO) =>
    pagina.drawText(stampabile(t, font), { x, y, size: corpo, font, color })
  /** Gli a capo scritti nelle note restano a capo. */
  const aCapo = (t: string, font: PDFFont, corpo: number, largo: number) =>
    t.split(/\r?\n/).flatMap((r) => righeDiTesto(stampabile(r, font), font, corpo, largo))

  for (const r of aCapo(`Dati di ${d.paziente.firstName} ${d.paziente.lastName}`, grassetto, 20, LARGHEZZA - 2 * MARGINE)) {
    scrivi(r, MARGINE, 20, grassetto)
    y -= 26
  }
  const origine = [d.professionista && `Archivio di ${d.professionista}`, `copia del ${dataItaliana(d.esportatoIl)}`]
  scrivi(origine.filter(Boolean).join(' · '), MARGINE, CORPO, normale, TENUE)
  y -= 30

  for (const { titolo, righe } of sezioniPaziente(d)) {
    spazio(60)
    const conta = ['Appuntamenti', 'Fatture'].includes(titolo) && righe.length ? ` (${righe.length})` : ''
    scrivi(titolo + conta, MARGINE, 13, grassetto)
    y -= 8
    pagina.drawLine({ start: { x: MARGINE, y }, end: { x: LARGHEZZA - MARGINE, y }, thickness: 0.75, color: LINEA })
    y -= 17
    if (righe.length === 0) {
      scrivi('Nessun dato in archivio.', MARGINE, CORPO, normale, TENUE)
      y -= INTERLINEA
    }
    for (const [etichetta, valore] of righe) {
      const x = etichetta ? COLONNA : MARGINE
      const testo = aCapo(valore, normale, CORPO, LARGHEZZA - MARGINE - x)
      const nome = etichetta ? aCapo(etichetta, normale, CORPO, COLONNA - MARGINE - 10) : []
      for (let i = 0; i < Math.max(testo.length, nome.length); i++) {
        // Una voce non comincia con una riga sola in fondo alla pagina
        spazio(i === 0 ? Math.min(testo.length, 3) * INTERLINEA : INTERLINEA)
        if (nome[i]) scrivi(nome[i], MARGINE, CORPO, normale, TENUE)
        if (testo[i]) scrivi(testo[i], x)
        y -= INTERLINEA
      }
      y -= 4
    }
    y -= 16
  }

  const pagine = doc.getPages()
  pagine.forEach((p, i) => {
    const t = `Pagina ${i + 1} di ${pagine.length}`
    p.drawText(t, { x: LARGHEZZA - MARGINE - normale.widthOfTextAtSize(t, 9), y: 40, size: 9, font: normale, color: TENUE })
  })
  return doc.save()
}

/** Il nome del file non contiene quello del paziente, che si leggerebbe dalla cartella. */
export async function creaFilePaziente(p: Patient, formato: FormatoExport) {
  const dati = raccogliDati(p)
  return {
    nome: `Dati_paziente_${oggiIso()}.${formato}`,
    tipo: formato === 'pdf' ? 'application/pdf' : 'application/json',
    contenuto: formato === 'pdf' ? await creaPdfPaziente(dati) : new TextEncoder().encode(JSON.stringify(dati, null, 2)),
  }
}
