/**
 * Resa grafica del PDF «Fatture emesse» e salvataggio su disco.
 *
 * Il report viene costruito nella finestra dell'app, fuori dallo schermo e
 * dentro uno Shadow DOM, così gli stili dell'app e quelli del modello non si
 * mescolano. Solo durante la stampa prende il posto dell'interfaccia: il PDF lo
 * scrive WebView2 (`stampa_pdf`), con testo selezionabile e senza rete.
 */

import { iconaBlue } from '../assets/logos'
import { isTauri } from './documentService'
import { calcolaTotali, COLONNE, conta, dataItaliana, euro, impagina, LARGHEZZE, percentuale, periodo } from './esportaFatture'
import type { DatiReport, RigaReport } from './esportaFatture'

const ID = 'report-fatture'

/** Stili del documento: `@page` non ha effetto dentro uno Shadow DOM. */
const CSS_DOCUMENTO = `
#${ID}{position:absolute;left:-10000px;top:0;visibility:hidden}
@page{size:A4 landscape;margin:0}
@media print{
 html,body{height:auto!important;overflow:visible!important;background:#fff!important}
 body>*:not(#${ID}){display:none!important}
 #${ID}{position:static;visibility:visible}
}`

const CSS = `
:host{all:initial;
 --ink:#101d31;--text:#344356;--muted:#58687a;--line:#e1e6eb;--teal:#0d9488;--green:#147547;--amber:#915606}
*{box-sizing:border-box}
#report{color:var(--ink);font:14px/1.35 "Segoe UI",Arial,sans-serif;
 font-variant-numeric:tabular-nums;print-color-adjust:exact;-webkit-print-color-adjust:exact}
h1,h2,p{margin:0}
svg,img{display:block;flex:none}
.sheet{width:297mm;height:209.8mm;background:white;padding:32px 46px 25px;
 display:flex;flex-direction:column;break-after:page}
.sheet:last-child{break-after:auto}
.flex,.brand,.scope,.date,.status,.summary-head,.stat,.amounts,.performance,.type{display:flex;align-items:center}
.flex,.summary-head{justify-content:space-between}
.top{border-bottom:1px solid var(--line);padding-bottom:15px}
.brand{font-size:21px;color:#2e7bce;font-weight:700;letter-spacing:-.7px;gap:10px}
.brand img{width:39px;height:39px;object-fit:contain}
.owner{text-align:right;font-size:14px;font-weight:600;max-width:60%;overflow-wrap:anywhere}
.owner small{display:block;color:var(--muted);font-size:12px;font-weight:400;margin-top:1px}
.owner small:first-letter{text-transform:uppercase}
.heading{padding:18px 0 19px}
h1{font-size:30px;font-weight:700;letter-spacing:-.95px;line-height:1.26}
.scope{gap:15px;font-size:14px;font-weight:600;color:var(--text)}
.date{gap:8px}
.date svg,h2 svg{color:var(--teal)}
.count{border-left:1px solid #d6dee4;padding-left:15px}
.filters{color:var(--muted);font-size:12px;margin:-8px 0 16px;overflow-wrap:anywhere}
.table-box{border:1px solid #dce3e9;border-radius:12px;overflow:hidden}
table{width:100%;border-spacing:0;border-collapse:separate;table-layout:fixed;text-align:left}
th{height:36px;font-size:11.5px;background:#f4f6f8;text-transform:uppercase;letter-spacing:.28px;
 font-weight:600;color:#526174;white-space:nowrap}
td,th{padding:3px 5px}
td:first-child,th:first-child{padding-left:16px}
td:last-child,th:last-child{text-align:right;padding-right:16px}
td{height:36px;border-top:1px solid #e8ecf0;font-size:13px;color:var(--text);overflow-wrap:anywhere}
td:first-child,td:last-child{color:var(--ink);font-weight:600;font-size:13.5px}
td:first-child small{display:block;font-size:10.5px;line-height:1.1;color:var(--amber)}
td:last-child{white-space:nowrap}
td:nth-child(4),td:nth-child(5){font-family:Consolas,"Courier New",monospace;font-size:12.4px;color:#48576a}
td:nth-child(3){color:#1c2a3c;font-size:13.5px}
td.empty{text-align:center;height:90px;font-weight:400;color:var(--muted);white-space:normal}
.type{gap:6px;color:#536274;font-size:12.5px}
.type.digital{color:#2267b6}
.status{width:fit-content;gap:6px;font-size:12px;padding:2px 9px 3px;border-radius:16px;
 font-weight:600;white-space:nowrap;background:#e3f8ec;color:var(--green)}
.status:before{content:"";border-radius:50%;height:6px;width:6px;background:#1a9d60}
.status.pending{color:var(--amber);background:#fff3d4}
.status.pending:before{background:#e8a21d}
.summary{padding-bottom:20px}
.summary-head{margin-bottom:12px}
h2{font-size:18px;letter-spacing:-.35px;display:flex;align-items:center;gap:8px;font-weight:700}
h2 small{font-size:12.5px;font-weight:400;letter-spacing:0;color:var(--muted)}
.performance{gap:11px;font-size:12.5px;color:var(--muted)}
.performance strong{font-weight:700;color:#0c796f}
.track{width:144px;height:7px;border-radius:4px;background:#f6cb70;overflow:hidden}
.track i{display:block;height:100%;background:var(--teal)}
.amounts{gap:12px}
.stat{border:1px solid var(--line);flex:1;min-width:0;padding:14px 13px;gap:11px;border-radius:12px;height:90px}
.stat:first-child{background:#effbf9;border-color:#b6e7df}
.tile{display:grid;place-items:center;flex:none;width:40px;height:40px;border-radius:10px;color:#087e75;background:#d3f5ee}
.stamp .tile{color:#2267b6;background:#e6f0fb}
.open .tile{color:#af6b0e;background:#fff3d8}
.file .tile{color:#526174;background:#eef1f4}
.label{font-size:13px;color:#445367;font-weight:500;white-space:nowrap}
.label small{font-size:12px;color:#5a697a;font-weight:400}
.value{font-size:24px;line-height:1.22;font-weight:700;letter-spacing:-.5px;margin-top:3px;white-space:nowrap}
.stat:first-child .value{color:#0a766e}
footer{margin-top:auto;border-top:1px solid var(--line);color:var(--muted);padding-top:12px;
 font-size:11.7px;display:flex;justify-content:space-between}
footer b{font-weight:600;color:#35445a}
.main{flex:none}
.continued{padding-top:12px;font-size:12px;text-align:right;color:var(--muted)}
`

