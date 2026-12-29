import { useState } from 'react'
import type { ReactNode } from 'react'
import { clsx } from 'clsx'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { aggiungiF24, aliquoteInps, annoDi, datiAnno, giaRegistrato, leggiImporto, vociF24 } from '../../lib/calcoloTasse'
import type { VoceF24 } from '../../lib/calcoloTasse'
import { oggiIso } from '../../lib/esportaFatture'
import { useTasseStore } from '../../stores/tasseStore'
import type { AliquoteInps, AnnoFiscale, DatiForfettario, Occupazione, ProfiloFiscale, Regime } from '../../types/tasse'
import { ModaleTasse } from './ModaleTasse'
import type { Modifica } from './ModaleTasse'
import { importo, MESI, NON_VALIDO, Nota, percento, Riga, Righe } from './parti'
import { Cambio } from '../../components/ui/Movimento'

type SiNo = 'si' | 'no'

/** Vuoto = senza risposta: nessuna scelta si dà per scontata. */
interface Modulo {
  aperturaPiva: string
  regime: Regime | ''
  inquadramento: ProfiloFiscale['inquadramento'] | ''
  occupazione: Occupazione | ''
  ral: 'entro' | 'oltre' | ''
  redditiPrecedenti: DatiForfettario['redditiPrecedenti'] | ''
  cessazione: SiNo | ''
  compensiPrecedenti: 'entro' | 'oltre' | ''
  prevalenza: DatiForfettario['prevalenza'] | ''
  prosecuzione: SiNo | ''
  requisiti: SiNo | ''
  mesiCoperti: number[] | null
  accontiInps: DatiForfettario['accontiInps'] | ''
  accontiImposta: DatiForfettario['accontiImposta'] | ''
}
type Errori = Partial<Record<keyof Modulo, string>>
type PerVoce<T> = Partial<Record<VoceF24['id'], T>>

const etichettaVoce = (v: VoceF24) =>
  `${v.causale === 'saldo' ? 'Saldo' : 'Acconti'} ${v.ente === 'inps' ? 'INPS' : 'imposta'} ${v.annoRiferimento}`

const siNo = (v: boolean | undefined): SiNo | '' => (v === undefined ? '' : v ? 'si' : 'no')

/** Un anno nuovo riprende quello prima; uno precedente a tutti, solo i dati stabili. */
function moduloIniziale(anno: number, profilo: ProfiloFiscale | null, anni: AnnoFiscale[]): Modulo {
  const proprio = datiAnno(anno, anni)
  const vicino = proprio ?? [...anni].sort((a, b) => Number(b.id) - Number(a.id))[0]
  const f = proprio?.forfettario
  // Con il solo ordinario queste domande non sono mai state poste
  const stabili = anni.some((a) => a.forfettario) ? profilo : null
  return {
    aperturaPiva: profilo?.aperturaPiva ?? '',
    regime: vicino?.regime ?? '',
    inquadramento: stabili?.inquadramento ?? '',
    occupazione: vicino?.occupazione ?? '',
    ral: vicino?.ral ?? '',
    redditiPrecedenti: f?.redditiPrecedenti ?? '',
    cessazione: f?.redditiPrecedenti === 'oltre' ? siNo(f.cessazioneVerificata) : '',
    compensiPrecedenti: f && f.compensiPrecedenti !== 'non_applicabile' ? f.compensiPrecedenti : '',
    prevalenza: f?.prevalenza ?? '',
    prosecuzione: siNo(stabili?.prosecuzione),
    requisiti: stabili?.prosecuzione ? '' : siNo(stabili?.requisitiAgevolata),
    mesiCoperti: f?.mesiCoperti ?? null,
    accontiInps: f?.accontiInps ?? 'uguale',
    accontiImposta: vicino?.forfettario?.accontiImposta ?? '50_50',
  }
}

