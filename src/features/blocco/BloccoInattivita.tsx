import { useEffect, useRef } from 'react'
import { useBloccoStore } from '../../stores/bloccoStore'
import { SchermataBlocco } from './SchermataBlocco'

const ATTIVITA = ['pointermove', 'pointerdown', 'wheel', 'keydown'] as const

/**
 * Blocca l'app dopo i minuti scelti senza mouse né tastiera. Le pagine restano
 * montate sotto: chi stava compilando una scheda la ritrova com'era.
 */
export function BloccoInattivita() {
  const { attivo, bloccata, minuti, blocca, carica } = useBloccoStore()

  useEffect(() => {
    if (!attivo || bloccata) return
    let ultima = Date.now()
    const scaduto = () => Date.now() - ultima >= minuti * 60_000
    // Al risveglio del PC il primo movimento può arrivare prima del controllo:
    // va contato il tempo passato, non azzerato.
    const segna = () => {
      if (scaduto()) blocca()
      else ultima = Date.now()
    }
    const timer = setInterval(() => scaduto() && blocca(), 5000)
    ATTIVITA.forEach((e) => window.addEventListener(e, segna, { capture: true, passive: true }))
    return () => {
      clearInterval(timer)
      ATTIVITA.forEach((e) => window.removeEventListener(e, segna, { capture: true }))
    }
  }, [attivo, bloccata, minuti, blocca])

  return bloccata ? <Copertura onSbloccata={carica} /> : null
}

/** `showModal` mette la schermata sopra a tutto e rende inerte il resto. */
function Copertura({ onSbloccata }: { onSbloccata: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    // I tasti non devono arrivare alle finestre rimaste sotto: Esc le chiuderebbe
    // e qui chiuderebbe la schermata di blocco.
    function suTasto(e: KeyboardEvent) {
      if (e.key === 'Escape') e.preventDefault()
      if (e.key === 'Escape' || !dialog?.contains(e.target as Node)) e.stopPropagation()
    }
    window.addEventListener('keydown', suTasto, true)
    return () => window.removeEventListener('keydown', suTasto, true)
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label="App bloccata"
      onCancel={(e) => e.preventDefault()}
      onClose={() => ref.current?.showModal()}
      className="fixed inset-0 m-0 h-full w-full max-h-none max-w-none border-0 p-0"
    >
      <SchermataBlocco onSbloccata={onSbloccata} />
    </dialog>
  )
}
