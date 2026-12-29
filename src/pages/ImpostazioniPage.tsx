import { useState, useEffect, useRef } from 'react'
import { clsx } from 'clsx'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Schede } from '../components/ui/Schede'
import { RigaProfiloFiscale } from '../features/tasse/ProfiloFiscaleCard'
import { RigaImpostazione } from '../features/impostazioni/RigaImpostazione'
import { ServiziCard } from '../features/impostazioni/ServiziCard'
import { BloccoCard } from '../features/blocco/BloccoCard'
import { CopieCard } from '../features/backup/CopieCard'
import { RigaAggiornamenti } from '../features/updater/RigaAggiornamenti'
import { SincronizzazioneCard } from '../features/sincronizzazione/SincronizzazioneCard'
import { useImpostazioniStore } from '../stores/impostazioniStore'
import type { ImpostazioniApp, TemplateFattura } from '../types'
import { isTauri, pickDirectory } from '../lib/documentService'
import { Sun, Moon, Check, FileText, Trash2, Folder, X, AlertTriangle } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { ENTRATA, Espandibile, SchedaFissa } from '../components/ui/Movimento'

interface Feedback {
  testo: string
  tipo: 'success' | 'error'
}

type Scheda = 'studio' | 'sicurezza' | 'telefono' | 'app'

const SCHEDE: { id: Scheda; nome: string }[] = [
  { id: 'studio', nome: 'Studio' },
  { id: 'sicurezza', nome: 'Sicurezza e copie' },
  { id: 'telefono', nome: 'Telefono' },
  { id: 'app', nome: 'App' },
]

const TEMI = [
  { valore: 'light', nome: 'Chiaro', icona: Sun },
  { valore: 'dark', nome: 'Scuro', icona: Moon },
] as const

