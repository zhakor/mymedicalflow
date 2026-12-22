import { Input } from '../../components/ui/Input'

interface CampoPinProps {
  id: string
  label: string
  value: string
  onChange: (pin: string) => void
  error?: string
  autoFocus?: boolean
}

/** Solo cifre, coperte, senza che la finestra proponga di ricordarle. */
export function CampoPin({ onChange, ...props }: CampoPinProps) {
  return (
    <Input
      {...props}
      type="password"
      inputMode="numeric"
      autoComplete="off"
      maxLength={12}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
    />
  )
}
