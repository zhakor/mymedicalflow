/**
 * Movimenti dell'app desktop, nello stesso linguaggio del telefono: pochi
 * gesti, nessun rimbalzo, uscite più brevi delle entrate. Durate e curve
 * stanno solo qui. Con "riduci animazioni" di Windows restano le dissolvenze.
 */
import { useIsPresent, motion, type HTMLMotionProps, type Transition, type Variants } from 'motion/react'
import { useLayoutEffect, useRef, type ReactNode } from 'react'

const CURVA_ENTRATA = [0.22, 1, 0.36, 1] as const
const CURVA_USCITA = [0.4, 0, 1, 1] as const

export const ENTRATA: Transition = { duration: 0.24, ease: CURVA_ENTRATA }
export const USCITA: Transition = { duration: 0.16, ease: CURVA_USCITA }
/** Per i percorsi lunghi: notifiche dal bordo, schermata iniziale, grafici. */
export const ENTRATA_AMPIA: Transition = { duration: 0.38, ease: CURVA_ENTRATA }
export const USCITA_AMPIA: Transition = { duration: 0.28, ease: CURVA_USCITA }

/** Ritardo tra un elemento e il successivo. */
const SCARTO = 0.05

/** Elemento di una pagina (le `Card`): sale quando la pagina entra, a scalare con gli altri. */
export const elemento: Variants = {
  fuori: { opacity: 0, y: 10 },
  dentro: { opacity: 1, y: 0, transition: ENTRATA },
}

/**
 * Contenuto che prende il posto di un altro: pagina, scheda, mese, passaggio.
 * Chi lo usa gli dà una `key` diversa a ogni cambio. Il vecchio contenuto se ne
 * va subito: farlo uscire con calma lascerebbe cliccabili dati già superati.
 */
export function Cambio({
  x = 0,
  y = 0,
  className,
  children,
}: {
  /** Da dove arriva, in pixel. */
  x?: number
  y?: number
  className?: string
  children: ReactNode
}) {
  return (
    <motion.div
      className={className}
      variants={{
        fuori: { opacity: 0, x, y },
        dentro: { opacity: 1, x: 0, y: 0, transition: { ...ENTRATA, staggerChildren: SCARTO } },
      }}
      initial="fuori"
      animate="dentro"
    >
      {children}
    </motion.div>
  )
}

/**
 * Scheda che resta montata anche quando non si vede: ciò che si stava scrivendo
 * e i lavori in corso (una copia, un collegamento) non si perdono cambiando scheda.
 */
export function SchedaFissa({ attiva, className, children }: { attiva: boolean; className?: string; children: ReactNode }) {
  return (
    <motion.div
      role="tabpanel"
      hidden={!attiva}
      className={className}
      variants={{
        fuori: { opacity: 0, transition: { duration: 0 } },
        dentro: { opacity: 1, transition: { ...ENTRATA, staggerChildren: SCARTO } },
      }}
      initial="fuori"
      animate={attiva ? 'dentro' : 'fuori'}
    >
      {children}
    </motion.div>
  )
}

/** Riga di tabella. Solo le prime entrano a scalare: le altre non fanno aspettare. */
export function RigaAnimata({ indice, ...props }: HTMLMotionProps<'tr'> & { indice: number }) {
  return (
    <motion.tr
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...ENTRATA, delay: Math.min(indice, 5) * SCARTO }}
      {...props}
    />
  )
}

/**
 * Messaggio o parte di modulo che compare spingendo in basso il resto, invece
 * di farlo saltare. Va dentro `AnimatePresence`. `stacco` è il margine sopra,
 * in pixel, quando lo dà il contenitore (`space-y-6` = 24).
 */
export function Espandibile({ stacco = 0, className, children }: { stacco?: number; className?: string; children: ReactNode }) {
  const chiuso = { opacity: 0, height: 0, marginTop: 0 }
  return (
    <motion.div
      ref={useInerteInUscita<HTMLDivElement>()}
      className={className}
      initial={chiuso}
      animate={{ opacity: 1, height: 'auto', marginTop: stacco }}
      exit={{ ...chiuso, transition: USCITA }}
      transition={ENTRATA}
      // Taglia ciò che non ci sta ancora, ma non l'anello del campo attivo, che esce di 2 px
      style={{ overflow: 'clip', overflowClipMargin: 4 }}
    >
      {children}
    </motion.div>
  )
}

/**
 * Mentre esce, un elemento è ancora sulla pagina: senza questo un doppio clic
 * su "Salva" registrerebbe due volte.
 */
export function useInerteInUscita<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const presente = useIsPresent()
  useLayoutEffect(() => {
    if (ref.current) ref.current.inert = !presente
  }, [presente])
  return ref
}

const sfondo: Variants = {
  fuori: { opacity: 0 },
  dentro: { opacity: 1, transition: ENTRATA },
  uscita: { opacity: 0, transition: USCITA },
}

export const pannello: Variants = {
  fuori: { opacity: 0, scale: 0.97, y: 12 },
  dentro: { opacity: 1, scale: 1, y: 0, transition: ENTRATA },
  uscita: { opacity: 0, scale: 0.98, y: 6, transition: USCITA },
}

/**
 * Fondo di una finestra, con dentro il suo `Pannello`. Va dentro
 * `AnimatePresence`. In uscita resta a coprire la pagina: i clic di troppo si
 * fermano qui invece di finire su ciò che c'è sotto.
 */
export function Finestra(props: HTMLMotionProps<'div'>) {
  // Senza margine: lo spazio tra le sezioni della pagina la scosterebbe dal bordo in alto
  return <motion.div variants={sfondo} initial="fuori" animate="dentro" exit="uscita" style={{ margin: 0 }} {...props} />
}

export function Pannello(props: HTMLMotionProps<'div'>) {
  return <motion.div ref={useInerteInUscita<HTMLDivElement>()} variants={pannello} {...props} />
}
