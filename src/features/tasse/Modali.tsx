import { useState } from 'react'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { aliquoteInps, annoDi, datiAnno, leggiImporto } from '../../lib/calcoloTasse'
import { oggiIso } from '../../lib/esportaFatture'
import { useTasseStore } from '../../stores/tasseStore'
import { VOCI_SPESA } from '../../types/tasse'
import type { AliquoteInps, AnnoFiscale, Versamento, VoceSpesa } from '../../types/tasse'
import { ModaleTasse } from './ModaleTasse'
import type { Modifica } from './ModaleTasse'
import { NON_VALIDO, Nota, percento, perCampo } from './parti'

/** Modifica un anno, anche se finora seguiva quello prima, lasciando intatti gli altri. */
const aggiornaAnno = (anno: number, cambia: (a: AnnoFiscale) => AnnoFiscale): Modifica => (d) => {
  const attuale = datiAnno(anno, d.anni)
  if (!attuale) return d
  const altri = d.anni.filter((a) => a.id !== attuale.id)
  return { ...d, anni: [...altri, cambia(attuale)].sort((a, b) => Number(a.id) - Number(b.id)) }
}

export function SpeseModal({ anno, onClose }: { anno: AnnoFiscale; onClose: () => void }) {
  const voci = Object.keys(VOCI_SPESA) as VoceSpesa[]
  const [testi, setTesti] = useState(
    () => Object.fromEntries(voci.map((v) => [v, perCampo(anno.spese[v] ?? 0)])) as Record<VoceSpesa, string>,
  )
  const [errori, setErrori] = useState<Partial<Record<VoceSpesa, string>>>({})

  function prepara(): Modifica | null {
    const spese: AnnoFiscale['spese'] = {}
    const nuovi: typeof errori = {}
    for (const v of voci) {
      const centesimi = leggiImporto(testi[v])
      if (centesimi === null) nuovi[v] = NON_VALIDO
      else if (centesimi > 0) spese[v] = centesimi
    }
    setErrori(nuovi)
    if (Object.keys(nuovi).length > 0) return null
    return aggiornaAnno(Number(anno.id), (a) => ({ ...a, spese }))
  }

  return (
    <ModaleTasse titolo={`Spese professionali ${anno.id}`} prepara={prepara} onClose={onClose}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {voci.map((v) => (
          <Input
            key={v}
            label={`${VOCI_SPESA[v]} (€)`}
            inputMode="decimal"
            placeholder="0,00"
            value={testi[v]}
            onChange={(e) => setTesti((t) => ({ ...t, [v]: e.target.value }))}
            error={errori[v]}
          />
        ))}
      </div>
      <Nota>
        I bolli si contano da soli, dalle fatture. Nel forfettario le spese riducono il netto ma non le imposte: il
        coefficiente del 78% ne tiene già conto.
      </Nota>
    </ModaleTasse>
  )
}

export function IncassiEsterniModal({ anno, onClose }: { anno: AnnoFiscale; onClose: () => void }) {
  const [testo, setTesto] = useState(perCampo(anno.incassiEsterni))
  const [errore, setErrore] = useState<string>()

  function prepara(): Modifica | null {
    const incassiEsterni = leggiImporto(testo)
    if (incassiEsterni === null) {
      setErrore(NON_VALIDO)
      return null
    }
    return aggiornaAnno(Number(anno.id), (a) => ({ ...a, incassiEsterni }))
  }

  return (
    <ModaleTasse
      titolo={`Altri incassi ${anno.id}`}
      descrizione={`Compensi della partita IVA incassati nel ${anno.id} e non presenti fra le fatture dell'app.`}
      prepara={prepara}
      onClose={onClose}
    >
      <Input
        label="Totale incassato (€)"
        inputMode="decimal"
        placeholder="0,00"
        value={testo}
        onChange={(e) => {
          setTesto(e.target.value)
          setErrore(undefined)
        }}
        error={errore}
      />
      <Nota>
        Non inserire stipendi, giroconti o fatture che sono già nell'app: verrebbero contati due volte.
      </Nota>
    </ModaleTasse>
  )
}

const ALIQUOTE: Record<keyof AliquoteInps, string> = { ridotta: 'Mesi con altra previdenza (%)', piena: 'Altri mesi (%)' }

