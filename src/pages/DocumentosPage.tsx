import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { FolderLock, Plus, Trash2 } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'

export interface VaultDocument {
  id: string
  category: string
  title: string
  doc_number: string | null
  issuer: string | null
  issue_date: string | null
  expiry_date: string | null
  file_url: string | null
  notes: string | null
  created_at: string
}

const CATEGORIES = ['Pessoais', 'Médicos', 'Financeiros', 'Imóveis', 'Contratos', 'Seguros', 'Outros']

export function DocumentosPage() {
  const { user } = useAuth()
  const [docs, setDocs] = useState<VaultDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [showModal, setShowModal] = useState(false)

  const [category, setCategory] = useState('Pessoais')
  const [title, setTitle] = useState('')
  const [docNumber, setDocNumber] = useState('')
  const [issuer, setIssuer] = useState('')
  const [expiryDate, setExpiryDate] = useState('')
  const [fileUrl, setFileUrl] = useState('')
  const [notes, setNotes] = useState('')

  const loadDocs = useCallback(async () => {
    if (!user) return
    setLoading(true)
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'load_documents', userId: user.id }),
    })
    const data = await res.json()
    if (res.ok && data.rows) setDocs(data.rows as VaultDocument[])
    setLoading(false)
  }, [user])

  useEffect(() => {
    loadDocs()
  }, [loadDocs])

  const filtered = useMemo(() => {
    return docs.filter((d) => {
      if (categoryFilter !== 'all' && d.category !== categoryFilter) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        const match =
          d.title.toLowerCase().includes(q) ||
          (d.issuer || '').toLowerCase().includes(q) ||
          (d.doc_number || '').toLowerCase().includes(q) ||
          (d.notes || '').toLowerCase().includes(q)
        if (!match) return false
      }
      return true
    })
  }, [docs, categoryFilter, search])

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    if (!user || !title.trim()) return
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_document',
        userId: user.id,
        payload: {
          category,
          title: title.trim(),
          doc_number: docNumber.trim() || null,
          issuer: issuer.trim() || null,
          expiry_date: expiryDate || null,
          file_url: fileUrl.trim() || null,
          notes: notes.trim() || null,
        },
      }),
    })
    const data = await res.json()
    if (res.ok && data.row) {
      setDocs((prev) => [data.row as VaultDocument, ...prev])
      setTitle('')
      setDocNumber('')
      setIssuer('')
      setExpiryDate('')
      setFileUrl('')
      setNotes('')
      setShowModal(false)
    }
  }

  async function handleDelete(id: string) {
    if (!user) return
    setDocs((prev) => prev.filter((d) => d.id !== id))
    await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_document', userId: user.id, payload: { id } }),
    })
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-900">
            Documentos & Cofre
          </h2>
          <p className="text-xs text-zinc-500">
            Espaço privado para documentos, apólices, contratos e contatos de emergência
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0F4C5C] to-[#115E59] px-4 text-xs font-semibold text-white shadow-[0_6px_16px_-4px_rgba(15,76,92,0.35)] hover:opacity-95 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Novo Documento</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar documento, número ou emissor..."
          className="h-9 w-full sm:w-72 rounded-md border border-zinc-200 bg-white px-3 text-xs text-zinc-900"
        />
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`h-8 rounded-full px-3 text-xs font-medium cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-[#1E3A2F] text-white'
                : 'border border-zinc-200 bg-white text-zinc-600'
            }`}
          >
            Todos
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategoryFilter(c)}
              className={`h-8 rounded-full px-3 text-xs font-medium cursor-pointer ${
                categoryFilter === c
                  ? 'bg-[#1E3A2F] text-white'
                  : 'border border-zinc-200 bg-white text-zinc-600'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="rounded-lg border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          Carregando cofre...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-zinc-200 bg-white p-8 text-center flex flex-col items-center gap-2">
          <FolderLock className="h-8 w-8 text-zinc-400" strokeWidth={1.75} />
          <p className="text-sm text-zinc-500">Nenhum documento salvo nesta categoria.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((d) => {
            const expiringSoon =
              d.expiry_date &&
              (new Date(d.expiry_date + 'T12:00:00').getTime() - Date.now()) / 86400000 <= 30
            return (
              <div
                key={d.id}
                className="hub-glass-card p-4 flex flex-wrap items-start justify-between gap-3"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-zinc-900">{d.title}</span>
                    <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                      {d.category}
                    </span>
                    {expiringSoon && (
                      <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                        Vence em breve
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">
                    {d.issuer ? `Emissor: ${d.issuer}` : ''}
                    {d.doc_number ? ` • Nº ${d.doc_number}` : ''}
                    {d.expiry_date
                      ? ` • Validade: ${new Date(d.expiry_date + 'T12:00:00').toLocaleDateString('pt-BR')}`
                      : ''}
                  </p>
                  {d.notes && <p className="mt-1 text-xs text-zinc-700">{d.notes}</p>}
                  {d.file_url && (
                    <a
                      href={d.file_url}
                      target="_blank"
                      rel="noreferrer"
                      download={d.file_url.startsWith('data:') ? d.title : undefined}
                      className="mt-1.5 inline-block text-xs font-medium text-[#1E3A2F] hover:underline"
                    >
                      Abrir / Baixar arquivo
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(d.id)}
                  className="p-1.5 text-zinc-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )
          })}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-zinc-900 mb-4">Novo Documento no Cofre</h3>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  title="Validade (opcional)"
                  className="rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Título (ex: Carteirinha Plano de Saúde, Apólice Auto)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Número / Referência (opcional)"
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  className="rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="Instituição emissora (opcional)"
                  value={issuer}
                  onChange={(e) => setIssuer(e.target.value)}
                  className="rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <textarea
                rows={2}
                placeholder="Observações / Telefones de emergência (opcional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
              <input
                type="url"
                placeholder="Link do documento (opcional)"
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
              <label className="flex items-center justify-between rounded-lg border border-dashed border-zinc-300 px-3 py-2 text-xs text-zinc-600 cursor-pointer hover:bg-zinc-50">
                <span>
                  {fileUrl.startsWith('data:')
                    ? 'Arquivo anexado com sucesso!'
                    : 'Ou anexar qualquer arquivo / foto / PDF'}
                </span>
                <input
                  type="file"
                  accept="*/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (!file) return
                    const reader = new FileReader()
                    reader.onload = () => {
                      if (typeof reader.result === 'string') setFileUrl(reader.result)
                    }
                    reader.readAsDataURL(file)
                  }}
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#1E3A2F] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  Salvar Documento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
