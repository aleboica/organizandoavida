import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Camera, CheckCircle2, ChevronLeft, ChevronRight, Copy, Eye, EyeOff, FileText, Plus, Printer, Trash2, Wallet, X } from 'lucide-react'
import { DatePicker } from '../components/ui/DatePicker'
import { MoneyInput } from '../components/ui/MoneyInput'
import { formatBRL, formatMoneyInput, parseMoneyInput, roundMoney } from '../lib/money'
import { ShareWithFamilyButton } from '../components/FamilyShareModals'
import { motion } from 'framer-motion'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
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
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7))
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

  useEffect(() => {
    const onOpenCreate = () => setShowModal(true)
    window.addEventListener('hub:open-create', onOpenCreate)
    return () => window.removeEventListener('hub:open-create', onOpenCreate)
  }, [])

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
    return entries.filter((entry) => {
      if (!entry.due_date.startsWith(selectedMonth)) return false
      if (typeFilter !== 'all' && entry.type !== typeFilter) return false
      return true
    })
  }, [entries, selectedMonth, typeFilter])

  const summary = useMemo(() => {
    let toPay = 0
    let toReceive = 0
    for (const e of filteredEntries) {
      if (e.status === 'pending') {
        if (e.type === 'payable') toPay += parseMoneyInput(e.amount) ?? 0
        else toReceive += parseMoneyInput(e.amount) ?? 0
      }
    }
    return { toPay: roundMoney(toPay), toReceive: roundMoney(toReceive) }
  }, [filteredEntries])

  function shiftMonth(dir: -1 | 1) {
    const [y, m] = selectedMonth.split('-').map(Number)
    const d = new Date(y, m - 1 + dir, 1)
    setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }

  async function handleCreateEntry(e: FormEvent) {
    e.preventDefault()
    const parsedAmount = parseMoneyInput(amount)
    if (!user || !title.trim() || parsedAmount === null) return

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
          amount: parsedAmount,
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
            title: `${type === 'payable' ? 'Pagar' : 'Receber'}: ${entry.title} (${formatBRL(entry.amount)})`,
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
      if (data.amount) setAmount(formatMoneyInput(data.amount))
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

  const fmt = formatBRL

  return (
    <div className="chrome-stage p-2.5 sm:p-4 space-y-4">
      <div className="chrome-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5 sm:p-4">
        <div className="flex items-center gap-3">
          <span className="chrome-pill-active flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
            <Wallet className="h-5 w-5 text-[#08090B]" strokeWidth={2.2} />
          </span>
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight bg-gradient-to-b from-[#FFFFFF] via-[#E8E8E8] to-[#9EA3AC] bg-clip-text text-transparent">
              Financeiro
            </h2>
            <p className="text-xs text-[#B8BBC1]">
              Contas a pagar e receber sincronizadas automaticamente com a Agenda
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="chrome-btn-secondary inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#E8E8E8] cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" strokeWidth={1.9} />
            <span>Imprimir / Resumo</span>
          </button>
          <label className="chrome-btn-secondary inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#E8E8E8] cursor-pointer">
            <Camera className="h-3.5 w-3.5" strokeWidth={1.9} />
            <span>{scanningBoleto ? 'Lendo imagem...' : 'Escanear Foto / Print'}</span>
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
            className="chrome-btn-secondary inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#E8E8E8] cursor-pointer"
            title="Importar / Conciliar Boleto"
          >
            <FileText className="h-3.5 w-3.5" strokeWidth={1.9} />
            <span>Importar / Conciliar</span>
          </button>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="chrome-pill-active inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold text-[#08090B] hover:brightness-105 active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
            <span>Nova Conta</span>
          </button>
        </div>
      </div>

      {/* Sub-abas do Financeiro */}
      <div className="chrome-capsule inline-flex flex-wrap items-center gap-1.5 rounded-2xl p-1.5 w-full sm:w-auto print:hidden">
        <button
          type="button"
          onClick={() => setFinTab('entries')}
          className={`inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-all cursor-pointer ${
            finTab === 'entries'
              ? 'chrome-pill-active text-[#08090B]'
              : 'text-[#B8BBC1] hover:text-[#F4F4F4] hover:bg-white/5'
          }`}
        >
          Contas a Pagar e Receber
        </button>
        <button
          type="button"
          onClick={() => setFinTab('budget')}
          className={`inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-all cursor-pointer ${
            finTab === 'budget'
              ? 'chrome-pill-active text-[#08090B]'
              : 'text-[#B8BBC1] hover:text-[#F4F4F4] hover:bg-white/5'
          }`}
        >
          Orçamento & Fatura
        </button>
        <button
          type="button"
          onClick={() => setFinTab('properties')}
          className={`inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-all cursor-pointer ${
            finTab === 'properties'
              ? 'chrome-pill-active text-[#08090B]'
              : 'text-[#B8BBC1] hover:text-[#F4F4F4] hover:bg-white/5'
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
      {/* Seletor de Mês + Filtros */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="chrome-capsule inline-flex h-9 items-center rounded-full px-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#E8E8E8] hover:bg-white/10 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="px-3 text-xs font-bold text-[#F4F4F4] capitalize tabular-nums">
            {new Date(`${selectedMonth}-15T12:00:00`).toLocaleDateString('pt-BR', {
              month: 'long',
              year: 'numeric',
            })}
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#E8E8E8] hover:bg-white/10 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1.5 print:hidden">
          {(['all', 'payable', 'receivable'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`h-8 rounded-full px-3.5 text-xs font-semibold cursor-pointer transition-all ${
                typeFilter === t
                  ? 'chrome-pill-active text-[#08090B]'
                  : 'chrome-btn-secondary text-[#B8BBC1]'
              }`}
            >
              {t === 'all' ? 'Todos' : t === 'payable' ? 'A Pagar' : 'A Receber'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 items-stretch">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="chrome-card rounded-2xl p-4"
          style={{ borderLeft: '3px solid #FF334F' }}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B8BBC1]">
            A Pagar (Mês)
          </p>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-[#FF6B81]">
            {fmt(summary.toPay)}
          </p>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="chrome-card rounded-2xl p-4"
          style={{ borderLeft: '3px solid #00FF88' }}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B8BBC1]">
            A Receber (Mês)
          </p>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-[#00FF88]">
            {fmt(summary.toReceive)}
          </p>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="chrome-card rounded-2xl p-4 flex items-center justify-between"
        >
          <div className="text-xs">
            <p className="font-semibold uppercase tracking-wider text-[#B8BBC1]">Proporção</p>
            <p className="text-[#858991] mt-1">Pagar vs. Receber</p>
          </div>
          <div className="h-20 w-24">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={[
                    { name: 'A Pagar', value: Math.max(0.01, summary.toPay) },
                    { name: 'A Receber', value: Math.max(0.01, summary.toReceive) },
                  ]}
                  innerRadius={22}
                  outerRadius={34}
                  dataKey="value"
                >
                  <Cell fill="#FF334F" />
                  <Cell fill="#00FF88" />
                </Pie>
                <Tooltip
                  formatter={(v) => fmt(Number(v || 0))}
                  contentStyle={{
                    backgroundColor: '#0D0E11',
                    border: '1px solid rgba(232,232,232,0.28)',
                    borderRadius: '10px',
                    color: '#F4F4F4',
                    fontSize: '11px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      </div>

      {loading ? (
        <div className="chrome-card rounded-2xl p-8 text-center text-sm text-[#B8BBC1]">
          Carregando contas...
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="chrome-card rounded-2xl p-8 text-center text-sm text-[#B8BBC1]">
          Nenhuma conta cadastrada ainda.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredEntries.map((entry) => {
            const member = members.find((m) => m.id === entry.family_member_id)
            const settled = entry.status !== 'pending'
            const accent = entry.type === 'payable' ? '#FF334F' : '#00FF88'

            return (
              <div
                key={entry.id}
                className={`chrome-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 ${
                  settled ? 'opacity-65' : ''
                }`}
                style={{ borderLeft: `3.5px solid ${accent}` }}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#F4F4F4]">{entry.title}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        entry.type === 'payable'
                          ? 'border border-[#FF334F]/50 bg-[#FF334F]/15 text-[#FF8599]'
                          : 'border border-[#00FF88]/50 bg-[#00FF88]/15 text-[#7DFFBE]'
                      }`}
                    >
                      {entry.type === 'payable' ? 'Saída' : 'Entrada'}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        settled
                          ? 'border border-white/15 bg-white/10 text-[#B8BBC1]'
                          : 'border border-[#FFE600]/45 bg-[#FFE600]/15 text-[#FFE600]'
                      }`}
                    >
                      {entry.status === 'paid'
                        ? 'Pago'
                        : entry.status === 'received'
                        ? 'Recebido'
                        : 'Pendente'}
                    </span>
                    {member && (
                      <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] text-[#B8BBC1]">
                        {member.name}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#B8BBC1]">
                    Vencimento: {new Date(entry.due_date + 'T12:00:00').toLocaleDateString('pt-BR')}
                    {entry.payment_method ? ` • ${entry.payment_method}` : ''}
                    {entry.beneficiary ? ` • ${entry.beneficiary}` : ''}
                  </p>
                  {(entry.portal_login || entry.portal_password || entry.barcode) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#E8E8E8]">
                      {entry.portal_login && (
                        <button
                          type="button"
                          onClick={() => navigator.clipboard.writeText(entry.portal_login || '')}
                          className="chrome-btn-secondary rounded-md px-2 py-0.5 cursor-pointer"
                        >
                          Copiar login
                        </button>
                      )}
                      {entry.portal_password && (
                        <span className="chrome-btn-secondary inline-flex items-center gap-1 rounded-md px-2 py-0.5">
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
                          className="chrome-btn-secondary rounded-md px-2 py-0.5 cursor-pointer"
                        >
                          Copiar código
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-base font-extrabold tabular-nums text-[#F4F4F4]">
                    {fmt(entry.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRepeatNextMonth(entry)}
                    className="print:hidden chrome-btn-secondary rounded-full p-1.5 text-[#E8E8E8] cursor-pointer"
                    title="Repetir próximo mês"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <ShareWithFamilyButton
                    item={{
                      sourceModule: 'financeiro',
                      recordType: 'financial_entry',
                      sourceRecordId: entry.id,
                      title: entry.title,
                      summary: `${entry.type === 'receivable' ? 'A Receber' : 'A Pagar'}${entry.beneficiary ? ` • ${entry.beneficiary}` : ''} • ${formatBRL(entry.amount)}`,
                      eventDate: entry.due_date,
                      recordPayload: {
                        type: entry.type,
                        title: entry.title,
                        beneficiary: entry.beneficiary,
                        amount: entry.amount,
                        due_date: entry.due_date,
                        payment_method: entry.payment_method,
                      },
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleToggleSettle(entry)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      settled
                        ? 'chrome-btn-secondary text-[#B8BBC1]'
                        : 'chrome-pill-active text-[#08090B]'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{settled ? 'Reabrir' : 'Dar Baixa'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(entry)}
                    className="rounded-full border border-[#FF334F]/40 bg-[#FF334F]/15 p-1.5 text-[#FF334F] hover:bg-[#FF334F]/25 cursor-pointer"
                    title="Excluir"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4"
          onClick={() => setShowModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="chrome-panel w-full max-w-lg rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-[#F4F4F4] max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <span className="chrome-pill-active flex h-8 w-8 items-center justify-center rounded-xl">
                  <Wallet className="h-4 w-4 text-[#08090B]" strokeWidth={2.2} />
                </span>
                <h3 className="text-base font-extrabold tracking-tight text-[#F4F4F4]">
                  Nova Conta
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="chrome-btn-secondary flex h-7 w-7 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
                aria-label="Fechar"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {scanError && (
              <div className="mt-3 rounded-xl border border-[#FFE600]/45 bg-[#FFE600]/10 p-2.5 text-xs text-[#FFE600]">
                {scanError}
              </div>
            )}

            <form onSubmit={handleCreateEntry} className="mt-3.5 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as FinancialType)}
                  className={`chrome-input h-9 rounded-lg px-3 text-xs font-semibold bg-[#0D0E11] ${
                    type === 'receivable' ? 'border-[#00FF88]/60' : 'border-[#FF334F]/60'
                  }`}
                >
                  <option value="payable" className="bg-[#0D0E11] text-[#F4F4F4]">
                    Conta a Pagar (Saída)
                  </option>
                  <option value="receivable" className="bg-[#0D0E11] text-[#F4F4F4]">
                    A Receber (Entrada)
                  </option>
                </select>
                <div className="chrome-card flex h-9 items-center rounded-lg px-3 text-xs text-[#B8BBC1] truncate">
                  Conta: <strong className="ml-1 text-[#F4F4F4] truncate">{user?.name || user?.email}</strong>
                </div>
              </div>

              <input
                type="text"
                required
                placeholder="Título (ex: Conta de Luz, Aluguel)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="chrome-input w-full h-9 rounded-lg px-3 text-xs sm:text-sm placeholder:text-[#858991]"
              />
              <input
                type="text"
                placeholder="Beneficiário / Pagador (opcional)"
                value={beneficiary}
                onChange={(e) => setBeneficiary(e.target.value)}
                className="chrome-input w-full h-9 rounded-lg px-3 text-xs sm:text-sm placeholder:text-[#858991]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <MoneyInput
                  required
                  placeholder="Valor (R$) ex: 150,75"
                  ariaLabel="Valor em reais, com centavos"
                  value={amount}
                  onChange={setAmount}
                  className="chrome-input w-full h-9 rounded-lg px-3 text-xs sm:text-sm tabular-nums placeholder:text-[#858991]"
                />
                <DatePicker
                  required
                  value={dueDate}
                  onChange={setDueDate}
                  ariaLabel="Data de vencimento"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="chrome-input w-full h-9 rounded-lg px-3 text-xs bg-[#0D0E11]"
                >
                  <option value="Boleto" className="bg-[#0D0E11] text-[#F4F4F4]">Boleto</option>
                  <option value="PIX" className="bg-[#0D0E11] text-[#F4F4F4]">PIX</option>
                  <option value="Débito automático" className="bg-[#0D0E11] text-[#F4F4F4]">Débito automático</option>
                  <option value="Transferência" className="bg-[#0D0E11] text-[#F4F4F4]">Transferência</option>
                  <option value="Dinheiro/Lotérica" className="bg-[#0D0E11] text-[#F4F4F4]">Dinheiro/Lotérica</option>
                </select>
                <input
                  type="text"
                  placeholder="Portal / Link (opcional)"
                  value={portalUrl}
                  onChange={(e) => setPortalUrl(e.target.value)}
                  className="chrome-input w-full h-9 rounded-lg px-3 text-xs placeholder:text-[#858991]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Login do portal (opcional)"
                  value={portalLogin}
                  onChange={(e) => setPortalLogin(e.target.value)}
                  className="chrome-input w-full h-9 rounded-lg px-3 text-xs placeholder:text-[#858991]"
                />
                <input
                  type="text"
                  placeholder="Senha do portal (opcional)"
                  value={portalPassword}
                  onChange={(e) => setPortalPassword(e.target.value)}
                  className="chrome-input w-full h-9 rounded-lg px-3 text-xs placeholder:text-[#858991]"
                />
              </div>
              <input
                type="text"
                placeholder="Linha digitável / código de barras (opcional)"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                className="chrome-input w-full h-9 rounded-lg px-3 text-xs tabular-nums placeholder:text-[#858991]"
              />
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#B8BBC1] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={recurrenceMonthly}
                  onChange={(e) => setRecurrenceMonthly(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#E8E8E8]"
                />
                Recorrência mensal
              </label>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="chrome-btn-secondary h-9 sm:h-10 rounded-full text-xs font-bold uppercase tracking-wide cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="chrome-pill-active h-9 sm:h-10 rounded-full text-xs font-extrabold uppercase tracking-wide text-[#08090B] cursor-pointer"
                >
                  Salvar Conta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {settleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4 print:hidden"
          onClick={() => setSettleTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="chrome-panel w-full max-w-md rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-[#F4F4F4]"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="chrome-pill-active flex h-8 w-8 shrink-0 items-center justify-center rounded-xl">
                  <CheckCircle2 className="h-4 w-4 text-[#08090B]" strokeWidth={2.2} />
                </span>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold tracking-tight text-[#F4F4F4]">
                    Confirmar Baixa
                  </h3>
                  <p className="text-xs text-[#B8BBC1] truncate">{settleTarget.title}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSettleTarget(null)}
                className="chrome-btn-secondary flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
                aria-label="Fechar"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <form onSubmit={handleConfirmSettle} className="mt-3.5 space-y-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                  Data de pagamento / recebimento
                </label>
                <DatePicker
                  required
                  value={settleDate}
                  onChange={setSettleDate}
                  ariaLabel="Data de pagamento ou recebimento"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                  Link do comprovante (opcional)
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={settleReceipt}
                  onChange={(e) => setSettleReceipt(e.target.value)}
                  className="chrome-input w-full h-9 rounded-lg px-3 text-xs placeholder:text-[#858991]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setSettleTarget(null)}
                  className="chrome-btn-secondary h-9 rounded-full text-xs font-bold uppercase tracking-wide cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="chrome-pill-active h-9 rounded-full text-xs font-extrabold uppercase tracking-wide text-[#08090B] cursor-pointer"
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