export function AliquoteModal({ anno, onClose }: { anno: AnnoFiscale; onClose: () => void }) {
  const { anni } = useTasseStore((s) => s.dati)
  const annoSolare = Number(anno.id)
  // Quelle che varrebbero senza una scelta dell'utente per quest'anno
  const [proposte] = useState(() => aliquoteInps(annoSolare, anni.filter((a) => a.id !== anno.id)))
  const [testi, setTesti] = useState(() => {
    const attuali = aliquoteInps(annoSolare, anni)
    return { ridotta: perCampo(attuali?.ridotta ?? 0), piena: perCampo(attuali?.piena ?? 0) }
  })
  const [errori, setErrori] = useState<Partial<Record<keyof AliquoteInps, string>>>({})
  const voci = Object.keys(ALIQUOTE) as (keyof AliquoteInps)[]

  function prepara(): Modifica | null {
    const nuovi: typeof errori = {}
    const scelte = { ridotta: 0, piena: 0 }
    for (const v of voci) {
      // «26,07» letto come importo dà 2607, cioè i decimillesimi
      const valore = testi[v].trim() === '' ? (proposte?.[v] ?? null) : leggiImporto(testi[v])
      if (!valore || valore > 100_00) nuovi[v] = 'Scrivi una percentuale, per esempio 26,07.'
      else scelte[v] = valore
    }
    setErrori(nuovi)
    if (Object.keys(nuovi).length > 0) return null
    const uguali = voci.every((v) => scelte[v] === proposte?.[v])
    return aggiornaAnno(annoSolare, (a) => ({ ...a, aliquoteInps: uguali ? undefined : scelte }))
  }

  return (
    <ModaleTasse
      titolo={`Aliquote INPS ${anno.id}`}
      descrizione="Gestione Separata. Cambiale solo se quelle dell'anno sono diverse."
      prepara={prepara}
      onClose={onClose}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {voci.map((v) => (
          <Input
            key={v}
            label={ALIQUOTE[v]}
            inputMode="decimal"
            value={testi[v]}
            onChange={(e) => {
              setTesti((t) => ({ ...t, [v]: e.target.value }))
              setErrori((x) => ({ ...x, [v]: undefined }))
            }}
            error={errori[v]}
          />
        ))}
      </div>
      <Nota>
        Se non le tocchi restano {proposte && `${percento(proposte.ridotta)} e ${percento(proposte.piena)}`}. Quelle che scrivi
        valgono anche per gli anni dopo, finché non le cambi o l'app non riceve quelle ufficiali.
      </Nota>
    </ModaleTasse>
  )
}

export function FondoModal({
  anno,
  quotaSuggerita,
  onClose,
}: {
  anno: AnnoFiscale
  quotaSuggerita: number
  onClose: () => void
}) {
  const [quota, setQuota] = useState(String(anno.quotaFondo ?? quotaSuggerita))
  const [testo, setTesto] = useState(perCampo(anno.accantonato))
  const [errori, setErrori] = useState<{ quota?: string; accantonato?: string }>({})

  function prepara(): Modifica | null {
    const accantonato = leggiImporto(testo)
    const quotaValida = /^\d{1,3}$/.test(quota.trim()) && Number(quota) <= 100
    setErrori({
      quota: quotaValida ? undefined : 'Scrivi un numero intero da 0 a 100.',
      accantonato: accantonato === null ? NON_VALIDO : undefined,
    })
    if (!quotaValida || accantonato === null) return null
    return aggiornaAnno(Number(anno.id), (a) => ({ ...a, quotaFondo: Number(quota), accantonato }))
  }

  return (
    <ModaleTasse
      titolo={`Fondo tasse ${anno.id}`}
      descrizione="Quanto metti da parte per imposte e contributi."
      prepara={prepara}
      onClose={onClose}
    >
      <Input
        label="Percentuale degli incassi (%)"
        inputMode="numeric"
        value={quota}
        onChange={(e) => setQuota(e.target.value)}
        error={errori.quota}
        hint="Indicativamente 25–28% con imposta al 5%, 33–36% al 15%."
      />
      <Input
        label="Già accantonato (€)"
        inputMode="decimal"
        placeholder="0,00"
        value={testo}
        onChange={(e) => setTesto(e.target.value)}
        error={errori.accantonato}
      />
      <Nota>
        Il fondo è un promemoria: non cambia netto e scadenze, e non garantisce di coprirle tutte. Nel primo anno saldo e
        acconti si sommano.
      </Nota>
    </ModaleTasse>
  )
}

