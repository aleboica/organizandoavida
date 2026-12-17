import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Camera, CheckCircle2, FileText, Plus, Trash2 } from 'lucide-react'
import { neon } from '../lib/neon'
import { useAuth } from '../contexts/AuthContext'
import { useFamily } from '../contexts/FamilyContext'
import type { FinancialEntry, FinancialType } from '../types/database'

export function FinanceiroPage() {
  const { user } = useAuth()
  const { members, folders, selectedMemberId } = useFamily()

  const [entries, setEntries] = useState<FinancialEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [typeFilter, setTypeFilter] = useState<'all' | FinancialType>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'settled'>('all')
  const [showModal, setShowModal] = useState(false)

  // Form
  const [type, setType] = useState<FinancialType>('payable')
  const [title, setTitle] = useState('')
  const [beneficiary, setBeneficiary] = useState('')
  const [amount, setAmount] = useState('')
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [memberId, setMemberId] = useState('')
  const [barcode, setBarcode] = useState('')
  const [recurrenceMonthly, setRecurrenceMonthly] = useState(false)
  const [scanningBoleto, setScanningBoleto] = useState(false)
  const [scanError, setScanError] = useState('')

  const loadEntries = useCallback(async () => {
    if (!user) return
    setLoading(true)
    const { data, error } = await neon
      .from('financial_entries')
      .select('*')
      .eq('user_id', user.id)
      .order('due_date', { ascending: true })
    if (!error && data) {
      setEntries(data as FinancialEntry[])
    }
    setLoading(false)
  }, [user])

  useEffect(() => {
    loadEntries()
  }, [loadEntries])

  const filteredEntries = useMemo(() => {
    return entries.filter((entry) => {
      if (selectedMemberId !== 'all' && entry.family_member_id !== selectedMemberId) {
        return false
      }
      if (typeFilter !== 'all' && entry.type !== typeFilter) return false
      if (statusFilter === 'pending' && entry.status !== 'pending') return false
      if (statusFilter === 'settled' && entry.status === 'pending') return false
      return true
    })
  }, [entries, selectedMemberId, typeFilter, statusFilter])

  const summary = useMemo(() => {
    let toPay = 0
    let toReceive = 0
    for (const e of entries) {
      if (selectedMemberId !== 'all' && e.family_member_id !== selectedMemberId) continue
      if (e.status === 'pending') {
        if (e.type === 'payable') toPay += Number(e.amount)
        else toReceive += Number(e.amount)
      }
    }
    return { toPay, toReceive, balance: toReceive - toPay }
  }, [entries, selectedMemberId])

  async function handleCreateEntry(e: FormEvent) {
    e.preventDefault()
    if (!user || !title.trim() || !amount) return

    const financeFolder = folders.find((f) => f.name.toLowerCase() === 'financeiro') || folders[0]
    const targetMemberId = memberId || (selectedMemberId !== 'all' ? selectedMemberId : null)

    const { data: createdEntry, error } = await neon
      .from('financial_entries')
      .insert([
        {
          user_id: user.id,
          type,
          title: title.trim(),
          beneficiary: beneficiary.trim() || null,
          amount: Number(amount),
          due_date: dueDate,
          status: 'pending',
          barcode: barcode.trim() || null,
          recurrence_monthly: recurrenceMonthly,
          family_member_id: targetMemberId,
          folder_id: financeFolder?.id || null,
        },
      ])
      .select()
      .single()

    if (!error && createdEntry) {
      const entry = createdEntry as FinancialEntry

      // Cria automaticamente tarefa na Agenda na data de vencimento
      const { data: agendaItem } = await neon
        .from('agenda_items')
        .insert([
          {
            user_id: user.id,
            folder_id: financeFolder?.id || null,
            family_member_id: targetMemberId,
            title: `${type === 'payable' ? 'Pagar' : 'Receber'}: ${entry.title} (R$ ${Number(
              entry.amount
            ).toFixed(2)})`,
            description: entry.beneficiary ? `Beneficiário: ${entry.beneficiary}` : null,
            start_at: new Date(`${dueDate}T09:00:00`).toISOString(),
            all_day: true,
            recurrence_rule: recurrenceMonthly ? 'monthly' : 'none',
            alarm_minutes_before: 60,
            source_type: 'financial',
            source_id: entry.id,
          },
        ])
        .select()
        .single()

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

  async function handleToggleSettle(entry: FinancialEntry) {
    const isSettled = entry.status !== 'pending'
    const nextStatus = isSettled
      ? 'pending'
      : entry.type === 'receivable'
      ? 'received'
      : 'paid'

    setEntries((prev) => prev.map((e) => (e.id === entry.id ? { ...e, status: nextStatus } : e)))

    await neon.from('financial_entries').update({ status: nextStatus }).eq('id', entry.id)

    // Sincroniza status na Agenda
    if (entry.agenda_item_id) {
      await neon
        .from('agenda_items')
        .update({
          is_completed: !isSettled,
          completed_at: !isSettled ? new Date().toISOString() : null,
        })
        .eq('id', entry.agenda_item_id)
    }
  }

  async function handleDelete(entry: FinancialEntry) {
    setEntries((prev) => prev.filter((e) => e.id !== entry.id))
    await neon.from('financial_entries').delete().eq('id', entry.id)
    if (entry.agenda_item_id) {
      await neon.from('agenda_items').delete().eq('id', entry.agenda_item_id)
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

        <div className="flex flex-wrap items-center gap-2">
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

      {/* Resumo Rápido */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
            A Pagar (Pendente)
          </p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-rose-700">
            {fmt(summary.toPay)}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
            A Receber (Pendente)
          </p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-emerald-800">
            {fmt(summary.toReceive)}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
            Saldo Previsto
          </p>
          <p
            className={`mt-1.5 text-2xl font-semibold tabular-nums ${
              summary.balance >= 0 ? 'text-zinc-900' : 'text-rose-700'
            }`}
          >
            {fmt(summary.balance)}
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | FinancialType)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        >
          <option value="all">Todos os tipos</option>
          <option value="payable">A Pagar</option>
          <option value="receivable">A Receber</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'pending' | 'settled')}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        >
          <option value="all">Todos os status</option>
          <option value="pending">Pendentes</option>
          <option value="settled">Pagos / Recebidos</option>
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
                    {entry.beneficiary ? ` • ${entry.beneficiary}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-base font-bold text-slate-900">
                    {fmt(Number(entry.amount))}
                  </span>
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
                <select
                  value={memberId}
                  onChange={(e) => setMemberId(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Família (Todos)</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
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
    </div>
  )
}
