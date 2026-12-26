/**
 * Valores em reais com centavos, no formato brasileiro.
 *
 * Aceita o que a pessoa realmente digita no celular ou no computador:
 * "10,50", "10.50", "1.234,56", "1,234.56", "1234" e "0,99".
 * Todo valor que sai daqui já está arredondado para centavos (2 casas),
 * para soma de gastos não virar 10,499999 nem perder o centavo.
 */

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100
  return Object.is(rounded, -0) ? 0 : rounded
}

export function parseMoneyInput(
  value: string | number | null | undefined
): number | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'number') {
    return Number.isFinite(value) ? roundMoney(value) : null
  }

  const cleaned = value.replace(/R\$/gi, '').replace(/\s+/g, '').trim()
  if (!cleaned || !/^-?[\d.,]+$/.test(cleaned)) return null

  const negative = cleaned.startsWith('-')
  const digits = negative ? cleaned.slice(1) : cleaned
  if (!/\d/.test(digits)) return null

  const lastComma = digits.lastIndexOf(',')
  const lastDot = digits.lastIndexOf('.')
  let normalized: string

  if (lastComma >= 0 && lastDot >= 0) {
    // Os dois separadores: o último é o dos centavos.
    // "1.234,56" (BR) e "1,234.56" (US) viram 1234.56.
    if (lastComma > lastDot) {
      normalized = digits.replace(/\./g, '').replace(',', '.')
    } else {
      normalized = digits.replace(/,/g, '')
    }
  } else if (lastComma >= 0) {
    // Só vírgula: é o separador dos centavos. "10,5" e "10,50".
    normalized = digits.replace(/,/g, (match, offset: number) =>
      offset === lastComma ? '.' : ''
    )
  } else if (lastDot >= 0) {
    // Só ponto: separador dos centavos ("10.50"), exceto quando são
    // vários pontos de milhar ("1.234.567").
    const parts = digits.split('.')
    normalized =
      parts.length > 2 ? parts.join('') : digits
  } else {
    normalized = digits
  }

  const parsed = Number(normalized)
  if (!Number.isFinite(parsed)) return null
  return roundMoney(negative ? -parsed : parsed)
}

/** "1.234,56" — para mostrar dentro do campo, sem o R$. */
export function formatMoneyInput(
  value: string | number | null | undefined
): string {
  const parsed = parseMoneyInput(value)
  if (parsed === null) return ''
  return parsed.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

/** "R$ 1.234,56" — para mostrar fora do campo. */
export function formatBRL(value: string | number | null | undefined): string {
  const parsed = parseMoneyInput(value) ?? 0
  return parsed.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

/**
 * Limpa o que foi digitado sem travar a digitação no meio:
 * mantém "10,", "10,5" e "1.234,5" enquanto a pessoa ainda está
 * escrevendo, e nunca deixa passar de 2 casas de centavos.
 */
export function sanitizeMoneyInput(raw: string): string {
  const cleaned = raw.replace(/[^\d.,]/g, '')
  if (!cleaned) return ''

  const commaIndex = cleaned.indexOf(',')
  if (commaIndex >= 0) {
    const integerPart = cleaned.slice(0, commaIndex)
    const cents = cleaned
      .slice(commaIndex + 1)
      .replace(/[.,]/g, '')
      .slice(0, 2)
    const hasSeparator = cleaned.length > commaIndex
    return hasSeparator ? `${integerPart},${cents}` : integerPart
  }

  const dotIndex = cleaned.indexOf('.')
  if (dotIndex >= 0) {
    const integerPart = cleaned.slice(0, dotIndex)
    const cents = cleaned
      .slice(dotIndex + 1)
      .replace(/[.,]/g, '')
      .slice(0, 2)
    return `${integerPart}.${cents}`
  }

  return cleaned
}
