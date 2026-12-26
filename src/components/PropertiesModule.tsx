import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Building2, CalendarPlus, Plus, Trash2 } from 'lucide-react'
import { MoneyInput } from './ui/MoneyInput'
import { formatBRL, parseMoneyInput } from '../lib/money'
import { useAuth } from '../contexts/AuthContext'

export interface PropertyItem {
  id: string
  name: string
  address: string | null
  tenant_name: string | null
  rent_amount: number
  due_day: number
  condo_amount: number
  iptu_amount: number
  contract_url: string | null
  notes: string | null
}

export function PropertiesModule({ onRentGenerated }: { onRentGenerated?: () => void }) {
  const { user } = useAuth()
  const [properties, setProperties] = useState<PropertyItem[]>([])
  const [showForm, setShowForm] = useState(false)

  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [tenantName, setTenantName] = useState('')
  const [rentAmount, setRentAmount] = useState('')
  const [dueDay, setDueDay] = useState('5')
  const [condoAmount, setCondoAmount] = useState('')
  const [iptuAmount, setIptuAmount] = useState('')
  const [contractUrl, setContractUrl] = useState('')
  const [notes, setNotes] = useState('')

  const loadProperties = useCallback(async () => {
    if (!user) return
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'load_properties', userId: user.id }),
    })
    const data = await res.json()
    if (res.ok && data.rows) setProperties(data.rows as PropertyItem[])
  }, [user])

  useEffect(() => {
    loadProperties()
  }, [loadProperties])

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    if (!user || !name.trim()) return
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_property',
        userId: user.id,
        payload: {
          name: name.trim(),
          address: address.trim() || null,
          tenant_name: tenantName.trim() || null,
          rent_amount: parseMoneyInput(rentAmount) ?? 0,
          due_day: Number(dueDay) || 5,
          condo_amount: parseMoneyInput(condoAmount) ?? 0,
          iptu_amount: parseMoneyInput(iptuAmount) ?? 0,
          contract_url: contractUrl.trim() || null,
          notes: notes.trim() || null,
        },
      }),
    })
    const data = await res.json()
    if (res.ok && data.row) {
      setProperties((prev) => [data.row as PropertyItem, ...prev])
      setName('')
      setAddress('')
      setTenantName('')
      setRentAmount('')
      setCondoAmount('')
      setIptuAmount('')
      setContractUrl('')
      setNotes('')
      setShowForm(false)
    }
  }

  async function handleGenerateMonthlyRent(prop: PropertyItem) {
    if (!user) return
    const now = new Date()
    const due = new Date(now.getFullYear(), now.getMonth(), prop.due_day || 5)
    const dueDateStr = due.toISOString().slice(0, 10)

    await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_financial',
        userId: user.id,
        payload: {
          type: 'receivable',
          title: `Aluguel: ${prop.name}`,
          beneficiary: prop.tenant_name || null,
          amount: parseMoneyInput(prop.rent_amount) ?? 0,
          due_date: dueDateStr,
          payment_method: 'PIX',
          recurrence_monthly: true,
        },
      }),
    })
    await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_agenda',
        userId: user.id,
        payload: {
          title: `Receber Aluguel: ${prop.name} (${formatBRL(prop.rent_amount)})`,
          description: prop.tenant_name ? `Inquilino: ${prop.tenant_name}` : null,
          start_at: new Date(`${dueDateStr}T09:00:00`).toISOString(),
          all_day: true,
          source_type: 'financial',
        },
      }),
    })
    onRentGenerated?.()
    alert(`Aluguel de ${prop.name} lançado no Financeiro e na Agenda para ${dueDateStr}!`)
  }

  async function handleDelete(id: string) {
    if (!user) return
    setProperties((prev) => prev.filter((p) => p.id !== id))
    await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_property', userId: user.id, payload: { id } }),
    })
  }

  const fmt = formatBRL

  return (
    <div className="space-y-4">
      <div className="chrome-panel flex items-center justify-between gap-2 rounded-2xl p-4">
        <div className="flex items-center gap-2.5">
          <span className="chrome-pill-active flex h-8 w-8 items-center justify-center rounded-xl">
            <Building2 className="h-4 w-4 text-[#08090B]" strokeWidth={2.1} />
          </span>
          <h3 className="text-sm font-extrabold tracking-tight text-[#F4F4F4]">
            Gestão de Imóveis & Aluguéis
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="chrome-pill-active inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold text-[#08090B] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" /> Novo Imóvel
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="chrome-panel rounded-2xl p-4 sm:p-5 space-y-3"
        >
          <div className="grid gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              required
              placeholder="Nome do imóvel (ex: Apto Centro)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="chrome-input h-9 rounded-lg px-3 text-xs placeholder:text-[#858991]"
            />
            <input
              type="text"
              placeholder="Inquilino"
              value={tenantName}
              onChange={(e) => setTenantName(e.target.value)}
              className="chrome-input h-9 rounded-lg px-3 text-xs placeholder:text-[#858991]"
            />
            <input
              type="text"
              placeholder="Endereço"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="sm:col-span-2 chrome-input h-9 rounded-lg px-3 text-xs placeholder:text-[#858991]"
            />
            <MoneyInput
              required
              placeholder="Valor do aluguel (R$) ex: 1.500,75"
              ariaLabel="Valor do aluguel em reais, com centavos"
              value={rentAmount}
              onChange={setRentAmount}
              className="chrome-input h-9 rounded-lg px-3 text-xs tabular-nums placeholder:text-[#858991]"
            />
            <input
              type="number"
              min={1}
              max={31}
              placeholder="Dia do vencimento"
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              className="chrome-input h-9 rounded-lg px-3 text-xs tabular-nums placeholder:text-[#858991]"
            />
            <MoneyInput
              placeholder="Condomínio (R$) ex: 450,90"
              ariaLabel="Condomínio em reais, com centavos"
              value={condoAmount}
              onChange={setCondoAmount}
              className="chrome-input h-9 rounded-lg px-3 text-xs tabular-nums placeholder:text-[#858991]"
            />
            <MoneyInput
              placeholder="IPTU (R$) ex: 120,35"
              ariaLabel="IPTU em reais, com centavos"
              value={iptuAmount}
              onChange={setIptuAmount}
              className="chrome-input h-9 rounded-lg px-3 text-xs tabular-nums placeholder:text-[#858991]"
            />
            <input
              type="url"
              placeholder="Link do contrato/documento (opcional)"
              value={contractUrl}
              onChange={(e) => setContractUrl(e.target.value)}
              className="sm:col-span-2 chrome-input h-9 rounded-lg px-3 text-xs placeholder:text-[#858991]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="chrome-btn-secondary h-9 rounded-full px-4 text-xs font-bold uppercase cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="chrome-pill-active h-9 rounded-full px-4 text-xs font-extrabold uppercase text-[#08090B] cursor-pointer"
            >
              Salvar Imóvel
            </button>
          </div>
        </form>
      )}

      {properties.length === 0 ? (
        <div className="chrome-card rounded-2xl p-8 text-center text-xs text-[#B8BBC1]">
          Nenhum imóvel cadastrado ainda.
        </div>
      ) : (
        <div className="space-y-2.5">
          {properties.map((p) => (
            <div
              key={p.id}
              className="chrome-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3"
              style={{ borderLeft: '3px solid #00E5FF' }}
            >
              <div>
                <p className="text-sm font-bold text-[#F4F4F4]">{p.name}</p>
                <p className="text-xs text-[#B8BBC1]">
                  {p.tenant_name ? `Inquilino: ${p.tenant_name} • ` : ''}
                  Aluguel: {fmt(p.rent_amount)} (dia {p.due_day})
                  {(parseMoneyInput(p.condo_amount) ?? 0) > 0 ? ` • Cond: ${fmt(p.condo_amount)}` : ''}
                  {(parseMoneyInput(p.iptu_amount) ?? 0) > 0 ? ` • IPTU: ${fmt(p.iptu_amount)}` : ''}
                </p>
                {p.address && <p className="text-xs text-zinc-400 mt-0.5">{p.address}</p>}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleGenerateMonthlyRent(p)}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  <span>Gerar Aluguel do Mês</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(p.id)}
                  className="p-1.5 text-zinc-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