/** Configurazione e modifica del profilo fiscale, dalla sezione Tasse e dalle Impostazioni. */
export function ProfiloFiscaleModal({ anno, onClose }: { anno: number; onClose: () => void }) {
  const { dati } = useTasseStore()
  const [m, setM] = useState<Modulo>(() => moduloIniziale(anno, dati.profilo, dati.anni))
  const [errori, setErrori] = useState<Errori>({})
  const [passo, setPasso] = useState<1 | 2 | 3>(1)
  const [pagati, setPagati] = useState<PerVoce<string>>({})
  const [erroriPagati, setErroriPagati] = useState<PerVoce<string>>({})

  const aliquote = aliquoteInps(anno, dati.anni)
  const forfettario = m.regime === 'forfettario'
  const primoAnno = !!m.aperturaPiva && annoDi(m.aperturaPiva) === anno
  const primoMese = primoAnno ? Number(m.aperturaPiva.slice(5, 7)) : 1
  // Nel primo anno di attività non c'è ancora nulla da pagare
  const registrati = vociF24(anno).map((voce) => ({ voce, centesimi: giaRegistrato(dati.versamenti, anno, voce) }))
  const chiediPagati = !primoAnno && registrati.some((r) => r.centesimi === 0)
  const passi = chiediPagati ? 3 : 2

  function imposta<K extends keyof Modulo>(campo: K, valore: Modulo[K]) {
    setM((prec) => ({ ...prec, [campo]: valore }))
    setErrori((prec) => ({ ...prec, [campo]: undefined }))
  }

  /** Segna le risposte mancanti; true se non ne manca nessuna. */
  function completo(campi: (keyof Modulo)[]): boolean {
    const mancanti: Errori = {}
    for (const c of campi) if (m[c] === '' || m[c] === null) mancanti[c] = 'Serve una risposta.'
    if (campi.includes('aperturaPiva') && m.aperturaPiva > oggiIso()) mancanti.aperturaPiva = 'La data non può essere nel futuro.'
    setErrori(mancanti)
    return Object.keys(mancanti).length === 0
  }

  function prepara(): Modifica | null {
    if (passo === 1) {
      const campi: (keyof Modulo)[] = ['aperturaPiva', 'regime', 'occupazione']
      if (forfettario) campi.push('inquadramento')
      if (m.occupazione === 'dipendente') campi.push('ral')
      if (!completo(campi)) return null
      if (forfettario) {
        setPasso(2)
        return null
      }
    } else if (passo === 2) {
      const campi: (keyof Modulo)[] = ['redditiPrecedenti', 'prevalenza', 'prosecuzione', 'mesiCoperti', 'accontiInps', 'accontiImposta']
      if (m.redditiPrecedenti === 'oltre') campi.push('cessazione')
      if (!primoAnno) campi.push('compensiPrecedenti')
      if (m.prosecuzione === 'no') campi.push('requisiti')
      if (!completo(campi)) return null
      if (chiediPagati) {
        setPasso(3)
        return null
      }
    }

    const importi: PerVoce<number> = {}
    if (passo === 3) {
      const nonValidi: PerVoce<string> = {}
      for (const { voce } of registrati) {
        const centesimi = leggiImporto(pagati[voce.id] ?? '')
        if (centesimi === null) nonValidi[voce.id] = NON_VALIDO
        else importi[voce.id] = centesimi
      }
      setErroriPagati(nonValidi)
      if (Object.keys(nonValidi).length > 0) return null
    }

    return (d) => {
      const esistente = d.anni.find((a) => a.id === String(anno))
      const nuovo: AnnoFiscale = {
        spese: {},
        incassiEsterni: 0,
        accantonato: 0,
        ...esistente,
        id: String(anno),
        regime: m.regime as Regime,
        occupazione: m.occupazione as Occupazione,
        ral: m.occupazione === 'dipendente' ? (m.ral as 'entro' | 'oltre') : undefined,
        forfettario: forfettario
          ? {
              redditiPrecedenti: m.redditiPrecedenti as DatiForfettario['redditiPrecedenti'],
              cessazioneVerificata: m.redditiPrecedenti === 'oltre' && m.cessazione === 'si',
              compensiPrecedenti: primoAnno ? 'non_applicabile' : (m.compensiPrecedenti as 'entro' | 'oltre'),
              prevalenza: m.prevalenza as DatiForfettario['prevalenza'],
              mesiCoperti: [...(m.mesiCoperti ?? [])].sort((a, b) => a - b),
              accontiInps: m.accontiInps as DatiForfettario['accontiInps'],
              accontiImposta: m.accontiImposta as DatiForfettario['accontiImposta'],
            }
          : undefined,
      }
      return {
        ...d,
        profilo: {
          aperturaPiva: m.aperturaPiva,
          inquadramento: m.inquadramento || 'gestione_separata',
          prosecuzione: m.prosecuzione === 'si',
          requisitiAgevolata: m.prosecuzione === 'no' && m.requisiti === 'si',
        },
        anni: [...d.anni.filter((a) => a.id !== nuovo.id), nuovo].sort((a, b) => Number(a.id) - Number(b.id)),
        versamenti: aggiungiF24(d.versamenti, anno, importi, oggiIso(), () => crypto.randomUUID()),
      }
    }
  }

  const ordinale = m.aperturaPiva ? anno - annoDi(m.aperturaPiva) + 1 : 0

  return (
    <ModaleTasse
      titolo={
        passo === 1
          ? 'Configura il profilo fiscale'
          : passo === 2
            ? `Verifica i dati del ${anno}`
            : `Pagamenti già fatti nel ${anno}`
      }
      descrizione={
        passo === 1
          ? `Anno ${anno}${forfettario ? ` · Passaggio 1 di ${passi}` : ''}. Si imposta una volta e si modifica anche dalle Impostazioni.`
          : `Passaggio ${passo} di ${passi}${ordinale > 0 ? ` · ${ordinale}° anno di attività` : ''}.`
      }
      etichettaSalva={(passo === 1 && forfettario) || (passo === 2 && chiediPagati) ? 'Continua' : 'Salva profilo'}
      prepara={prepara}
      onIndietro={passo === 1 ? undefined : () => setPasso(passo === 3 ? 2 : 1)}
      onClose={onClose}
    >
      <Cambio key={passo} x={passo === 1 ? 0 : 16} className="space-y-4">
        {passo === 1 ? (
          <>
            <Input
              label="Quando hai aperto la partita IVA?"
              type="date"
              value={m.aperturaPiva}
              onChange={(e) => imposta('aperturaPiva', e.target.value)}
              error={errori.aperturaPiva}
            />
            <Select
              label="Quale regime fiscale applichi?"
              value={m.regime}
              onChange={(e) => imposta('regime', e.target.value as Regime)}
              error={errori.regime}
              options={[
                { value: 'forfettario', label: 'Forfettario' },
                { value: 'ordinario', label: 'Ordinario' },
              ]}
            />
            {m.regime === 'ordinario' && (
              <Nota>
                Nel regime ordinario vedi solo incassi e spese: IRPEF, addizionali, IVA e detrazioni richiedono altri dati e
                restano al commercialista.
              </Nota>
            )}
            {forfettario && (
              <Select
                label="Previdenza e codice attività"
                value={m.inquadramento}
                onChange={(e) => imposta('inquadramento', e.target.value as ProfiloFiscale['inquadramento'])}
                error={errori.inquadramento}
                options={[
                  { value: 'gestione_separata', label: 'Gestione Separata INPS, coefficiente 78%' },
                  { value: 'altro', label: 'Altra cassa o altro coefficiente' },
                ]}
              />
            )}
            <Select
              label="Hai un altro lavoro o una pensione?"
              value={m.occupazione}
              onChange={(e) => imposta('occupazione', e.target.value as Occupazione)}
              error={errori.occupazione}
              options={[
                { value: 'solo_piva', label: 'No, solo partita IVA' },
                { value: 'dipendente', label: 'Sì, dipendente e partita IVA' },
                { value: 'pensionato', label: 'Pensione e partita IVA' },
                { value: 'altra_copertura', label: 'Altra previdenza obbligatoria' },
              ]}
            />
            {m.occupazione === 'dipendente' && (
              <>
                <Select
                  label="A quanto ammonta la tua RAL?"
                  value={m.ral}
                  onChange={(e) => imposta('ral', e.target.value as 'entro' | 'oltre')}
                  error={errori.ral}
                  options={[
                    { value: 'entro', label: 'Fino a 35.000 € inclusi' },
                    { value: 'oltre', label: 'Oltre 35.000 €' },
                  ]}
                />
                <Nota>
                  La RAL è solo indicativa. Per il limite del forfettario conta il reddito fiscale da lavoro dipendente e
                  assimilato dell'anno precedente.
                </Nota>
              </>
            )}
          </>
        ) : passo === 3 ? (
          <>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Scrivi quanto hai già pagato con gli F24 nel {anno}, senza sanzioni e interessi. Lascia vuoto ciò che non hai
              ancora pagato.
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {registrati
                .filter((r) => r.centesimi === 0)
                .map(({ voce }) => (
                  <Input
                    key={voce.id}
                    label={`${etichettaVoce(voce)} (€)`}
                    inputMode="decimal"
                    placeholder="0,00"
                    value={pagati[voce.id] ?? ''}
                    onChange={(e) => {
                      setPagati((p) => ({ ...p, [voce.id]: e.target.value }))
                      setErroriPagati((p) => ({ ...p, [voce.id]: undefined }))
                    }}
                    error={erroriPagati[voce.id]}
                  />
                ))}
            </div>
            {registrati.some((r) => r.centesimi > 0) && (
              <Righe>
                {registrati
                  .filter((r) => r.centesimi > 0)
                  .map(({ voce, centesimi }) => (
                    <Riga key={voce.id} voce={`${etichettaVoce(voce)}, già registrato`}>
                      {importo(centesimi)}
                    </Riga>
                  ))}
              </Righe>
            )}
            <Nota>
              I contributi INPS pagati nell'anno riducono l'imposta e gli acconti riducono i saldi: se mancano, la stima è più
              alta del dovuto. Per gli acconti somma le due rate. Li ritrovi in Versamenti, dove puoi correggere importi e
              date.
            </Nota>
          </>
        ) : (
          <>
            <Select
              label={`Redditi fiscali da lavoro, pensione e assimilati del ${anno - 1}`}
              value={m.redditiPrecedenti}
              onChange={(e) => imposta('redditiPrecedenti', e.target.value as 'entro' | 'oltre')}
              error={errori.redditiPrecedenti}
              options={[
                { value: 'entro', label: 'Nessuno, o fino a 35.000 € inclusi' },
                { value: 'oltre', label: 'Oltre 35.000 €' },
              ]}
            />
            <p className="-mt-2 text-xs text-gray-500 dark:text-gray-400">Somma gli importi di tutte le CU.</p>
            {m.redditiPrecedenti === 'oltre' && (
              <Select
                label={`Il rapporto di lavoro è finito entro il ${anno - 1}?`}
                value={m.cessazione}
                onChange={(e) => imposta('cessazione', e.target.value as SiNo)}
                error={errori.cessazione}
                options={[
                  { value: 'si', label: 'Sì, senza nuovi lavori, pensioni o altri rapporti' },
                  { value: 'no', label: 'No, o non ancora verificato' },
                ]}
              />
            )}
            {!primoAnno && (
              <Select
                label={`Compensi P.IVA ${anno - 1} ragguagliati ad anno`}
                value={m.compensiPrecedenti}
                onChange={(e) => imposta('compensiPrecedenti', e.target.value as 'entro' | 'oltre')}
                error={errori.compensiPrecedenti}
                options={[
                  { value: 'entro', label: 'Fino a 85.000 €' },
                  { value: 'oltre', label: 'Oltre 85.000 €' },
                ]}
              />
            )}
            <Select
              label="Lavori soprattutto per datori, ex datori o soggetti collegati?"
              value={m.prevalenza}
              onChange={(e) => imposta('prevalenza', e.target.value as DatiForfettario['prevalenza'])}
              error={errori.prevalenza}
              options={[
                { value: 'nessuna', label: 'No, nessuna prevalenza' },
                { value: 'eccezione', label: "Sì, ma con un'eccezione verificata" },
                { value: 'anno_precedente', label: `Sì, nel ${anno - 1}: può escludere il ${anno}` },
                { value: 'anno_corrente', label: `Sì, nel ${anno}: può escludere il ${anno + 1}` },
              ]}
            />
            <p className="-mt-2 text-xs text-gray-500 dark:text-gray-400">
              Contano i datori attuali e quelli dei due anni precedenti.
            </p>
            <Select
              label="Continui un'attività che svolgevi già come dipendente o autonomo?"
              value={m.prosecuzione}
              onChange={(e) => imposta('prosecuzione', e.target.value as SiNo)}
              error={errori.prosecuzione}
              options={[
                { value: 'no', label: 'No' },
                { value: 'si', label: 'Sì, è una mera prosecuzione' },
              ]}
            />
            {m.prosecuzione === 'no' && (
              <Select
                label="Requisiti per l'aliquota agevolata"
                value={m.requisiti}
                onChange={(e) => imposta('requisiti', e.target.value as SiNo)}
                error={errori.requisiti}
                options={[
                  { value: 'si', label: '5% · tutti i requisiti verificati' },
                  { value: 'no', label: '15% · non spetta o non verificata' },
                ]}
              />
            )}
            <MesiCoperti
              anno={anno}
              primoMese={primoMese}
              aliquote={aliquote}
              valore={m.mesiCoperti}
              onCambia={(v) => imposta('mesiCoperti', v)}
              errore={errori.mesiCoperti}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label={`Acconti INPS ${anno + 1}`}
                value={m.accontiInps}
                onChange={(e) => imposta('accontiInps', e.target.value as DatiForfettario['accontiInps'])}
                error={errori.accontiInps}
                options={[
                  { value: 'uguale', label: `Come nel ${anno}` },
                  { value: 'ridotta', label: aliquote ? `Tutto al ${percento(aliquote.ridotta)}` : 'Tutto ad aliquota ridotta' },
                  { value: 'piena', label: aliquote ? `Tutto al ${percento(aliquote.piena)}` : 'Tutto ad aliquota piena' },
                ]}
              />
              <Select
                label={`Acconti imposta ${anno + 1}`}
                value={m.accontiImposta}
                onChange={(e) => imposta('accontiImposta', e.target.value as DatiForfettario['accontiImposta'])}
                error={errori.accontiImposta}
                options={[
                  { value: '50_50', label: '50% + 50%' },
                  { value: '40_60', label: '40% + 60%' },
                ]}
              />
            </div>
            <Nota>Sono verifiche parziali: conferma regime, 5% e acconti con il commercialista.</Nota>
          </>
        )}
      </Cambio>
    </ModaleTasse>
  )
}

