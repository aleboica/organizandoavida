import { parseMoneyInput, roundMoney } from './money'

export interface CreditCard {
  id: string
  user_id: string
  name: string
  bank: string | null
  limit_total: number
  closing_day: number
  due_day: number
  spent_closed: number
  spent_open: number
  paid_amount: number
  is_active: boolean
  created_at?: string
}

export function clampDayToMonth(year: number, monthIndex: number, day: number): Date {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate()
  const safeDay = Math.max(1, Math.min(day, lastDay))
  return new Date(year, monthIndex, safeDay, 12, 0, 0, 0)
}

export function computeCardMetrics(card: CreditCard, now: Date = new Date()) {
  const y = now.getFullYear()
  const m = now.getMonth()
  const todayMid = new Date(y, m, now.getDate(), 12, 0, 0, 0)

  // Próxima data de fechamento (se já passou neste mês, avança para o próximo mês)
  let nextClosing = clampDayToMonth(y, m, card.closing_day)
  if (nextClosing < todayMid) {
    nextClosing = clampDayToMonth(y, m + 1, card.closing_day)
  }

  // Próxima data de vencimento / pagamento (sempre >= hoje; respeita virada de mês/ano)
  let nextDue = clampDayToMonth(y, m, card.due_day)
  if (nextDue < todayMid) {
    nextDue = clampDayToMonth(y, m + 1, card.due_day)
  }

  const limitTotal = parseMoneyInput(card.limit_total) ?? 0
  const spentClosed = parseMoneyInput(card.spent_closed) ?? 0
  const spentOpen = parseMoneyInput(card.spent_open) ?? 0
  const paidAmount = parseMoneyInput(card.paid_amount) ?? 0

  // Total utilizado real (fechamento NÃO zera o limite utilizado; somente pagamento reduz)
  // Contas em centavos: somar/subtrair valores com centavos sem erro de arredondamento.
  const totalUsed = Math.max(0, roundMoney(spentClosed + spentOpen - paidAmount))
  const availableLimit = roundMoney(limitTotal - totalUsed)
  const invoiceToPay = Math.max(0, roundMoney(spentClosed - paidAmount))

  const diffDays = Math.max(
    1,
    Math.ceil((nextDue.getTime() - todayMid.getTime()) / 86400000) + 1
  )
  const perDayUntilDue = availableLimit / diffDays

  return {
    limitTotal,
    spentClosed,
    spentOpen,
    paidAmount,
    totalUsed,
    availableLimit,
    invoiceToPay,
    nextClosing,
    nextDue,
    daysUntilDue: diffDays,
    perDayUntilDue,
  }
}