export function ImpostazioniPage() {
  const { impostazioni, salvaImpostazioni, applicaTema } = useImpostazioniStore()
  const [form, setForm] = useState<ImpostazioniApp>(impostazioni)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const timerFeedback = useRef<number | null>(null)
  const fileModello = useRef<HTMLInputElement>(null)
  const [scheda, setScheda] = useState<Scheda>('studio')
  // Nel browser di sviluppo la sincronizzazione non c'è
  const schede = isTauri() ? SCHEDE : SCHEDE.filter((s) => s.id !== 'telefono')

  // Evita di aggiornare lo stato dopo lo smontaggio della pagina
  useEffect(() => {
    return () => {
      if (timerFeedback.current !== null) window.clearTimeout(timerFeedback.current)
    }
  }, [])

  // Sincronizza il form se le impostazioni vengono aggiornate esternamente
  useEffect(() => {
    setForm(impostazioni)
  }, [impostazioni])

  function handleTema(tema: 'light' | 'dark') {
    const aggiornate = { ...form, tema }
    setForm(aggiornate)
    salvaImpostazioni(aggiornate)
    applicaTema(tema)
  }

  function handleTemplateFattura(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    // Senza, ricaricare lo stesso file dopo averlo corretto non farebbe nulla
    e.target.value = ''
    if (!file) return

    const reader = new FileReader()
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string
      // Rimuove il prefisso "data:...;base64," per salvare solo il contenuto
      const base64 = dataUrl.split(',')[1] ?? ''
      const template: TemplateFattura = {
        nomeFile: file.name,
        dimensione: file.size,
        dataCaricamento: new Date().toISOString(),
        mimeType: file.type || 'application/octet-stream',
        contenuto: base64,
      }
      const aggiornate = { ...form, templateFattura: template }
      setForm(aggiornate)
      salvaImpostazioni(aggiornate)
      showFeedback()
    }
    reader.readAsDataURL(file)
  }

  function handleRimuoviTemplate() {
    const aggiornate = { ...form, templateFattura: undefined }
    setForm(aggiornate)
    salvaImpostazioni(aggiornate)
  }

  async function handleSfogliaCartella() {
    const dir = await pickDirectory()
    if (dir !== null) {
      const aggiornate = { ...form, cartellaSalvataggio: dir }
      setForm(aggiornate)
      salvaImpostazioni(aggiornate)
      showFeedback()
    }
  }

  function handleRimuoviCartella() {
    const aggiornate = { ...form, cartellaSalvataggio: undefined }
    setForm(aggiornate)
    salvaImpostazioni(aggiornate)
  }

  function showFeedback(
    testo = 'Impostazioni salvate.',
    tipo: 'success' | 'error' = 'success',
  ) {
    setFeedback({ testo, tipo })
    if (timerFeedback.current !== null) window.clearTimeout(timerFeedback.current)
    timerFeedback.current = window.setTimeout(() => setFeedback(null), 5000)
  }

  function formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  const { templateFattura, cartellaSalvataggio } = form

  return (
    <div className="space-y-6">
      <div>
        <p className="text-gray-500 dark:text-gray-400 text-sm font-medium uppercase tracking-wide">
          Impostazioni
        </p>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
          Impostazioni app
        </h2>
      </div>

      <Schede
        etichetta="Sezioni delle impostazioni"
        schede={schede}
        attiva={scheda}
        onScegli={setScheda}
      />

      {/* Resta in vista anche scorrendo: si salva da ogni punto della pagina */}
      <AnimatePresence initial={false}>
        {feedback && (
          <Espandibile key="aperto" stacco={24} className="sticky top-4 z-20">
            <div className="rounded-xl bg-white dark:bg-gray-900" role="status">
              <div
                className={clsx(
                  'border rounded-xl px-4 py-3 flex items-start gap-2 text-sm',
                  feedback.tipo === 'success'
                    ? 'bg-teal-50 dark:bg-teal-900/20 border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-400'
                    : 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-600 dark:text-red-400',
                )}
              >
                {feedback.tipo === 'success' ? (
                  <Check size={16} className="flex-shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
                )}
                <span className="min-w-0 break-words">{feedback.testo}</span>
              </div>
            </div>
          </Espandibile>
        )}
      </AnimatePresence>

      <SchedaFissa attiva={scheda === 'studio'} className="space-y-6">
        <ServiziCard onFeedback={showFeedback} />

        <Card>
          <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Fatture e fisco</h3>
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            <RigaImpostazione
              icona={<FileText size={18} />}
              titolo="Modello Word delle fatture"
              valore={
                templateFattura
                  ? `${templateFattura.nomeFile} · ${formatFileSize(templateFattura.dimensione)}, caricato il ${new Date(templateFattura.dataCaricamento).toLocaleDateString('it-IT')}`
                  : 'Nessun modello: senza, le fatture non si possono generare.'
              }
            >
              <input
                ref={fileModello}
                type="file"
                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="hidden"
                onChange={handleTemplateFattura}
              />
              <Button
                variant={templateFattura ? 'secondary' : 'primary'}
                size="sm"
                onClick={() => fileModello.current?.click()}
              >
                {templateFattura ? 'Cambia' : 'Carica .docx'}
              </Button>
              {templateFattura && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleRimuoviTemplate}
                  title="Rimuovi il modello"
                  className="text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                >
                  <Trash2 size={16} />
                </Button>
              )}
            </RigaImpostazione>

            <RigaImpostazione
              icona={<Folder size={18} />}
              titolo="Cartella delle fatture"
              valore={cartellaSalvataggio ?? 'Download, la cartella predefinita del PC'}
            >
              <Button variant="secondary" size="sm" onClick={handleSfogliaCartella}>
                {cartellaSalvataggio ? 'Cambia' : 'Scegli'}
              </Button>
              {cartellaSalvataggio && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleRimuoviCartella}
                  title="Torna alla cartella predefinita"
                >
                  <X size={16} />
                </Button>
              )}
            </RigaImpostazione>

            <RigaProfiloFiscale />
          </div>
        </Card>
      </SchedaFissa>

      <SchedaFissa attiva={scheda === 'sicurezza'} className="space-y-6">
        <BloccoCard onFeedback={showFeedback} />
        <CopieCard onFeedback={showFeedback} />
      </SchedaFissa>

      <SchedaFissa attiva={scheda === 'telefono'} className="space-y-6">
        <SincronizzazioneCard onFeedback={showFeedback} />
      </SchedaFissa>

      <SchedaFissa attiva={scheda === 'app'} className="space-y-6">
        <Card>
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            <RigaImpostazione
              icona={form.tema === 'dark' ? <Moon size={18} /> : <Sun size={18} />}
              titolo="Aspetto"
              valore="Tema chiaro o scuro, su questo PC."
            >
              <div className="flex items-center gap-0.5 rounded-xl border border-gray-200 p-0.5 dark:border-gray-700">
                {TEMI.map(({ valore, nome, icona: Icona }) => (
                  <button
                    key={valore}
                    type="button"
                    onClick={() => handleTema(valore)}
                    aria-pressed={form.tema === valore}
                    className={clsx(
                      'relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                      form.tema === valore
                        ? 'text-teal-700 dark:text-teal-400'
                        : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200',
                    )}
                  >
                    {form.tema === valore && (
                      <motion.span
                        layoutId="tema-attivo"
                        transition={ENTRATA}
                        className="absolute inset-0 rounded-lg bg-teal-50 dark:bg-teal-900/30"
                      />
                    )}
                    <Icona size={15} className="relative" />
                    <span className="relative">{nome}</span>
                  </button>
                ))}
              </div>
            </RigaImpostazione>

            <RigaAggiornamenti />
          </div>
        </Card>
      </SchedaFissa>
    </div>
  )
}