const DISEGNI = {
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18"/>',
  file: '<path d="M6 3h8l5 5v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM14 3v6h5M9 13h6m-6 4h5"/>',
  digital: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v3m-4 0h8"/>',
  paid: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  open: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chart: '<path d="M3 3v18h18M8 16v-5m5 5V5m5 11V9"/>',
  stamp: '<path d="M5 21h14M6 17h12v-1a3 3 0 0 0-3-3h-1.5l.7-5a2.25 2.25 0 1 0-4.4 0l.7 5H9a3 3 0 0 0-3 3Z"/>',
}

const icona = (nome: keyof typeof DISEGNI, lato = 18) =>
  `<svg aria-hidden="true" width="${lato}" height="${lato}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${DISEGNI[nome]}</svg>`

const ESCAPE: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
/** Ogni testo che arriva dall'archivio passa da qui prima di entrare nell'HTML. */
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ESCAPE[c])

function riepilogo(righe: RigaReport[]): string {
  const t = calcolaTotali(righe)
  const voce = (nome: keyof typeof DISEGNI, titolo: string, v: { fatture: number; centesimi: number }) =>
    `<div class="stat ${nome}"><div class="tile">${icona(nome, 23)}</div>
 <div><div class="label">${titolo} <small>· ${conta(v.fatture)}</small></div><div class="value">${euro(v.centesimi)}</div></div></div>`
  const quota =
    t.quota === null
      ? ''
      : `<div class="performance"><div class="track"><i style="width:${t.quota}%"></i></div>
 <span><strong>${percentuale(t.quota)}</strong> incassato</span></div>`
  return `<section class="summary"><div class="summary-head">
 <h2>${icona('chart', 20)}Riepilogo <small>Importi senza bolli</small></h2>${quota}</div>
 <div class="amounts">${voce('paid', 'Guadagnato', t.guadagnato)}${voce('stamp', 'Bolli', t.bolli)}${voce('open', 'Da incassare', t.daIncassare)}${voce('file', 'Fatturato', t.fatturato)}</div></section>`
}

function riga(f: RigaReport): HTMLTableRowElement {
  const elettronica = f.tipo === 'elettronica'
  const tr = document.createElement('tr')
  tr.innerHTML = `<td>${esc(f.numero)}${f.bozza ? '<small>Bozza</small>' : ''}</td><td>${dataItaliana(f.data)}</td>
 <td>${esc(f.paziente || '—')}</td><td>${esc(f.cf || '—')}</td><td>${esc(f.bollo || '—')}</td>
 <td><span class="type ${elettronica ? 'digital' : ''}">${icona(elettronica ? 'digital' : 'file', 15)}${elettronica ? 'Elettronica' : 'Cartacea'}</span></td>
 <td><span class="status ${f.stato === 'pagata' ? '' : 'pending'}">${f.stato === 'pagata' ? 'Pagata' : 'In attesa'}</span></td>
 <td>${euro(f.centesimi)}</td>`
  return tr
}

