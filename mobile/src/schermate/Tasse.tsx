import { TassePage, type Finestra } from '@desktop/features/tasse/TassePage'
import { useFatturaStore } from '@desktop/stores/fatturaStore'
import { useTasseStore } from '@desktop/stores/tasseStore'
import { Pagina } from '../componenti/Pagina'
import { suCambioDati } from '../dati/archivio'
import { apri, chiudi, useNavigazione } from '../navigazione'

/** La pagina del PC legge da due store: si riallineano a ogni modifica, anche arrivata dal cloud. */
suCambioDati(() => {
  useTasseStore.getState().carica()
  useFatturaStore.getState().loadInvoices()
})

/**
 * La stessa sezione Tasse del PC. Le finestre passano dalla cronologia, così
 * "indietro" chiude quella aperta e non l'intera pagina.
 */
export function Tasse() {
  const finestra = useNavigazione((s) => finestraInCima(s.pila))
  const imposta = (f: Finestra | null) => {
    if (f) apri({ tipo: 'finestra-tasse', finestra: f })
    else if (finestraInCima(useNavigazione.getState().pila)) chiudi()
  }
  return (
    <Pagina titolo="Tasse">
      <div className="px-4 pt-2 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <TassePage finestre={[finestra, imposta]} />
      </div>
    </Pagina>
  )
}

function finestraInCima(pila: ReturnType<typeof useNavigazione.getState>['pila']): Finestra | null {
  const cima = pila[pila.length - 1]
  return cima?.tipo === 'finestra-tasse' ? cima.finestra : null
}