export function VersamentoModal({
  anno,
  versamento,
  onClose,
}: {
  anno: number
  versamento: Versamento | null
  onClose: () => void
}) {
  const oggi = oggiIso()
  const [data, setData] = useState(versamento?.data ?? '')
  const [testo, setTesto] = useState(versamento ? perCampo(versamento.centesimi) : '')
  const [ente, setEnte] = useState<Versamento['ente'] | ''>(versamento?.ente ?? '')
  const [causale, setCausale] = useState<Versamento['causale'] | ''>(versamento?.causale ?? '')
  const [riferimento, setRiferimento] = useState(versamento ? String(versamento.annoRiferimento) : '')
  const [errori, setErrori] = useState<Partial<Record<'data' | 'importo' | 'ente' | 'causale' | 'riferimento', string>>>({})

  /** Di norma il saldo è dell'anno prima e l'acconto dell'anno in corso. */
  function scegliCausale(c: Versamento['causale'] | '') {
    setCausale(c)
    if (c) setRiferimento(String((data ? annoDi(data) : anno) - (c === 'saldo' ? 1 : 0)))
  }

  function prepara(): Modifica | null {
    const centesimi = leggiImporto(testo)
    const nuovi: typeof errori = {}
    if (!data || data < '2000-01-01') nuovi.data = 'Serve la data del pagamento.'
    else if (data > oggi) nuovi.data = 'Registra solo pagamenti già fatti.'
    if (!centesimi) nuovi.importo = NON_VALIDO
    if (!ente) nuovi.ente = 'Serve una risposta.'
    if (!causale) nuovi.causale = 'Serve una risposta.'
    if (!riferimento) nuovi.riferimento = 'Serve una risposta.'
    setErrori(nuovi)
    if (Object.keys(nuovi).length > 0 || !centesimi || !ente || !causale) return null
    const nuovo: Versamento = {
      id: versamento?.id ?? crypto.randomUUID(),
      data,
      centesimi,
      ente,
      causale,
      annoRiferimento: Number(riferimento),
    }
    return (d) => ({ ...d, versamenti: [...d.versamenti.filter((v) => v.id !== nuovo.id), nuovo] })
  }

  const corrente = annoDi(oggi)
  const anni = new Set([...Array.from({ length: 6 }, (_, i) => corrente - i), Number(riferimento) || corrente])

  return (
    <ModaleTasse
      titolo={versamento ? 'Modifica versamento' : 'Aggiungi versamento'}
      descrizione="Un F24 con più voci va registrato una voce alla volta, senza sanzioni e interessi."
      prepara={prepara}
      elimina={
        versamento ? (d) => ({ ...d, versamenti: d.versamenti.filter((v) => v.id !== versamento.id) }) : undefined
      }
      onClose={onClose}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="Data del pagamento" type="date" max={oggi} value={data} onChange={(e) => setData(e.target.value)} error={errori.data} />
        <Input
          label="Importo (€)"
          inputMode="decimal"
          placeholder="0,00"
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          error={errori.importo}
        />
        <Select
          label="A chi"
          value={ente}
          onChange={(e) => setEnte(e.target.value as Versamento['ente'])}
          error={errori.ente}
          options={[
            { value: 'imposta', label: 'Imposta sostitutiva' },
            { value: 'inps', label: 'INPS Gestione Separata' },
          ]}
        />
        <Select
          label="Causale"
          value={causale}
          onChange={(e) => scegliCausale(e.target.value as Versamento['causale'])}
          error={errori.causale}
          options={[
            { value: 'saldo', label: 'Saldo' },
            { value: 'acconto', label: 'Acconto' },
          ]}
        />
      </div>
      <Select
        label="Anno a cui si riferisce"
        value={riferimento}
        onChange={(e) => setRiferimento(e.target.value)}
        error={errori.riferimento}
        options={[...anni].sort((a, b) => b - a).map((a) => ({ value: String(a), label: String(a) }))}
      />
      <Nota>
        È l'anno di riferimento dell'F24, non quello del pagamento: a giugno 2026 si pagano il saldo 2025 e il primo
        acconto 2026.
      </Nota>
    </ModaleTasse>
  )
}
