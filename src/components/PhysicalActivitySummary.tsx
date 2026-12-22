import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Calendar, CheckCircle2, Clock, Dumbbell, Flame, X } from 'lucide-react'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { AgendaItem, Folder } from '../types/database'

type PeriodKey = 'month' | 'last30' | 'year' | 'all'

interface ActivityGroup {
  key: string
  label: string
  count: number
  completedCount: number
  totalCount: number
  items: AgendaItem[]
}

const PERIOD_OPTIONS: Array<{ key: PeriodKey; label: string; suffix: string }> = [
  { key: 'month', label: 'Mês vigente', suffix: 'no mês' },
  { key: 'last30', label: 'Últimos 30 dias', suffix: 'nos últimos 30 dias' },
  { key: 'year', label: 'Ano vigente', suffix: 'no ano' },
  { key: 'all', label: 'Tudo', suffix: 'no total' },
]

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
}

function formatDisplayTitle(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ')
  if (!cleaned) return 'Atividade'
  if (cleaned === cleaned.toUpperCase() && cleaned.length > 3) {
    return cleaned
      .toLowerCase()
      .replace(/(^|\s)\S/g, (ch) => ch.toUpperCase())
  }
  return cleaned
}

function isInPeriod(dateStr: string, period: PeriodKey, now: Date): boolean {
  if (period === 'all') return true
  const dt = new Date(dateStr)
  if (Number.isNaN(dt.getTime())) return false

  if (period === 'month') {
    return dt.getFullYear() === now.getFullYear() && dt.getMonth() === now.getMonth()
  }
  if (period === 'year') {
    return dt.getFullYear() === now.getFullYear()
  }
  // last30
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29, 0, 0, 0, 0)
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  return dt >= start && dt <= end
}

