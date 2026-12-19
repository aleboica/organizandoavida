import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Calculator, CheckCircle2, CreditCard as CreditCardIcon, FileSpreadsheet, Pencil, Plus, Power, Save, Trash2, Upload, X } from 'lucide-react'
import { DatePicker } from './ui/DatePicker'
import { computeCardMetrics, type CreditCard } from '../lib/creditCardCycle'
import { neon } from '../lib/neon'
import { useAuth } from '../contexts/AuthContext'

export interface BudgetTransaction {
  id?: string
  date: string
  description: string
  amount: number
  account_type: 'credit' | 'debit'
  category: string
  subcategory: string
}

export function BudgetModule() {
  const { user } = useAuth()

  // Calculadora de Limite Diário
  const [limitTotal, setLimitTotal] = useState<string>(() => localStorage.getItem('hub_budget_limit') || '3000')
  const [spentTotal, setSpentTotal] = useState<string>(() => localStorage.getItem('hub_budget_spent') || '0')
  const [quickSpend, setQuickSpend] = useState('')
  const [cycleEndDate, setCycleEndDate] = useState(() => {
    const now = new Date()
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0)
    return lastDay.toISOString().slice(0, 10)
  })

  // Meus Cartões (múltiplos cartões com fechamento e vencimento independentes)
  const [cards, setCards] = useState<CreditCard[]>([])
  const [selectedCardView, setSelectedCardView] = useState<'overview' | string>('overview')
  const [showInactiveCards, setShowInactiveCards] = useState(false)
  const [showCardModal, setShowCardModal] = useState(false)
  const [editingCardId, setEditingCardId] = useState<string | null>(null)
  const [cardName, setCardName] = useState('')
  const [cardBank, setCardBank] = useState('')
  const [cardLimit, setCardLimit] = useState('')
  const [cardClosingDay, setCardClosingDay] = useState('5')
  const [cardDueDay, setCardDueDay] = useState('16')
  const [cardSpentClosed, setCardSpentClosed] = useState('0')
  const [cardSpentOpen, setCardSpentOpen] = useState('0')
  const [cardQuickSpend, setCardQuickSpend] = useState('')
  const [cardQuickPay, setCardQuickPay] = useState('')
  const [savingCard, setSavingCard] = useState(false)

  const loadCards = useCallback(async () => {
    if (!user) return
    try {
      const res = await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'load_credit_cards', userId: user.id }),
      })
      const data = await res.json()
      if (res.ok && Array.isArray(data.rows)) {
        setCards(data.rows as CreditCard[])
      }
    } catch {
      // ignore
    }
  }, [user])

  useEffect(() => {
    loadCards()
  }, [loadCards])

  function openNewCardModal() {
    setEditingCardId(null)
    setCardName('')
    setCardBank('')
    setCardLimit(cards.length === 0 ? limitTotal : '5000')
    setCardClosingDay('5')
    setCardDueDay('16')
    setCardSpentClosed('0')
    setCardSpentOpen(cards.length === 0 ? spentTotal : '0')
    setShowCardModal(true)
  }

  function openEditCardModal(card: CreditCard) {
    setEditingCardId(card.id)
    setCardName(card.name)
    setCardBank(card.bank || '')
    setCardLimit(String(card.limit_total))
    setCardClosingDay(String(card.closing_day))
    setCardDueDay(String(card.due_day))
    setCardSpentClosed(String(card.spent_closed))
    setCardSpentOpen(String(card.spent_open))
    setShowCardModal(true)
  }

  async function handleSaveCard(e: FormEvent) {
    e.preventDefault()
    if (!user || !cardName.trim() || savingCard) return
    setSavingCard(true)
    try {
      const res = await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: editingCardId ? 'update_credit_card' : 'create_credit_card',
          userId: user.id,
          payload: {
            id: editingCardId || undefined,
            name: cardName.trim(),
            bank: cardBank.trim() || null,
            limit_total: Number(cardLimit) || 0,
            closing_day: Math.max(1, Math.min(31, Number(cardClosingDay) || 5)),
            due_day: Math.max(1, Math.min(31, Number(cardDueDay) || 16)),
            spent_closed: Number(cardSpentClosed) || 0,
            spent_open: Number(cardSpentOpen) || 0,
          },
        }),
      })
      const data = await res.json()
      if (res.ok && data.row) {
        await loadCards()
        setSelectedCardView(data.row.id)
        setShowCardModal(false)
      }
    } finally {
      setSavingCard(false)
    }
  }

  async function handleCardAddSpend(card: CreditCard, e: FormEvent) {
    e.preventDefault()
    if (!user) return
    const val = Number(cardQuickSpend.replace(',', '.'))
    if (isNaN(val) || val <= 0) return
    const nextOpen = Number(card.spent_open || 0) + val
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_credit_card',
        userId: user.id,
        payload: { id: card.id, spent_open: nextOpen },
      }),
    })
    if (res.ok) {
      setCardQuickSpend('')
      await loadCards()
    }
  }

  async function handleCardRegisterPayment(card: CreditCard, e: FormEvent) {
    e.preventDefault()
    if (!user) return
    const val = Number(cardQuickPay.replace(',', '.'))
    if (isNaN(val) || val <= 0) return
    const nextPaid = Number(card.paid_amount || 0) + val
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_credit_card',
        userId: user.id,
        payload: { id: card.id, paid_amount: nextPaid },
      }),
    })
    if (res.ok) {
      setCardQuickPay('')
      await loadCards()
    }
  }

  async function handleCloseCardCycle(card: CreditCard) {
    if (!user) return
    const nextClosed = Number(card.spent_closed || 0) + Number(card.spent_open || 0)
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_credit_card',
        userId: user.id,
        payload: { id: card.id, spent_closed: nextClosed, spent_open: 0 },
      }),
    })
    if (res.ok) await loadCards()
  }

  async function handleToggleCardActive(card: CreditCard) {
    if (!user) return
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_credit_card',
        userId: user.id,
        payload: { id: card.id, is_active: !card.is_active },
      }),
    })
    if (res.ok) {
      if (card.is_active && selectedCardView === card.id) setSelectedCardView('overview')
      await loadCards()
    }
  }

  const activeCards = useMemo(() => cards.filter((c) => c.is_active), [cards])
  const consolidatedCards = useMemo(() => {
    return activeCards.reduce(
      (acc, c) => {
        const m = computeCardMetrics(c)
        acc.limit += m.limitTotal
        acc.used += m.totalUsed
        acc.available += m.availableLimit
        acc.closedToPay += m.invoiceToPay
        return acc
      },
      { limit: 0, used: 0, available: 0, closedToPay: 0 }
    )
  }, [activeCards])

  // Lançamentos importados / salvos
  const [savedItems, setSavedItems] = useState<BudgetTransaction[]>([])
  const [draftItems, setDraftItems] = useState<BudgetTransaction[]>([])
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')

  const loadSaved = useCallback(async () => {
    if (!user) return
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'load_budget', userId: user.id }),
    })
    const data = await res.json()
    if (res.ok && data.rows) setSavedItems(data.rows as BudgetTransaction[])
  }, [user])

  useEffect(() => {
    loadSaved()
  }, [loadSaved])

  useEffect(() => {
    localStorage.setItem('hub_budget_limit', limitTotal)
    localStorage.setItem('hub_budget_spent', spentTotal)
  }, [limitTotal, spentTotal])

  const calc = useMemo(() => {
    const limit = Number(limitTotal) || 0
    const spent = Number(spentTotal) || 0
    const available = limit - spent
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const end = new Date(cycleEndDate + 'T12:00:00')
    const diffDays = Math.max(1, Math.ceil((end.getTime() - today.getTime()) / 86400000))
    const perDay = available / diffDays
    return { limit, spent, available, diffDays, perDay }
  }, [limitTotal, spentTotal, cycleEndDate])

  function handleAddQuickSpend(e: FormEvent) {
    e.preventDefault()
    const val = Number(quickSpend)
    if (!val || val <= 0) return
    setSpentTotal(String((Number(spentTotal) || 0) + val))
    setQuickSpend('')
  }

  async function handleImportFile(file: File) {
    setImporting(true)
    setImportError('')
    try {
      const isTextLike =
        file.name.endsWith('.csv') || file.type === 'text/csv' || file.type === 'text/plain'

      let payload: Record<string, string> = { tipo: 'fatura' }
      if (isTextLike) {
        payload.texto = await file.text()
      } else {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '')
          reader.onerror = reject
          reader.readAsDataURL(file)
        })
        payload.imageBase64 = base64
        payload.mimeType = file.type || 'application/pdf'
      }

      const res = await fetch('/api/extrair-documento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error('Falha ao ler arquivo.')
      const data = await res.json()
      const items: BudgetTransaction[] = (data.items || []).map((it: any) => ({
        date: it.date || new Date().toISOString().slice(0, 10),
        description: it.description || 'Lançamento',
        amount: Number(it.amount) || 0,
        account_type: it.account_type === 'debit' ? 'debit' : 'credit',
        category: it.category || 'Outros',
        subcategory: it.subcategory || 'Geral',
      }))
      setDraftItems(items)
    } catch {
      setImportError('Não foi possível extrair os lançamentos. Verifique o formato do arquivo.')
    } finally {
      setImporting(false)
    }
  }

  async function handleSaveDrafts() {
    if (!user || draftItems.length === 0) return
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'save_budget',
        userId: user.id,
        payload: { items: draftItems },
      }),
    })
    const data = await res.json()
    if (res.ok && data.rows) {
      setSavedItems((prev) => [...(data.rows as BudgetTransaction[]), ...prev])
      setDraftItems([])
    }
  }

  const displayList = draftItems.length > 0 ? draftItems : savedItems
  const categories = useMemo(
    () => Array.from(new Set(displayList.map((i) => i.category))).sort(),
    [displayList]
  )
  const filteredList = useMemo(
    () =>
      displayList.filter((i) => categoryFilter === 'all' || i.category === categoryFilter),
    [displayList, categoryFilter]
  )

  const fmt = (v: number) =>
    v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

  return (
    <div className="space-y-5">
      {/* 1. MEUS CARTÕES — Múltiplos Cartões, Fechamento e Vencimento */}
      <div className="chrome-panel rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <span className="chrome-pill-active flex h-8 w-8 items-center justify-center rounded-xl">
              <CreditCardIcon className="h-4 w-4 text-[#08090B]" strokeWidth={2.1} />
            </span>
            <div>
              <h3 className="text-sm font-extrabold tracking-tight text-[#F4F4F4]">
                Meus Cartões & Limite até o Vencimento
              </h3>
              <p className="text-[11px] text-[#B8BBC1]">
                Fechamento e vencimento independentes — o fechamento não zera seu controle de gastos
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {cards.some((c) => !c.is_active) && (
              <button
                type="button"
                onClick={() => setShowInactiveCards((v) => !v)}
                className="chrome-btn-secondary h-8 rounded-full px-3 text-[11px] font-semibold text-[#B8BBC1] cursor-pointer"
              >
                {showInactiveCards ? 'Ocultar inativos' : 'Ver inativos'}
              </button>
            )}
            <button
              type="button"
              onClick={openNewCardModal}
              className="chrome-pill-active inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-extrabold text-[#08090B] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Novo Cartão
            </button>
          </div>
        </div>

        {/* Alternador: Visão Geral vs Por Cartão */}
        {cards.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCardView('overview')}
              className={`h-8 rounded-full px-3.5 text-xs font-bold cursor-pointer transition-all ${
                selectedCardView === 'overview'
                  ? 'chrome-pill-active text-[#08090B]'
                  : 'chrome-btn-secondary text-[#B8BBC1]'
              }`}
            >
              Visão Geral ({activeCards.length})
            </button>
            {cards
              .filter((c) => showInactiveCards || c.is_active)
              .map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCardView(c.id)}
                  className={`h-8 rounded-full px-3.5 text-xs font-semibold cursor-pointer transition-all ${
                    selectedCardView === c.id
                      ? 'chrome-pill-active text-[#08090B]'
                      : 'chrome-btn-secondary text-[#E8E8E8]'
                  } ${!c.is_active ? 'opacity-55' : ''}`}
                >
                  {c.name}
                  {!c.is_active ? ' (Inativo)' : ''}
                </button>
              ))}
          </div>
        )}

        {cards.length === 0 ? (
          <div className="chrome-card rounded-xl p-5 text-center space-y-2.5">
            <p className="text-xs text-[#B8BBC1]">
              Cadastre seus cartões de crédito com dia de fechamento e dia de vencimento para acompanhar o saldo disponível e a média diária até o pagamento.
            </p>
            <button
              type="button"
              onClick={openNewCardModal}
              className="chrome-pill-active inline-flex h-8 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold text-[#08090B] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Cadastrar Primeiro Cartão
            </button>
          </div>
        ) : selectedCardView === 'overview' ? (
          <div className="space-y-3">
            <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
              <div className="chrome-card rounded-xl p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#B8BBC1]">
                  Limite Combinado
                </p>
                <p className="mt-1 text-lg font-extrabold tabular-nums text-[#F4F4F4]">
                  {fmt(consolidatedCards.limit)}
                </p>
              </div>
              <div className="chrome-card rounded-xl p-3.5" style={{ borderLeft: '3px solid #FF334F' }}>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#B8BBC1]">
                  Total Utilizado
                </p>
                <p className="mt-1 text-lg font-extrabold tabular-nums text-[#FF6B81]">
                  {fmt(consolidatedCards.used)}
                </p>
              </div>
              <div className="chrome-card rounded-xl p-3.5" style={{ borderLeft: '3px solid #00FF88' }}>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#B8BBC1]">
                  Saldo Disponível
                </p>
                <p
                  className={`mt-1 text-lg font-extrabold tabular-nums ${
                    consolidatedCards.available >= 0 ? 'text-[#00FF88]' : 'text-[#FF334F]'
                  }`}
                >
                  {fmt(consolidatedCards.available)}
                </p>
              </div>
              <div className="chrome-card rounded-xl p-3.5" style={{ borderLeft: '3px solid #FFE600' }}>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#B8BBC1]">
                  Faturas Fechadas
                </p>
                <p className="mt-1 text-lg font-extrabold tabular-nums text-[#FFE600]">
                  {fmt(consolidatedCards.closedToPay)}
                </p>
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {activeCards.map((c) => {
                const m = computeCardMetrics(c)
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCardView(c.id)}
                    className="chrome-card rounded-xl p-3.5 text-left hover:brightness-110 transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#F4F4F4]">{c.name}</span>
                      <span className="text-[11px] font-semibold text-[#B8BBC1] tabular-nums">
                        Fecha dia {c.closing_day} • Vence dia {c.due_day}
                      </span>
                    </div>
                    <div className="mt-2 flex items-baseline justify-between gap-2">
                      <span className="text-xs text-[#858991]">
                        Disponível: <strong className="text-[#00FF88]">{fmt(m.availableLimit)}</strong>
                      </span>
                      <span className="text-xs font-bold tabular-nums text-[#F4F4F4]">
                        {fmt(m.perDayUntilDue)} / dia
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
          (() => {
            const card = cards.find((c) => c.id === selectedCardView)
            if (!card) return null
            const m = computeCardMetrics(card)
            return (
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                  <div>
                    <h4 className="text-base font-extrabold text-[#F4F4F4]">
                      {card.name}
                      {card.bank ? ` • ${card.bank}` : ''}
                    </h4>
                    <p className="text-xs text-[#B8BBC1] tabular-nums">
                      Fechamento: dia {card.closing_day} ({m.nextClosing.toLocaleDateString('pt-BR')}) •
                      Vencimento: dia {card.due_day} ({m.nextDue.toLocaleDateString('pt-BR')})
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCloseCardCycle(card)}
                      className="chrome-btn-secondary h-8 rounded-full px-3 text-[11px] font-semibold text-[#FFE600] cursor-pointer"
                      title="Consolidar gastos abertos na fatura fechada sem zerar o limite"
                    >
                      Fechar ciclo
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditCardModal(card)}
                      className="chrome-btn-secondary inline-flex h-8 items-center gap-1 rounded-full px-3 text-[11px] font-semibold text-[#E8E8E8] cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" /> Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCardActive(card)}
                      className="chrome-btn-secondary inline-flex h-8 items-center gap-1 rounded-full px-3 text-[11px] font-semibold text-[#B8BBC1] cursor-pointer"
                      title="Desativar/Reativar preservando histórico"
                    >
                      <Power className="h-3 w-3" /> {card.is_active ? 'Desativar' : 'Reativar'}
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
                  <div className="chrome-card rounded-xl p-3">
                    <p className="text-[10px] font-semibold uppercase text-[#B8BBC1]">Limite Total</p>
                    <p className="mt-1 text-base font-extrabold tabular-nums text-[#F4F4F4]">
                      {fmt(m.limitTotal)}
                    </p>
                  </div>
                  <div className="chrome-card rounded-xl p-3" style={{ borderLeft: '3px solid #FFE600' }}>
                    <p className="text-[10px] font-semibold uppercase text-[#B8BBC1]">Fatura Fechada</p>
                    <p className="mt-1 text-base font-extrabold tabular-nums text-[#FFE600]">
                      {fmt(m.invoiceToPay)}
                    </p>
                  </div>
                  <div className="chrome-card rounded-xl p-3" style={{ borderLeft: '3px solid #FF334F' }}>
                    <p className="text-[10px] font-semibold uppercase text-[#B8BBC1]">Ciclo Atual (Aberto)</p>
                    <p className="mt-1 text-base font-extrabold tabular-nums text-[#FF6B81]">
                      {fmt(m.spentOpen)}
                    </p>
                  </div>
                  <div className="chrome-card rounded-xl p-3" style={{ borderLeft: '3px solid #00FF88' }}>
                    <p className="text-[10px] font-semibold uppercase text-[#B8BBC1]">Limite Disponível</p>
                    <p
                      className={`mt-1 text-base font-extrabold tabular-nums ${
                        m.availableLimit >= 0 ? 'text-[#00FF88]' : 'text-[#FF334F]'
                      }`}
                    >
                      {fmt(m.availableLimit)}
                    </p>
                  </div>
                </div>

                <div className="chrome-card rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase text-[#B8BBC1]">
                      Média disponível até o vencimento ({m.daysUntilDue}{' '}
                      {m.daysUntilDue === 1 ? 'dia' : 'dias'})
                    </p>
                    <p
                      className={`text-xl font-extrabold tabular-nums ${
                        m.perDayUntilDue >= 0 ? 'text-[#00FF88]' : 'text-[#FF334F]'
                      }`}
                    >
                      {fmt(m.perDayUntilDue)} / dia
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <form onSubmit={(e) => handleCardAddSpend(card, e)} className="flex items-center gap-1.5">
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Gasto hoje (R$)"
                        value={cardQuickSpend}
                        onChange={(e) => setCardQuickSpend(e.target.value)}
                        className="chrome-input h-8 w-32 rounded-lg px-2.5 text-xs tabular-nums"
                      />
                      <button
                        type="submit"
                        className="chrome-pill-active h-8 rounded-full px-3 text-[11px] font-extrabold text-[#08090B] cursor-pointer"
                      >
                        + Somar
                      </button>
                    </form>
                    <form onSubmit={(e) => handleCardRegisterPayment(card, e)} className="flex items-center gap-1.5">
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Pagar fatura (R$)"
                        value={cardQuickPay}
                        onChange={(e) => setCardQuickPay(e.target.value)}
                        className="chrome-input h-8 w-32 rounded-lg px-2.5 text-xs tabular-nums"
                      />
                      <button
                        type="submit"
                        className="chrome-btn-secondary inline-flex h-8 items-center gap-1 rounded-full px-3 text-[11px] font-bold text-[#00FF88] cursor-pointer"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Pagar
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            )
          })()
        )}
      </div>

      {/* Modal Cadastro / Edição de Cartão */}
      {showCardModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3"
          onClick={() => setShowCardModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="chrome-panel w-full max-w-md rounded-2xl p-4 sm:p-5 text-[#F4F4F4]"
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <span className="chrome-pill-active flex h-8 w-8 items-center justify-center rounded-xl">
                  <CreditCardIcon className="h-4 w-4 text-[#08090B]" />
                </span>
                <h3 className="text-base font-extrabold">
                  {editingCardId ? 'Editar Cartão' : 'Novo Cartão'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCardModal(false)}
                className="chrome-btn-secondary flex h-7 w-7 items-center justify-center rounded-full cursor-pointer"
                aria-label="Fechar"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <form onSubmit={handleSaveCard} className="mt-3.5 space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Nome do cartão *"
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  className="chrome-input h-9 rounded-lg px-3 text-xs"
                />
                <input
                  type="text"
                  placeholder="Banco (opcional)"
                  value={cardBank}
                  onChange={(e) => setCardBank(e.target.value)}
                  className="chrome-input h-9 rounded-lg px-3 text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#B8BBC1] mb-1">
                    Limite (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={cardLimit}
                    onChange={(e) => setCardLimit(e.target.value)}
                    className="chrome-input w-full h-9 rounded-lg px-2.5 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#B8BBC1] mb-1">
                    Dia Fechamento
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={cardClosingDay}
                    onChange={(e) => setCardClosingDay(e.target.value)}
                    className="chrome-input w-full h-9 rounded-lg px-2.5 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#B8BBC1] mb-1">
                    Dia Vencimento
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={cardDueDay}
                    onChange={(e) => setCardDueDay(e.target.value)}
                    className="chrome-input w-full h-9 rounded-lg px-2.5 text-xs tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#B8BBC1] mb-1">
                    Fatura fechada (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={cardSpentClosed}
                    onChange={(e) => setCardSpentClosed(e.target.value)}
                    className="chrome-input w-full h-9 rounded-lg px-2.5 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#B8BBC1] mb-1">
                    Gastos ciclo atual (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={cardSpentOpen}
                    onChange={(e) => setCardSpentOpen(e.target.value)}
                    className="chrome-input w-full h-9 rounded-lg px-2.5 text-xs tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCardModal(false)}
                  className="chrome-btn-secondary h-9 rounded-full text-xs font-bold uppercase cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCard}
                  className="chrome-pill-active h-9 rounded-full text-xs font-extrabold uppercase text-[#08090B] disabled:opacity-60 cursor-pointer"
                >
                  {savingCard ? 'Salvando...' : 'Salvar Cartão'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Calculadora Rápida Geral (preservada para compatibilidade) */}
      <div className="chrome-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="chrome-pill-active flex h-8 w-8 items-center justify-center rounded-xl">
            <Calculator className="h-4 w-4 text-[#08090B]" strokeWidth={2.1} />
          </span>
          <h3 className="text-sm font-extrabold tracking-tight text-[#F4F4F4]">
            Calculadora Rápida de Orçamento Livre
          </h3>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
              Limite total (R$)
            </label>
            <input
              type="number"
              step="0.01"
              value={limitTotal}
              onChange={(e) => setLimitTotal(e.target.value)}
              className="chrome-input w-full h-9 rounded-lg px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
              Já gasto (R$)
            </label>
            <input
              type="number"
              step="0.01"
              value={spentTotal}
              onChange={(e) => setSpentTotal(e.target.value)}
              className="chrome-input w-full h-9 rounded-lg px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
              Fechamento do ciclo
            </label>
            <DatePicker
              value={cycleEndDate}
              onChange={setCycleEndDate}
              ariaLabel="Fechamento do ciclo"
            />
          </div>
        </div>

        <form onSubmit={handleAddQuickSpend} className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            step="0.01"
            placeholder="Adicionar gasto hoje (R$)"
            value={quickSpend}
            onChange={(e) => setQuickSpend(e.target.value)}
            className="chrome-input h-9 w-52 rounded-lg px-3 text-xs tabular-nums placeholder:text-[#858991]"
          />
          <button
            type="submit"
            className="chrome-pill-active inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold text-[#08090B] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Somar hoje
          </button>
        </form>

        <div className="grid gap-3 sm:grid-cols-2 pt-3 border-t border-white/10">
          <div className="chrome-card rounded-xl p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B8BBC1]">
              Saldo disponível
            </p>
            <p
              className={`mt-1 text-xl font-extrabold tabular-nums ${
                calc.available >= 0 ? 'text-[#F4F4F4]' : 'text-[#FF334F]'
              }`}
            >
              {fmt(calc.available)}
            </p>
          </div>
          <div className="chrome-card rounded-xl p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B8BBC1]">
              Média por dia ({calc.diffDays} {calc.diffDays === 1 ? 'dia' : 'dias'})
            </p>
            <p
              className={`mt-1 text-xl font-extrabold tabular-nums ${
                calc.perDay >= 0 ? 'text-[#00FF88]' : 'text-[#FF334F]'
              }`}
            >
              {fmt(calc.perDay)} / dia
            </p>
            {calc.available < 0 && (
              <p className="text-xs text-[#FF6B81] mt-0.5">Atenção: limite ultrapassado.</p>
            )}
          </div>
        </div>
      </div>

      {/* 2. Importar Fatura / Extrato */}
      <div className="chrome-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="chrome-pill-active flex h-8 w-8 items-center justify-center rounded-xl">
              <FileSpreadsheet className="h-4 w-4 text-[#08090B]" strokeWidth={2.1} />
            </span>
            <h3 className="text-sm font-extrabold tracking-tight text-[#F4F4F4]">
              Fatura de Crédito & Extrato de Débito
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="chrome-btn-secondary inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-[#E8E8E8] cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              <span>{importing ? 'Lendo arquivo...' : 'Importar Fatura / Extrato'}</span>
              <input
                type="file"
                accept=".pdf,.csv,.xlsx,.xls,image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleImportFile(file)
                  e.target.value = ''
                }}
              />
            </label>
            {draftItems.length > 0 && (
              <button
                type="button"
                onClick={handleSaveDrafts}
                className="chrome-pill-active inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold text-[#08090B] cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Salvar {draftItems.length} itens</span>
              </button>
            )}
          </div>
        </div>

        {importError && (
          <div className="rounded-xl border border-[#FF334F]/45 bg-[#FF334F]/15 p-2.5 text-xs text-[#FF8599]">
            {importError}
          </div>
        )}

        {categories.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`h-7 rounded-full px-3 text-xs font-semibold cursor-pointer ${
                categoryFilter === 'all'
                  ? 'chrome-pill-active text-[#08090B]'
                  : 'chrome-btn-secondary text-[#B8BBC1]'
              }`}
            >
              Todas
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`h-7 rounded-full px-3 text-xs font-semibold cursor-pointer ${
                  categoryFilter === cat
                    ? 'chrome-pill-active text-[#08090B]'
                    : 'chrome-btn-secondary text-[#B8BBC1]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {filteredList.length === 0 ? (
          <p className="chrome-card rounded-xl py-6 px-4 text-center text-xs text-[#B8BBC1]">
            Importe um PDF, CSV/Excel ou print de fatura/extrato para editar por categoria.
          </p>
        ) : (
          <div className="divide-y divide-white/10">
            {filteredList.map((item, idx) => (
              <div key={item.id || idx} className="py-2.5 flex flex-wrap items-center gap-2 text-xs">
                <div className="w-36 shrink-0">
                  <DatePicker
                    value={item.date}
                    onChange={(val) => {
                      if (draftItems.length > 0) {
                        setDraftItems((prev) =>
                          prev.map((d, i) => (i === idx ? { ...d, date: val } : d))
                        )
                      }
                    }}
                    className="h-8"
                    ariaLabel="Data do lançamento"
                  />
                </div>
                <input
                  type="text"
                  value={item.description}
                  onChange={(e) => {
                    if (draftItems.length > 0) {
                      setDraftItems((prev) =>
                        prev.map((d, i) => (i === idx ? { ...d, description: e.target.value } : d))
                      )
                    }
                  }}
                  className="chrome-input flex-1 min-w-[140px] h-8 rounded-lg px-2.5"
                />
                <input
                  type="text"
                  value={item.category}
                  onChange={(e) => {
                    if (draftItems.length > 0) {
                      setDraftItems((prev) =>
                        prev.map((d, i) => (i === idx ? { ...d, category: e.target.value } : d))
                      )
                    }
                  }}
                  className="chrome-input w-28 h-8 rounded-lg px-2.5"
                  placeholder="Categoria"
                />
                <input
                  type="text"
                  value={item.subcategory}
                  onChange={(e) => {
                    if (draftItems.length > 0) {
                      setDraftItems((prev) =>
                        prev.map((d, i) => (i === idx ? { ...d, subcategory: e.target.value } : d))
                      )
                    }
                  }}
                  className="chrome-input w-28 h-8 rounded-lg px-2.5"
                  placeholder="Subcategoria"
                />
                <span className="font-bold tabular-nums text-[#F4F4F4] w-24 text-right">
                  {fmt(Number(item.amount))}
                </span>
                {draftItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-[#858991] hover:text-[#FF334F] cursor-pointer"
                    title="Remover linha"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
