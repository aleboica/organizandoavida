import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Camera, CheckCircle2, Copy, Eye, EyeOff, FileText, Plus, Printer, Trash2 } from 'lucide-react'
import { BudgetModule } from '../components/BudgetModule'
import { PropertiesModule } from '../components/PropertiesModule'
import { neon } from '../lib/neon'
import { useAuth } from '../contexts/AuthContext'
import { useFamily } from '../contexts/FamilyContext'
import type { FinancialEntry, FinancialType } from '../types/database'

export function FinanceiroPage() {
  const { user } = useAuth()
  const { members, folders, selectedMemberId } = useFamily()

  const [entries, setEntries] = useState<FinancialEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [finTab, setFinTab] = useState<'entries' | 'budget' | 'properties'>('entries')
  const [typeFilter, setTypeFilter] = useState<'all' | FinancialType>('all')
  const [quickFilter, setQuickFilter] = useState<'all' | 'due5' | 'pending' | 'overdue' | 'settled'>('all')
  const [showModal, setShowModal] = useState(false)
  const [settleTarget, setSettleTarget] = useState<FinancialEntry | null>(null)
  const [settleDate, setSettleDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [settleReceipt, setSettleReceipt] = useState('')
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({})

  // Form
  const [type, setType] = useState<FinancialType>('payable')
  const [title, setTitle] = useState('')
  const [beneficiary, setBeneficiary] = useState('')
  const [amount, setAmount] = useState('')
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [memberId, setMemberId] = useState('')
  const [barcode, setBarcode] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('Boleto')
  const [portalUrl, setPortalUrl] = useState('')
  const [portalLogin, setPortalLogin] = useState('')
  const [portalPassword, setPortalPassword] = useState('')
  const [recurrenceMonthly, setRecurrenceMonthly] = useState(false)
  const [scanningBoleto, setScanningBoleto] = useState(false)
  const [scanError, setScanError] = useState('')

  const loadEntries = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      const res = await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'load_financial', userId: user.id }),
      })
      const data = await res.json()
      if (res.ok && data.rows) {
        setEntries(data.rows as FinancialEntry[])
      }
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    loadEntries()
  }, [loadEntries])

  const filteredEntries = useMemo(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const in5Days = new Date(today)
    in5Days.setDate(today.getDate() + 5)

    return entries.filter((entry) => {
      if (selectedMemberId !== 'all' && entry.family_member_id !== selectedMemberId) {
        return false
      }
      if (typeFilter !== 'all' && entry.type !== typeFilter) return false
      const due = new Date(entry.due_date + 'T12:00:00')
      if (quickFilter === 'pending' && entry.status !== 'pending') return false
      if (quickFilter === 'settled' && entry.status === 'pending') return false
      if (quickFilter === 'overdue' && !(entry.status === 'pending' && due < today)) return false
      if (quickFilter === 'due5' && !(entry.status === 'pending' && due >= today && due <= in5Days)) {
        return false
      }
      return true
    })
  }, [entries, selectedMemberId, typeFilter, quickFilter])

  const summary = useMemo(() => {
    let toPay = 0
    let toReceive = 0
    let totalPaid = 0
    let totalReceived = 0
    let overdueCount = 0
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    for (const e of entries) {
      if (selectedMemberId !== 'all' && e.family_member_id !== selectedMemberId) continue
      const amt = Number(e.amount)
      if (e.status === 'pending') {
        if (e.type === 'payable') toPay += amt
        else toReceive += amt
        if (new Date(e.due_date + 'T12:00:00') < today) overdueCount++
      } else if (e.status === 'paid') {
        totalPaid += amt
      } else if (e.status === 'received') {
        totalReceived += amt
      }
    }
    return { toPay, toReceive, balance: toReceive - toPay, totalPaid, totalReceived, overdueCount }
  }, [entries, selectedMemberId])

  async function handleCreateEntry(e: FormEvent) {
    e.preventDefault()
    if (!user || !title.trim() || !amount) return

    const financeFolder = folders.find((f) => f.name.toLowerCase() === 'financeiro') || folders[0]
    const targetMemberId = memberId || (selectedMemberId !== 'all' ? selectedMemberId : null)

    const finRes = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_financial',
        userId: user.id,
        payload: {
          type,
          title: title.trim(),
          beneficiary: beneficiary.trim() || null,
          amount: Number(amount),
          due_date: dueDate,
          barcode: barcode.trim() || null,
          payment_method: paymentMethod,
          portal_url: portalUrl.trim() || null,
          portal_login: portalLogin.trim() || null,
          portal_password: portalPassword.trim() || null,
          recurrence_monthly: recurrenceMonthly,
          folder_id: financeFolder?.id || null,
        },
      }),
    })
    const finJson = await finRes.json()
    const createdEntry = finJson.row
    const error = !finRes.ok ? finJson.error : null

    if (!error && createdEntry) {
      const entry = createdEntry as FinancialEntry

      // Cria automaticamente tarefa na Agenda na data de vencimento via /api/db
      const agendaRes = await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_agenda',
          userId: user.id,
          payload: {
            folder_id: financeFolder?.id || null,
            title: `${type === 'payable' ? 'Pagar' : 'Receber'}: ${entry.title} (R$ ${Number(
              entry.amount
            ).toFixed(2)})`,
            description: entry.beneficiary ? `Beneficiário: ${entry.beneficiary}` : null,
            start_at: new Date(`${dueDate}T09:00:00`).toISOString(),
            all_day: true,
            recurrence_rule: recurrenceMonthly ? 'monthly' : 'none',
            alarm_minutes_before: 60,
            source_type: 'financial',
          },
        }),
      })
      const agendaJson = await agendaRes.json()
      const agendaItem = agendaJson.row

      if (agendaItem) {
        await neon
          .from('financial_entries')
          .update({ agenda_item_id: agendaItem.id })
          .eq('id', entry.id)
        entry.agenda_item_id = agendaItem.id
      }

      setEntries((prev) =>
        [...prev, entry].sort((a, b) => a.due_date.localeCompare(b.due_date))
      )
      setTitle('')
      setBeneficiary('')
      setAmount('')
      setBarcode('')
      setRecurrenceMonthly(false)
      setShowModal(false)
    }
  }

  async function handleConfirmSettle(e: FormEvent) {
    e.preventDefault()
    if (!settleTarget) return
    const entry = settleTarget
    const nextStatus = entry.type === 'receivable' ? 'received' : 'paid'

    setEntries((prev) =>
      prev.map((e) =>
        e.id === entry.id
          ? { ...e, status: nextStatus, paid_at: settleDate, receipt_url: settleReceipt || null }
          : e
      )
    )

    await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'settle_financial',
        userId: user?.id,
        payload: {
          id: entry.id,
          status: nextStatus,
          paid_at: settleDate,
          receipt_url: settleReceipt || null,
        },
      }),
    })

    if (entry.agenda_item_id) {
      await neon
        .from('agenda_items')
        .update({ is_completed: true, completed_at: new Date().toISOString() })
        .eq('id', entry.agenda_item_id)
    }
    setSettleTarget(null)
    setSettleReceipt('')
  }

  async function handleRepeatNextMonth(entry: FinancialEntry) {
    if (!user) return
    const d = new Date(entry.due_date + 'T12:00:00')
    d.setMonth(d.getMonth() + 1)
    const nextDue = d.toISOString().slice(0, 10)

    const { data: created, error } = await neon
      .from('financial_entries')
      .insert([
        {
          user_id: user.id,
          type: entry.type,
          title: entry.title,
          beneficiary: entry.beneficiary,
          amount: entry.amount,
          due_date: nextDue,
          status: 'pending',
          barcode: entry.barcode,
          payment_method: entry.payment_method || 'Boleto',
          portal_url: entry.portal_url || null,
          portal_login: entry.portal_login || null,
          portal_password: entry.portal_password || null,
          recurrence_monthly: entry.recurrence_monthly,
          family_member_id: entry.family_member_id,
          folder_id: entry.folder_id,
        },
      ])
      .select()
      .single()

    if (!error && created) {
      setEntries((prev) =>
        [...prev, created as FinancialEntry].sort((a, b) => a.due_date.localeCompare(b.due_date))
      )
    }
  }

  async function handleToggleSettle(entry: FinancialEntry) {
    if (entry.status === 'pending') {
      setSettleTarget(entry)
      setSettleDate(new Date().toISOString().slice(0, 10))
      setSettleReceipt(entry.receipt_url || '')
      return
    }
    setEntries((prev) => prev.map((e) => (e.id === entry.id ? { ...e, status: 'pending' } : e)))
    await neon.from('financial_entries').update({ status: 'pending' }).eq('id', entry.id)
    if (entry.agenda_item_id) {
      await neon
        .from('agenda_items')
        .update({ is_completed: false, completed_at: null })
        .eq('id', entry.agenda_item_id)
    }
  }

  async function handleDelete(entry: FinancialEntry) {
    setEntries((prev) => prev.filter((e) => e.id !== entry.id))
    await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_financial', userId: user?.id, payload: { id: entry.id } }),
    })
    if (entry.agenda_item_id) {
      await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_agenda', userId: user?.id, payload: { id: entry.agenda_item_id } }),
      })
    }
  }

  async function handleScanBoletoFile(file: File) {
    setScanningBoleto(true)
    setScanError('')
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
          const result = String(reader.result || '')
          resolve(result.split(',')[1] || '')
        }
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      const res = await fetch('/api/extrair-documento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'boleto',
          imageBase64: base64,
          mimeType: file.type || 'image/jpeg',
        }),
      })
      if (!res.ok) throw new Error('Falha ao ler imagem.')
      const data = await res.json()
      if (data.title) setTitle(data.title)
      if (data.beneficiary) setBeneficiary(data.beneficiary)
      if (data.amount) setAmount(String(data.amount))
      if (data.due_date) setDueDate(data.due_date)
      if (data.barcode) setBarcode(data.barcode)
      setShowModal(true)
    } catch {
      setScanError('Não foi possível ler os dados da imagem. Preencha manualmente.')
      setShowModal(true)
    } finally {
      setScanningBoleto(false)
    }
  }

  const fmt = (v: number) =>
    v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-900">Financeiro</h2>
          <p className="text-xs text-zinc-500">
            Contas a pagar e receber sincronizadas automaticamente com a Agenda
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Imprimir / Resumo do mês</span>
          </button>
          <label className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer">
            <Camera className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{scanningBoleto ? 'Lendo dados da imagem...' : 'Escanear Foto / Print'}</span>
            <input
              type="file"
              accept="image/*,.pdf"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) handleScanBoletoFile(file)
                e.target.value = ''
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer"
            title="Extração por IA será ativada no Prompt 6"
          >
            <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Importar / Conciliar Boleto</span>
          </button>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#1E3A2F] px-3.5 text-xs font-medium text-white hover:bg-[#162B23] transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Nova Conta</span>
          </button>
        </div>
      </div>

      {/* Sub-abas do Financeiro */}
      <div className="flex flex-wrap gap-1.5 border-b border-zinc-200/80 pb-2.5 print:hidden">
        <button
          type="button"
          onClick={() => setFinTab('entries')}
          className={`inline-flex h-9 items-center gap-2 rounded-md px-3 text-xs font-medium transition-colors cursor-pointer ${
            finTab === 'entries'
              ? 'bg-zinc-900 text-white'
              : 'bg-white text-zinc-600 border border-zinc-200 hover:bg-zinc-50'
          }`}
        >
          Contas a Pagar e Receber
        </button>
        <button
          type="button"
          onClick={() => setFinTab('budget')}
          className={`inline-flex h-9 items-center gap-2 rounded-md px-3 text-xs font-medium transition-colors cursor-pointer ${
            finTab === 'budget'
              ? 'bg-zinc-900 text-white'
              : 'bg-white text-zinc-600 border border-zinc-200 hover:bg-zinc-50'
          }`}
        >
          Orçamento & Fatura
        </button>
        <button
          type="button"
          onClick={() => setFinTab('properties')}
          className={`inline-flex h-9 items-center gap-2 rounded-md px-3 text-xs font-medium transition-colors cursor-pointer ${
            finTab === 'properties'
              ? 'bg-zinc-900 text-white'
              : 'bg-white text-zinc-600 border border-zinc-200 hover:bg-zinc-50'
          }`}
        >
          Imóveis
        </button>
      </div>

      {finTab === 'budget' ? (
        <BudgetModule />
      ) : finTab === 'properties' ? (
        <PropertiesModule onRentGenerated={loadEntries} />
      ) : (
        <>
      {/* Resumo Rápido */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            A Pagar
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-rose-700">
            {fmt(summary.toPay)}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            A Receber
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-800">
            {fmt(summary.toReceive)}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Saldo Previsto
          </p>
          <p
            className={`mt-1 text-lg font-semibold tabular-nums ${
              summary.balance >= 0 ? 'text-zinc-900' : 'text-rose-700'
            }`}
          >
            {fmt(summary.balance)}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Total Pago
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-zinc-800">
            {fmt(summary.totalPaid)}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Total Recebido
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-800">
            {fmt(summary.totalReceived)}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Vencidas
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-rose-700">
            {summary.overdueCount}
          </p>
        </div>
      </div>

      {/* Gráfico Receitas vs Despesas */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-4">
        <div className="flex items-center justify-between mb-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Receitas vs. Despesas (Pendentes + Realizadas)
          </p>
          <span className="text-xs text-zinc-500 tabular-nums">
            {entries.length} lançamento(s)
          </span>
        </div>
        {entries.length === 0 ? (
          <p className="text-xs text-zinc-400 py-2">
            Cadastre contas para visualizar o comparativo.
          </p>
        ) : (
          (() => {
            const totalRec = summary.toReceive + summary.totalReceived
            const totalPay = summary.toPay + summary.totalPaid
            const maxVal = Math.max(1, totalRec, totalPay)
            return (
              <div className="space-y-2">
                <div className="flex items-center gap-3 text-xs">
                  <span className="w-20 text-zinc-600 font-medium">Receitas</span>
                  <div className="flex-1 h-3 rounded-full bg-zinc-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#6EE7B7]"
                      style={{ width: `${(totalRec / maxVal) * 100}%` }}
                    />
                  </div>
                  <span className="w-24 text-right font-semibold tabular-nums text-emerald-800">
                    {fmt(totalRec)}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="w-20 text-zinc-600 font-medium">Despesas</span>
                  <div className="flex-1 h-3 rounded-full bg-zinc-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#FB7185]"
                      style={{ width: `${(totalPay / maxVal) * 100}%` }}
                    />
                  </div>
                  <span className="w-24 text-right font-semibold tabular-nums text-rose-700">
                    {fmt(totalPay)}
                  </span>
                </div>
              </div>
            )
          })()
        )}
      </div>

      {/* Filtros Rápidos */}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {(
          [
            ['due5', 'Vence em 5 dias'],
            ['pending', 'Pendentes'],
            ['overdue', 'Vencidos'],
            ['settled', 'Pagos / Recebidos'],
            ['all', 'Todos'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setQuickFilter(key)}
            className={`h-8 rounded-full px-3 text-xs font-medium transition-colors cursor-pointer ${
              quickFilter === key
                ? 'bg-[#1E3A2F] text-white'
                : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
            }`}
          >
            {label}
          </button>
        ))}
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | FinancialType)}
          className="h-8 rounded-md border border-zinc-200 bg-white px-2.5 text-xs"
        >
          <option value="all">Todos os tipos</option>
          <option value="payable">A Pagar</option>
          <option value="receivable">A Receber</option>
        </select>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500">
          Carregando contas...
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500">
          Nenhuma conta cadastrada ainda.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredEntries.map((entry) => {
            const member = members.find((m) => m.id === entry.family_member_id)
            const settled = entry.status !== 'pending'

            return (
              <div
                key={entry.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4 ${
                  settled ? 'border-slate-200 opacity-65' : 'border-slate-200 shadow-2xs'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{entry.title}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        entry.type === 'payable'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {entry.type === 'payable' ? 'Saída' : 'Entrada'}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        settled ? 'bg-slate-200 text-slate-700' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {entry.status === 'paid'
                        ? 'Pago'
                        : entry.status === 'received'
                        ? 'Recebido'
                        : 'Pendente'}
                    </span>
                    {member && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                        {member.name}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Vencimento: {new Date(entry.due_date + 'T12:00:00').toLocaleDateString('pt-BR')}
                    {entry.payment_method ? ` • ${entry.payment_method}` : ''}
                    {entry.beneficiary ? ` • ${entry.beneficiary}` : ''}
                  </p>
                  {(entry.portal_login || entry.portal_password || entry.barcode) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-600">
                      {entry.portal_login && (
                        <button
                          type="button"
                          onClick={() => navigator.clipboard.writeText(entry.portal_login || '')}
                          className="rounded bg-zinc-100 px-2 py-0.5 hover:bg-zinc-200 cursor-pointer"
                        >
                          Copiar login
                        </button>
                      )}
                      {entry.portal_password && (
                        <span className="inline-flex items-center gap-1 rounded bg-zinc-100 px-2 py-0.5">
                          <span>
                            {revealedIds[entry.id] ? entry.portal_password : '••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedIds((p) => ({ ...p, [entry.id]: !p[entry.id] }))
                            }
                            className="cursor-pointer"
                          >
                            {revealedIds[entry.id] ? (
                              <EyeOff className="h-3 w-3" />
                            ) : (
                              <Eye className="h-3 w-3" />
                            )}
                          </button>
                        </span>
                      )}
                      {entry.barcode && (
                        <button
                          type="button"
                          onClick={() => navigator.clipboard.writeText(entry.barcode || '')}
                          className="rounded bg-zinc-100 px-2 py-0.5 hover:bg-zinc-200 cursor-pointer"
                        >
                          Copiar código
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-base font-bold tabular-nums text-slate-900">
                    {fmt(Number(entry.amount))}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRepeatNextMonth(entry)}
                    className="print:hidden rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-500 hover:bg-zinc-50 hover:text-zinc-800 cursor-pointer"
                    title="Repetir próximo mês"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleSettle(entry)}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      settled
                        ? 'border border-slate-300 bg-white text-slate-700'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{settled ? 'Reabrir' : 'Dar Baixa'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(entry)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    title="Excluir"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 mb-4">Nova Conta</h3>
            {scanError && (
              <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
                {scanError}
              </div>
            )}
            <form onSubmit={handleCreateEntry} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as FinancialType)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="payable">Conta a Pagar (Saída)</option>
                  <option value="receivable">A Receber (Entrada)</option>
                </select>
                <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                  Conta: <strong className="ml-1">{user?.name || user?.email}</strong>
                </div>
              </div>

              <input
                type="text"
                required
                placeholder="Título (ex: Conta de Luz, Aluguel)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Beneficiário / Pagador (opcional)"
                value={beneficiary}
                onChange={(e) => setBeneficiary(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Valor (R$)"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="Boleto">Boleto</option>
                  <option value="PIX">PIX</option>
                  <option value="Débito automático">Débito automático</option>
                  <option value="Transferência">Transferência</option>
                  <option value="Dinheiro/Lotérica">Dinheiro/Lotérica</option>
                </select>
                <input
                  type="text"
                  placeholder="Portal / Link (opcional)"
                  value={portalUrl}
                  onChange={(e) => setPortalUrl(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Login do portal (opcional)"
                  value={portalLogin}
                  onChange={(e) => setPortalLogin(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="Senha do portal (opcional)"
                  value={portalPassword}
                  onChange={(e) => setPortalPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <input
                type="text"
                placeholder="Linha digitável / código de barras (opcional)"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={recurrenceMonthly}
                  onChange={(e) => setRecurrenceMonthly(e.target.checked)}
                />
                Recorrência mensal
              </label>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  Salvar Conta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {settleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 print:hidden">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 mb-1">Confirmar Baixa</h3>
            <p className="text-xs text-slate-500 mb-4">{settleTarget.title}</p>
            <form onSubmit={handleConfirmSettle} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Data de pagamento / recebimento
                </label>
                <input
                  type="date"
                  required
                  value={settleDate}
                  onChange={(e) => setSettleDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Link do comprovante (opcional)
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={settleReceipt}
                  onChange={(e) => setSettleReceipt(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSettleTarget(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#1E3A2F] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  Confirmar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  )
}
