import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Calculator, FileSpreadsheet, Plus, Save, Trash2, Upload } from 'lucide-react'
import { DatePicker } from './ui/DatePicker'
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
      {/* 1. Calculadora de Limite Diário */}
      <div className="chrome-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="chrome-pill-active flex h-8 w-8 items-center justify-center rounded-xl">
            <Calculator className="h-4 w-4 text-[#08090B]" strokeWidth={2.1} />
          </span>
          <h3 className="text-sm font-extrabold tracking-tight text-[#F4F4F4]">
            Calculadora de Limite e &quot;Quanto tenho por dia&quot;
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
