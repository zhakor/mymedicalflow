import { describe, expect, it } from 'vitest'
import PizZip from 'pizzip'
import { nomeWord, wordConOpposizione, wordDaAggiornare } from './wordFatturaService'
import { TESTO_OPPOSIZIONE, buildTemplateData, generateDocument } from './documentService'
import type { Invoice } from '../types/fattura'

const fattura = (numero: string, fileName?: string, tipo: Invoice['invoiceType'] = 'cartacea'): Invoice => ({
  id: 'f1',
  invoiceNumber: numero,
  patientFiscalCode: 'RSSMRA80A01H501U',
  patientFirstName: 'Mario',
  patientLastName: 'Rossi',
  description: 'Seduta',
  amount: 50,
  stampDuty: 0,
  status: 'in_attesa',
  issueDate: '2026-11-26',
  invoiceType: tipo,
  createdAt: '2026-11-26T10:00:00.000Z',
  updatedAt: '2026-11-26T10:00:00.000Z',
  generatedFile: fileName ? { fileName, fileBase64: '', generatedAt: '', mimeType: '' } : undefined,
})

describe('Word della fattura quando il numero cambia', () => {
  it('il nome è lo stesso su PC e telefono', () => {
    expect(nomeWord(fattura('12/2026'))).toBe('Fattura_12-2026_Rossi.docx')
  })

  it('va rigenerato solo se il numero nel nome non è più quello della fattura', () => {
    expect(wordDaAggiornare(fattura('5/2026', 'Fattura_5-2026_Rossi.docx'))).toBe(false)
    // Bozza 5/2026 numerata 6/2026, o rinumerata dopo la fattura del telefono
    expect(wordDaAggiornare(fattura('6/2026', 'Fattura_5-2026_Rossi.docx'))).toBe(true)
    // 1/2026 non deve sembrare l'inizio di 12/2026
    expect(wordDaAggiornare(fattura('12/2026', 'Fattura_1-2026_Rossi.docx'))).toBe(true)
  })

  it('senza Word, o per una fattura elettronica (PDF allegato), non si genera nulla', () => {
    expect(wordDaAggiornare(fattura('6/2026'))).toBe(false)
    expect(wordDaAggiornare(fattura('6/2026', 'preventivo.pdf', 'elettronica'))).toBe(false)
  })
})

it('sul Word va la data di emissione, non il giorno in cui si genera né quello del pagamento', () => {
  const f = { ...fattura('5/2026'), issueDate: '2026-03-01', dataPagamento: '2026-04-15' }
  expect(buildTemplateData(f).data_odierna).toBe('01 marzo 2026')
})

it('in [nome_cognome] vanno solo nome e cognome, anche con il trattino nel cognome: il codice fiscale ha il suo segnaposto', () => {
  const dati = buildTemplateData({ ...fattura('5/2026'), patientLastName: 'Rossi-Bianchi' })
  expect(dati.nome_cognome).toBe('Mario Rossi-Bianchi')
  expect(dati.cod_fiscale).toBe('RSSMRA80A01H501U')
})

describe("Opposizione all'invio al Sistema TS sul Word", () => {
  const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  const PAGINA = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>'
  const p = (testo: string) => `<w:p><w:r><w:t>${testo}</w:t></w:r></w:p>`

  /** Modello minimo, che finisce con la tabella delle prestazioni. */
  function modello(corpo = `${p('Fattura [numero_fattura] del [data_odierna] è di [nome_cognome]')}<w:tbl><w:tr><w:tc>${p('[desc]')}</w:tc></w:tr></w:tbl>`) {
    const zip = new PizZip()
    zip.file('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${DOCX}.main+xml"/></Types>`)
    zip.file('word/document.xml', `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${corpo}${PAGINA}</w:body></w:document>`)
    return zip.generate({ type: 'base64' })
  }
  const testo = (base64: string) => new PizZip(base64, { base64: true }).file('word/document.xml')!.asText()
  const volte = (xml: string) => xml.split(TESTO_OPPOSIZIONE).length - 1

  const conTs = (opposizione: boolean): Invoice => ({
    ...fattura('5/2026'),
    sistemaTs: { dataPagamento: '2026-11-26', pagamentoTracciato: 'SI', tipoSpesa: 'SP', opposizione },
  })
  const genera = (f: Invoice) => generateDocument(modello(), buildTemplateData(f))
  const conWord = (f: Invoice, fileBase64 = genera(f)): Invoice => ({
    ...f,
    generatedFile: { fileName: 'Fattura_5-2026_Rossi.docx', fileBase64, generatedAt: '', mimeType: DOCX },
  })

  it('alla generazione la scrive solo se il paziente si oppone', () => {
    expect(volte(testo(genera(conTs(true))))).toBe(1)
    expect(volte(testo(genera(conTs(false))))).toBe(0)
    expect(volte(testo(genera(fattura('5/2026'))))).toBe(0)
  })

  it('va dopo la tabella e prima delle impostazioni di pagina', () => {
    expect(testo(genera(conTs(true)))).toMatch(/<\/w:tbl><w:p>(?:(?!<\/w:p>).)*si oppone.*<\/w:p><w:sectPr>/)
  })

  it('su un Word già fatto cambia solo quella frase, una volta sola, e si può togliere', () => {
    const f = conWord(conTs(false))
    const prima = testo(f.generatedFile!.fileBase64)
    const annotata = wordConOpposizione(f, true)!
    expect(volte(testo(annotata.fileBase64))).toBe(1)
    expect(annotata.fileName).toBe(f.generatedFile!.fileName)

    const dueVolte = wordConOpposizione({ ...f, generatedFile: annotata }, true)!
    expect(volte(testo(dueVolte.fileBase64))).toBe(1)
    // Accenti, data e numero restano identici
    expect(testo(wordConOpposizione({ ...f, generatedFile: dueVolte }, false)!.fileBase64)).toBe(prima)
  })

  it('senza Word, o con un PDF allegato, non fa nulla', () => {
    expect(wordConOpposizione(conTs(true), true)).toBeNull()
    const pdf = conWord(conTs(true), '')
    pdf.generatedFile!.mimeType = 'application/pdf'
    expect(wordConOpposizione(pdf, true)).toBeNull()
  })
})
