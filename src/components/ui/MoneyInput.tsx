import { formatMoneyInput, sanitizeMoneyInput } from '../../lib/money'

interface MoneyInputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  required?: boolean
  ariaLabel?: string
}

/**
 * Campo de valor em reais com centavos.
 *
 * É texto com teclado decimal (não type="number"): no celular brasileiro
 * o teclado mostra a vírgula, e o type="number" recusava/apagava os
 * centavos digitados com vírgula. Aqui "10,50" e "10.50" entram,
 * e ao sair do campo o valor fica sempre com os centavos: "10,50".
 */
export function MoneyInput({
  value,
  onChange,
  placeholder,
  className,
  required,
  ariaLabel,
}: MoneyInputProps) {
  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      required={required}
      placeholder={placeholder}
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(sanitizeMoneyInput(e.target.value))}
      onBlur={() => {
        const formatted = formatMoneyInput(value)
        if (formatted && formatted !== value) onChange(formatted)
      }}
      className={className}
    />
  )
}