function MesiCoperti({
  anno,
  primoMese,
  aliquote,
  valore,
  onCambia,
  errore,
}: {
  anno: number
  primoMese: number
  aliquote: AliquoteInps | undefined
  valore: number[] | null
  onCambia: (mesi: number[]) => void
  errore?: string
}) {
  const attivi = MESI.map((_, i) => i + 1).filter((mese) => mese >= primoMese)
  const scelti = (valore ?? []).filter((mese) => mese >= primoMese)
  const scorciatoia = (testo: ReactNode, mesi: number[], attiva: boolean) => (
    <button
      type="button"
      aria-pressed={attiva}
      onClick={() => onCambia(mesi)}
      className={clsx(
        'rounded-lg px-2 py-1 text-xs font-medium transition-colors max-sm:py-2.5',
        attiva ? 'bg-teal-600 text-white' : 'text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-900/20',
      )}
    >
      {testo}
    </button>
  )
  return (
    <fieldset>
      <legend className="label">Mesi del {anno} con altra previdenza obbligatoria o pensione</legend>
      <div className="grid grid-cols-6 gap-1.5">
        {MESI.map((nome, i) => {
          const mese = i + 1
          const scelto = scelti.includes(mese)
          return (
            <button
              key={nome}
              type="button"
              disabled={mese < primoMese}
              aria-pressed={scelto}
              onClick={() => onCambia(scelto ? scelti.filter((x) => x !== mese) : [...scelti, mese])}
              className={clsx(
                'rounded-lg border py-1.5 text-sm transition-colors max-sm:py-2.5 disabled:cursor-not-allowed disabled:opacity-40',
                scelto
                  ? 'border-teal-500 bg-teal-50 dark:bg-teal-900/30 font-medium text-teal-700 dark:text-teal-300'
                  : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800',
              )}
            >
              {nome}
            </button>
          )
        })}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {scorciatoia('Tutti', attivi, valore !== null && scelti.length === attivi.length)}
        {scorciatoia('Nessuno', [], valore !== null && scelti.length === 0)}
        <span className={clsx('text-xs', errore ? 'text-red-500' : 'text-gray-500 dark:text-gray-400')}>
          {errore
            ? 'Scegli i mesi, oppure «Nessuno».'
            : aliquote && `Contributi al ${percento(aliquote.ridotta)} nei mesi coperti, al ${percento(aliquote.piena)} negli altri.`}
        </span>
      </div>
    </fieldset>
  )
}