export function PhysicalActivitySummary({
  items,
  folders,
}: {
  items: AgendaItem[]
  folders: Folder[]
}) {
  const [period, setPeriod] = useState<PeriodKey>('month')
  const [onlyCompleted, setOnlyCompleted] = useState<boolean>(true)
  const [selectedGroup, setSelectedGroup] = useState<ActivityGroup | null>(null)

  const activityFolderIds = useMemo(() => {
    const matched = folders.filter((f) => {
      const norm = normalizeText(f.name)
      return norm === 'atividade fisica' || norm.includes('atividade fisica')
    })
    return new Set(matched.map((f) => f.id))
  }, [folders])

  const accentColor = useMemo(() => {
    const folder = folders.find((f) => activityFolderIds.has(f.id))
    return folder?.color || '#2979FF'
  }, [folders, activityFolderIds])

  const { groups, totalShown, totalCompleted, totalScheduled } = useMemo(() => {
    const now = new Date()
    const inCategoryAndPeriod = items.filter((item) => {
      if (item.source_type === 'list') return false
      if (!item.folder_id || !activityFolderIds.has(item.folder_id)) return false
      if (!item.start_at) return false
      return isInPeriod(item.start_at, period, now)
    })

    const completedInPeriod = inCategoryAndPeriod.filter((i) => i.is_completed)
    const activeItems = onlyCompleted ? completedInPeriod : inCategoryAndPeriod

    const map = new Map<string, ActivityGroup>()
    for (const item of activeItems) {
      const key = normalizeText(item.title || 'atividade')
      const existing = map.get(key)
      if (existing) {
        existing.count += 1
        if (item.is_completed) existing.completedCount += 1
        existing.totalCount += 1
        existing.items.push(item)
      } else {
        map.set(key, {
          key,
          label: formatDisplayTitle(item.title || 'Atividade'),
          count: 1,
          completedCount: item.is_completed ? 1 : 0,
          totalCount: 1,
          items: [item],
        })
      }
    }

    const sortedGroups = Array.from(map.values())
      .map((g) => ({
        ...g,
        items: [...g.items].sort(
          (a, b) => new Date(b.start_at).getTime() - new Date(a.start_at).getTime()
        ),
      }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR'))

    return {
      groups: sortedGroups,
      totalShown: activeItems.length,
      totalCompleted: completedInPeriod.length,
      totalScheduled: inCategoryAndPeriod.length,
    }
  }, [items, activityFolderIds, period, onlyCompleted])

  const periodSuffix = PERIOD_OPTIONS.find((p) => p.key === period)?.suffix || ''
  const chartData = useMemo(
    () =>
      groups.slice(0, 8).map((g) => ({
        name: g.label.length > 18 ? `${g.label.slice(0, 17)}…` : g.label,
        fullName: g.label,
        count: g.count,
      })),
    [groups]
  )

  return (
    <div className="space-y-4">
      {/* Controles: Seletor de período + Toggle concluídos vs todos */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setPeriod(opt.key)}
              className={`h-8 rounded-full px-3.5 text-[11px] font-bold tracking-wide transition-all cursor-pointer ${
                period === opt.key
                  ? 'chrome-pill-active text-[#08090B]'
                  : 'chrome-btn-secondary text-[#B8BBC1]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center rounded-full bg-[#101216]/90 border border-[#C0C0C0]/25 p-0.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setOnlyCompleted(true)}
            className={`h-7 rounded-full px-3 text-[11px] font-bold transition-all cursor-pointer ${
              onlyCompleted
                ? 'chrome-pill-active text-[#08090B]'
                : 'text-[#9EA4B0] hover:text-[#F4F4F4]'
            }`}
          >
            Apenas concluídos
          </button>
          <button
            type="button"
            onClick={() => setOnlyCompleted(false)}
            className={`h-7 rounded-full px-3 text-[11px] font-bold transition-all cursor-pointer ${
              !onlyCompleted
                ? 'chrome-pill-active text-[#08090B]'
                : 'text-[#9EA4B0] hover:text-[#F4F4F4]'
            }`}
          >
            Todos agendados
          </button>
        </div>
      </div>

      {/* Card Flutuante de Destaque: Total Geral */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="chrome-panel relative overflow-hidden rounded-2xl p-4 sm:p-5"
        style={{
          borderColor: `${accentColor}66`,
          boxShadow: `0 0 28px -10px ${accentColor}66, 0 18px 40px -20px rgba(0,0,0,0.95)`,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border"
              style={{
                background: `linear-gradient(135deg, ${accentColor}30, rgba(16,18,22,0.95))`,
                borderColor: `${accentColor}88`,
                boxShadow: `0 0 20px -4px ${accentColor}80`,
              }}
            >
              <Flame className="h-6 w-6" style={{ color: accentColor }} strokeWidth={2.1} />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#9EA4B0]">
                Compilado de Atividade Física
              </p>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-black tracking-tight text-[#FFFFFF] tabular-nums">
                  {totalShown}
                </span>
                <span className="text-sm font-semibold text-[#D4D8DF]">
                  {totalShown === 1 ? 'treino' : 'treinos'} {periodSuffix}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-[#101216]/90 border border-[#C0C0C0]/25 px-3.5 py-2 text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E95A3]">
                Feitos / Total
              </p>
              <p className="text-sm font-extrabold text-[#F5F6F7] tabular-nums">
                <span className="text-[#00FF88]">{totalCompleted}</span>
                <span className="text-[#8E95A3]"> / {totalScheduled}</span>
              </p>
            </div>
            <div className="rounded-xl bg-[#101216]/90 border border-[#C0C0C0]/25 px-3.5 py-2 text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E95A3]">
                Modalidades
              </p>
              <p className="text-sm font-extrabold text-[#F5F6F7] tabular-nums">
                {groups.length}
              </p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Estado vazio */}
      {groups.length === 0 ? (
        <div className="chrome-card rounded-2xl px-5 py-9 text-center space-y-2">
          <Dumbbell className="h-7 w-7 mx-auto text-[#8E95A3]" strokeWidth={1.8} />
          <p className="text-sm font-semibold text-[#F4F4F4]">
            {onlyCompleted && totalScheduled > 0
              ? `Você tem ${totalScheduled} treino(s) agendado(s) ${periodSuffix}, mas nenhum marcado como concluído.`
              : `Nenhuma atividade física encontrada ${periodSuffix}.`}
          </p>
          <p className="text-xs text-[#858991]">
            Os compromissos da categoria <strong>Atividade Física</strong> na sua Agenda são agrupados aqui automaticamente.
          </p>
          {onlyCompleted && totalScheduled > 0 && (
            <button
              type="button"
              onClick={() => setOnlyCompleted(false)}
              className="chrome-pill-active mt-1 inline-flex h-8 items-center rounded-full px-4 text-xs font-bold text-[#08090B] cursor-pointer"
            >
              Ver todos agendados ({totalScheduled})
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Gráfico compacto de barras horizontais (Recharts) */}
          {chartData.length > 1 && (
            <div className="chrome-card rounded-2xl p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#9EA4B0] mb-3">
                Comparativo por modalidade
              </p>
              <div style={{ width: '100%', height: Math.max(140, chartData.length * 34) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    layout="vertical"
                    margin={{ top: 2, right: 20, left: 6, bottom: 2 }}
                  >
                    <XAxis type="number" allowDecimals={false} hide />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={120}
                      tick={{ fill: '#D4D8DF', fontSize: 11, fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                      contentStyle={{
                        backgroundColor: '#0D0E11',
                        border: `1px solid ${accentColor}`,
                        borderRadius: '12px',
                        color: '#F5F6F7',
                        fontSize: '12px',
                      }}
                      formatter={(value: any) => [`${value}x`, 'Treinos']}
                      labelFormatter={(_label: any, payload: any) =>
                        payload?.[0]?.payload?.fullName || _label
                      }
                    />
                    <Bar dataKey="count" radius={[0, 8, 8, 0]} barSize={16}>
                      {chartData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={idx === 0 ? accentColor : `${accentColor}BB`}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Lista de modalidades em cards flutuantes */}
          <div className="space-y-2.5">
            {groups.map((group, idx) => {
              const pct = totalShown > 0 ? Math.round((group.count / totalShown) * 100) : 0
              return (
                <motion.button
                  key={group.key}
                  type="button"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(idx * 0.04, 0.28) }}
                  whileHover={{ y: -2, scale: 1.005 }}
                  onClick={() => setSelectedGroup(group)}
                  className="chrome-card w-full text-left rounded-2xl px-4 py-3.5 transition-all cursor-pointer border border-[#C0C0C0]/25 hover:border-[#E8EAED]/60"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-xs font-black"
                        style={{
                          backgroundColor: `${accentColor}22`,
                          color: accentColor,
                          border: `1px solid ${accentColor}55`,
                        }}
                      >
                        {idx + 1}
                      </span>
                      <span className="text-sm font-bold text-[#F5F6F7] truncate">
                        {group.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-semibold text-[#8E95A3] tabular-nums">
                        {pct}%
                      </span>
                      <span
                        className="inline-flex items-center justify-center rounded-full px-2.5 py-0.5 text-xs font-black tabular-nums"
                        style={{
                          backgroundColor: `${accentColor}24`,
                          color: '#FFFFFF',
                          border: `1px solid ${accentColor}99`,
                          boxShadow: `0 0 12px -3px ${accentColor}`,
                        }}
                      >
                        {group.count}x
                      </span>
                    </div>
                  </div>

                  {/* Barra de progresso proporcional */}
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(pct, 4)}%` }}
                      transition={{ duration: 0.45, ease: 'easeOut' }}
                      className="h-full rounded-full"
                      style={{
                        background: `linear-gradient(90deg, ${accentColor}, #00E5FF)`,
                        boxShadow: `0 0 10px ${accentColor}99`,
                      }}
                    />
                  </div>
                </motion.button>
              )
            })}
          </div>
        </>
      )}

      {/* Modal de datas da modalidade selecionada */}
      {selectedGroup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => setSelectedGroup(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="chrome-panel w-full max-w-md rounded-2xl p-5 max-h-[85vh] flex flex-col"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/10">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#9EA4B0]">
                  Histórico da modalidade
                </p>
                <h3 className="mt-0.5 text-base font-extrabold text-[#FFFFFF]">
                  {selectedGroup.label}{' '}
                  <span style={{ color: accentColor }}>({selectedGroup.count}x)</span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGroup(null)}
                aria-label="Fechar"
                className="chrome-btn-secondary flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex-1 overflow-y-auto space-y-2 pr-1">
              {selectedGroup.items.map((ev) => {
                const dt = new Date(ev.start_at)
                const dateLabel = dt.toLocaleDateString('pt-BR', {
                  weekday: 'short',
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                })
                const timeLabel = ev.all_day
                  ? 'Dia inteiro'
                  : dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
                return (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#101216]/90 border border-[#C0C0C0]/20 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-[#F5F6F7] capitalize">
                        <Calendar className="h-3.5 w-3.5 text-[#00E5FF] shrink-0" />
                        <span>{dateLabel}</span>
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#9EA4B0]">
                        <Clock className="h-3 w-3 shrink-0" />
                        <span>{timeLabel}</span>
                        {ev.location && <span className="truncate">• {ev.location}</span>}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold shrink-0 ${
                        ev.is_completed
                          ? 'bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/40'
                          : 'bg-white/10 text-[#C0C0C0] border border-white/20'
                      }`}
                    >
                      {ev.is_completed && <CheckCircle2 className="h-3 w-3" />}
                      {ev.is_completed ? 'Concluído' : 'Agendado'}
                    </span>
                  </div>
                )
              })}
            </div>

            <div className="mt-4 flex justify-end pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setSelectedGroup(null)}
                className="chrome-btn-secondary rounded-full px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