function pagina(d: DatiReport, radice: HTMLElement) {
  const foglio = document.createElement('article')
  foglio.className = 'sheet'
  foglio.innerHTML = `<div class="main">
 <header class="top flex"><div class="brand"><img src="${iconaBlue}" alt="">MyMedicalFlow</div>
 <div class="owner">${esc(d.professionista)}<small>${esc(d.ruolo)}</small></div></header>
 <div class="heading flex"><h1>Fatture emesse</h1><div class="scope"><span class="date">${icona('calendar')}${periodo(d)}</span>
 <span class="count">${conta(d.fatture.length)}</span></div></div>
 ${d.filtri ? `<p class="filters">Filtri applicati · ${esc(d.filtri)}</p>` : ''}
 <div class="table-box"><table aria-label="Fatture emesse"><colgroup>${LARGHEZZE.map((l) => `<col style="width:${l}%">`).join('')}</colgroup>
 <thead><tr>${COLONNE.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody></tbody></table></div></div>
 <footer><span>Esportato il ${dataItaliana(d.esportatoIl)}</span>${d.censurato ? '<span>Dati personali censurati</span>' : ''}<span class="numero"></span></footer>`
  radice.append(foglio)
  const trova = <T extends HTMLElement>(s: string) => foglio.querySelector<T>(s)!
  return {
    foglio,
    main: trova('.main'),
    tabella: trova('.table-box'),
    corpo: trova('tbody'),
    piede: trova('footer'),
    numero: trova('.numero'),
  }
}

const altezza = (el: Element) => el.getBoundingClientRect().height

/** Riduce il carattere degli importi molto lunghi finché entrano nello spazio. */
function adattaImporti(radice: HTMLElement) {
  for (const el of radice.querySelectorAll<HTMLElement>('.value,td:last-child:not(.empty)')) {
    const stat = el.closest('.stat')
    const spazio = stat ? stat.clientWidth - 77 : el.clientWidth
    let corpo = parseFloat(getComputedStyle(el).fontSize)
    while (el.scrollWidth > spazio && corpo > 11) el.style.fontSize = `${(corpo -= 0.5)}px`
    if (el.scrollWidth > spazio + 1) throw new Error('Un importo è troppo lungo per il formato di stampa.')
  }
}

async function componi(d: DatiReport, radice: HTMLElement): Promise<void> {
  const righe = d.fatture.map(riga)
  if (righe.length === 0) {
    const vuota = document.createElement('tr')
    vuota.innerHTML = '<td colspan="8" class="empty">Nessuna fattura corrisponde ai filtri selezionati.</td>'
    righe.push(vuota)
  }

  const prima = pagina(d, radice)
  // Le misure valgono solo con logo e caratteri già pronti
  await prima.foglio.querySelector('img')!.decode()
  await document.fonts.ready

  // 57 = margini interni del foglio, 15 = respiro sopra il piè di pagina
  const spazio = () => altezza(prima.foglio) - 57 - altezza(prima.piede) - altezza(prima.main) - 15
  const spazioAltre = spazio()
  prima.tabella.insertAdjacentHTML('beforebegin', riepilogo(d.fatture))
  const spazioPrima = spazio()

  prima.corpo.replaceChildren(...righe)
  const altezze = righe.map(altezza)

  const pagine = impagina(altezze, spazioPrima, spazioAltre)
  pagine.forEach(([inizio, fine], i) => {
    const p = i === 0 ? prima : pagina(d, radice)
    p.corpo.replaceChildren(...righe.slice(inizio, fine))
    if (i < pagine.length - 1) {
      p.main.insertAdjacentHTML(
        'beforeend',
        `<p class="continued">Fatture ${inizio + 1}–${fine} di ${righe.length} · Segue a pagina ${i + 2}</p>`,
      )
    }
    p.numero.innerHTML = `Pagina <b>${i + 1}</b> di <b>${pagine.length}</b>`
  })

  adattaImporti(radice)
}

/** Costruisce il report nella finestra e restituisce la funzione che lo toglie. */
export async function montaReport(d: DatiReport): Promise<() => void> {
  document.getElementById(ID)?.remove()
  const stile = document.createElement('style')
  stile.textContent = CSS_DOCUMENTO
  const ospite = document.createElement('div')
  ospite.id = ID
  ospite.setAttribute('aria-hidden', 'true')
  const ombra = ospite.attachShadow({ mode: 'open' })
  ombra.innerHTML = `<style>${CSS}</style><main id="report"></main>`
  const smonta = () => {
    ospite.remove()
    stile.remove()
  }
  document.head.append(stile)
  document.body.append(ospite)
  try {
    await componi(d, ombra.getElementById('report')!)
    return smonta
  } catch (e) {
    smonta()
    throw e
  }
}

/**
 * Crea il PDF nel percorso scelto dall'utente e lo apre. Restituisce il
 * percorso, oppure null se l'utente annulla il salvataggio.
 */
export async function esportaPdf(d: DatiReport, nomeFile: string, cartella?: string): Promise<string | null> {
  const smonta = await montaReport(d)
  try {
    if (!isTauri()) {
      // Solo sviluppo nel browser: la stampa di sistema al posto di WebView2
      window.print()
      return nomeFile
    }
    const { save } = await import('@tauri-apps/plugin-dialog')
    const percorso = await save({
      title: 'Salva le fatture in PDF',
      defaultPath: cartella ? `${cartella.replace(/[\\/]+$/, '')}\\${nomeFile}` : nomeFile,
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    })
    if (!percorso) return null
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke('stampa_pdf', { percorso })
    return percorso
  } finally {
    smonta()
  }
}
