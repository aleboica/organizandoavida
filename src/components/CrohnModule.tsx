import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Bell, Mic, Plus, Sparkles, Trash2 } from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAuth } from '../contexts/AuthContext'

export interface CrohnLog {
  id: string
  log_date: string
  bathroom_count: number
  meals_text: string
  notes: string | null
}

export function CrohnModule() {
  const { user } = useAuth()
  const [logs, setLogs] = useState<CrohnLog[]>([])
  const [showForm, setShowForm] = useState(false)
  const [periodFilter, setPeriodFilter] = useState<'7' | '14' | '30' | 'all'>('30')
  const [search, setSearch] = useState('')
  const [aiAnalysis, setAiAnalysis] = useState('')
  const [analyzing, setAnalyzing] = useState(false)

  // Form
  const [logDate, setLogDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [bathroomCount, setBathroomCount] = useState(1)
  const [mealsText, setMealsText] = useState('')
  const [notes, setNotes] = useState('')
  const [listening, setListening] = useState(false)

  const loadLogs = useCallback(async () => {
    if (!user) return
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'load_crohn', userId: user.id }),
    })
    const data = await res.json()
    if (res.ok && data.rows) setLogs(data.rows as CrohnLog[])
  }, [user])

  useEffect(() => {
    loadLogs()
  }, [loadLogs])

  const filteredLogs = useMemo(() => {
    const now = new Date()
    return logs.filter((l) => {
      if (periodFilter !== 'all') {
        const diffDays =
          (now.getTime() - new Date(l.log_date + 'T12:00:00').getTime()) / 86400000
        if (diffDays > Number(periodFilter)) return false
      }
      if (search.trim()) {
        const q = search.toLowerCase()
        const match =
          l.meals_text.toLowerCase().includes(q) ||
          (l.notes || '').toLowerCase().includes(q) ||
          l.log_date.includes(q)
        if (!match) return false
      }
      return true
    })
  }, [logs, periodFilter, search])

  const stats = useMemo(() => {
    if (filteredLogs.length === 0) return { total: 0, avg: 0, max: 0 }
    const sum = filteredLogs.reduce((acc, l) => acc + Number(l.bathroom_count), 0)
    const max = Math.max(...filteredLogs.map((l) => Number(l.bathroom_count)))
    return {
      total: filteredLogs.length,
      avg: Number((sum / filteredLogs.length).toFixed(1)),
      max,
    }
  }, [filteredLogs])

  function handleVoiceMeals() {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition
    if (!SpeechRec) return
    const rec = new SpeechRec()
    rec.lang = 'pt-BR'
    setListening(true)
    rec.onresult = (ev: any) => {
      const t = ev.results?.[0]?.[0]?.transcript || ''
      if (t) setMealsText((prev) => (prev ? `${prev}, ${t}` : t))
    }
    rec.onend = () => setListening(false)
    rec.start()
  }

  async function handleSaveLog(e: FormEvent) {
    e.preventDefault()
    if (!user || !mealsText.trim()) return
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_crohn',
        userId: user.id,
        payload: {
          log_date: logDate,
          bathroom_count: bathroomCount,
          meals_text: mealsText.trim(),
          notes: notes.trim() || null,
        },
      }),
    })
    const data = await res.json()
    if (res.ok && data.row) {
      setLogs((prev) => [data.row as CrohnLog, ...prev])
      setMealsText('')
      setNotes('')
      setBathroomCount(1)
      setShowForm(false)
    }
  }

  async function handleActivateNightlyReminder() {
    if (!user) return
    const todayStr = new Date().toISOString().slice(0, 10)
    await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_agenda',
        userId: user.id,
        payload: {
          title: 'Registrar idas ao banheiro e alimentação',
          description: 'Controle Diário (Saúde)',
          start_at: new Date(`${todayStr}T21:00:00`).toISOString(),
          end_at: new Date(`${todayStr}T21:15:00`).toISOString(),
          all_day: false,
          recurrence_rule: 'daily',
          alarm_minutes_before: 0,
          source_type: 'manual',
        },
      }),
    })
    alert('Lembrete diário às 21:00 criado na sua Agenda!')
  }

  async function handleAnalyzePatterns() {
    if (!user || filteredLogs.length === 0) return
    setAnalyzing(true)
    setAiAnalysis('')
    try {
      const summaryText = filteredLogs
        .slice(0, 20)
        .map(
          (l) =>
            `${l.log_date}: ${l.bathroom_count}x banheiro | Comeu: ${l.meals_text}${
              l.notes ? ` | Obs: ${l.notes}` : ''
            }`
        )
        .join('\n')
      const res = await fetch('/api/assistente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          question: `Analise estes registros diários de banheiro e alimentação (acompanhamento de Crohn) e aponte de forma objetiva e em português possíveis correlações entre alimentos e dias com maior frequência de idas ao banheiro:\n\n${summaryText}`,
        }),
      })
      const data = await res.json()
      setAiAnalysis(data.answer || 'Não foi possível gerar análise no momento.')
    } catch {
      setAiAnalysis('Erro ao consultar a IA.')
    } finally {
      setAnalyzing(false)
    }
  }

  async function handleDelete(id: string) {
    if (!user) return
    setLogs((prev) => prev.filter((l) => l.id !== id))
    await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_crohn', userId: user.id, payload: { id } }),
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="chrome-pill-active inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-[#08090B] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Registrar Dia (Banheiro & Alimentação)</span>
          </button>
          <button
            type="button"
            onClick={handleActivateNightlyReminder}
            className="chrome-btn-secondary inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#F4F4F4] cursor-pointer"
          >
            <Bell className="h-3.5 w-3.5 text-[#00E5FF]" />
            <span>Lembrete 21h na Agenda</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleAnalyzePatterns}
          disabled={analyzing || filteredLogs.length === 0}
          className="chrome-btn-secondary inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-[#F4F4F4] disabled:opacity-45 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#9B5CFF]" />
          <span>{analyzing ? 'Analisando...' : 'Analisar Padrões'}</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSaveLog}
          className="chrome-panel rounded-2xl p-4 space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#B8BBC1] mb-1">Data</label>
              <input
                type="date"
                required
                value={logDate}
                onChange={(e) => setLogDate(e.target.value)}
                className="chrome-input w-full h-9 rounded-xl px-3 text-sm text-[#F4F4F4]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#B8BBC1] mb-1">
                Idas ao banheiro
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBathroomCount((c) => Math.max(0, c - 1))}
                  className="chrome-btn-secondary h-9 w-9 rounded-xl font-bold text-[#F4F4F4] cursor-pointer"
                >
                  -
                </button>
                <span className="w-10 text-center text-base font-bold tabular-nums text-[#F4F4F4]">
                  {bathroomCount}
                </span>
                <button
                  type="button"
                  onClick={() => setBathroomCount((c) => c + 1)}
                  className="chrome-btn-secondary h-9 w-9 rounded-xl font-bold text-[#F4F4F4] cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#B8BBC1] mb-1">O que comeu</label>
            <div className="flex gap-2">
              <textarea
                required
                rows={2}
                value={mealsText}
                onChange={(e) => setMealsText(e.target.value)}
                placeholder="Ex: Café: pão e chá; Almoço: arroz, frango grelhado..."
                className="chrome-input flex-1 rounded-xl p-2.5 text-sm text-[#F4F4F4] placeholder:text-[#858991]"
              />
              <button
                type="button"
                onClick={handleVoiceMeals}
                className={`h-10 w-10 shrink-0 rounded-xl flex items-center justify-center cursor-pointer ${
                  listening
                    ? 'border border-[#FF35B8] bg-[#FF35B8]/20 text-[#FF9CE0]'
                    : 'chrome-btn-secondary text-[#F4F4F4]'
                }`}
                title="Falar refeições"
              >
                <Mic className="h-4 w-4" />
              </button>
            </div>
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Observação opcional (ex: dor, estresse, dia tranquilo)"
            className="chrome-input w-full h-9 rounded-xl px-3 text-sm text-[#F4F4F4] placeholder:text-[#858991]"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="chrome-btn-secondary h-9 rounded-xl px-3.5 text-xs font-medium text-[#B8BBC1] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="chrome-pill-active h-9 rounded-xl px-4 text-xs font-bold text-[#08090B] cursor-pointer"
            >
              Salvar Registro
            </button>
          </div>
        </form>
      )}

      {/* Indicadores */}
      <div className="grid grid-cols-3 gap-3">
        <div
          className="chrome-card rounded-2xl p-3.5"
          style={{ borderLeft: '3px solid #00E5FF' }}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B8BBC1]">Registros</p>
          <p className="mt-1 text-lg font-extrabold tabular-nums text-[#F4F4F4]">{stats.total}</p>
        </div>
        <div
          className="chrome-card rounded-2xl p-3.5"
          style={{ borderLeft: '3px solid #00FF88' }}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B8BBC1]">Média / dia</p>
          <p className="mt-1 text-lg font-extrabold tabular-nums text-[#F4F4F4]">{stats.avg}x</p>
        </div>
        <div
          className="chrome-card rounded-2xl p-3.5"
          style={{ borderLeft: '3px solid #FF35B8' }}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B8BBC1]">Maior dia</p>
          <p className="mt-1 text-lg font-extrabold tabular-nums text-[#FF9CE0]">{stats.max}x</p>
        </div>
      </div>

      {filteredLogs.length > 0 && (
        <div className="chrome-card rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B8BBC1] mb-3">
            Evolução de Idas ao Banheiro
          </p>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={[...filteredLogs].reverse().map((l) => ({
                  date: new Date(String(l.log_date).slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR', {
                    day: '2-digit',
                    month: '2-digit',
                  }),
                  idas: l.bathroom_count,
                  refeicoes: l.meals_text,
                }))}
              >
                <defs>
                  <linearGradient id="crohnGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00E5FF" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#00E5FF" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#B8BBC1' }} stroke="#303238" />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#B8BBC1' }} stroke="#303238" width={24} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0D0E11',
                    border: '1px solid rgba(232,232,232,0.28)',
                    borderRadius: '12px',
                    color: '#F4F4F4',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="idas"
                  stroke="#00E5FF"
                  strokeWidth={2.2}
                  fill="url(#crohnGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {aiAnalysis && (
        <div
          className="chrome-card rounded-2xl p-4 text-xs text-[#F4F4F4] whitespace-pre-wrap"
          style={{ borderLeft: '3px solid #9B5CFF' }}
        >
          {aiAnalysis}
        </div>
      )}

      {/* Filtros e Busca */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por alimento ou data..."
          className="chrome-input h-8 w-56 rounded-xl px-3 text-xs text-[#F4F4F4] placeholder:text-[#858991]"
        />
        {(['7', '14', '30', 'all'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriodFilter(p)}
            className={`h-8 rounded-full px-3.5 text-xs font-semibold cursor-pointer transition-all ${
              periodFilter === p
                ? 'chrome-pill-active text-[#08090B]'
                : 'chrome-btn-secondary text-[#B8BBC1]'
            }`}
          >
            {p === 'all' ? 'Tudo' : `${p} dias`}
          </button>
        ))}
      </div>

      {filteredLogs.length === 0 ? (
        <div className="chrome-card rounded-2xl p-8 text-center text-xs text-[#B8BBC1]">
          Nenhum registro diário ainda.
        </div>
      ) : (
        <div className="chrome-card divide-y divide-white/10 rounded-2xl overflow-hidden">
          {filteredLogs.map((l) => (
            <div key={l.id} className="p-3.5 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold tabular-nums text-[#F4F4F4]">
                    {new Date(String(l.log_date).slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR')}
                  </span>
                  <span className="rounded-full border border-[#FF35B8]/45 bg-[#FF35B8]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#FF9CE0] tabular-nums">
                    {l.bathroom_count}x banheiro
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#B8BBC1]">{l.meals_text}</p>
                {l.notes && <p className="mt-0.5 text-[11px] text-[#858991]">{l.notes}</p>}
              </div>
              <button
                type="button"
                onClick={() => handleDelete(l.id)}
                className="p-1 text-[#858991] hover:text-[#FF35B8] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
