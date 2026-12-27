import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, Dumbbell, RefreshCw, Sparkles, Webhook, X } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useFamily } from '../contexts/FamilyContext'
import { PhysicalActivitySummary } from '../components/PhysicalActivitySummary'
import { WorkoutImportModal } from '../components/WorkoutImportModal'
import type { AgendaItem, WorkoutMetric } from '../types/database'

export function AtividadeFisicaPage() {
  const { user } = useAuth()
  const { folders } = useFamily()
  const [items, setItems] = useState<AgendaItem[]>([])
  const [metrics, setMetrics] = useState<WorkoutMetric[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [showImportModal, setShowImportModal] = useState(false)
  const [showWebhookModal, setShowWebhookModal] = useState(false)

  const loadItems = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setErrorMsg('')
    try {
      const [agendaRes, metricsRes] = await Promise.all([
        fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'load_agenda', userId: user.id }),
        }).then(async (r) => ({ ok: r.ok, data: await r.json() })),
        fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'load_workout_metrics', userId: user.id }),
        }).then(async (r) => ({ ok: r.ok, data: await r.json() })),
      ])
      if (!agendaRes.ok) {
        throw new Error(agendaRes.data?.error || 'Erro ao carregar atividades físicas.')
      }
      if (Array.isArray(agendaRes.data?.rows)) {
        setItems(agendaRes.data.rows as AgendaItem[])
      }
      if (metricsRes.ok && Array.isArray(metricsRes.data?.rows)) {
        setMetrics(metricsRes.data.rows as WorkoutMetric[])
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível carregar os treinos da Agenda.'
      )
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    loadItems()
  }, [loadItems])

  useEffect(() => {
    const onShareAccepted = () => loadItems()
    window.addEventListener('hub:share-accepted', onShareAccepted)
    return () => window.removeEventListener('hub:share-accepted', onShareAccepted)
  }, [loadItems])

  return (
    <div className="space-y-4">
      <div className="chrome-panel rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#2979FF]/60 bg-gradient-to-b from-[#1E2B48] to-[#0D121E]"
            style={{ boxShadow: '0 0 18px -6px rgba(41,121,255,0.7), inset 0 1px 1px rgba(255,255,255,0.28)' }}
          >
            <Dumbbell className="h-5 w-5 text-[#66A3FF]" strokeWidth={2.1} />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight bg-gradient-to-b from-[#FFFFFF] via-[#E8E8E8] to-[#9EA3AC] bg-clip-text text-transparent">
              Atividade Física
            </h1>
            <p className="text-xs text-[#B8BBC1] mt-0.5">
              Compilado automático dos seus treinos registrados na categoria Atividade Física da Agenda.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="chrome-pill-active inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold text-[#08090B] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2.2} />
            <span>Importar Print (IA)</span>
          </button>
          <button
            type="button"
            onClick={() => setShowWebhookModal(true)}
            title="Sincronização automática Android (Webhook)"
            className="chrome-btn-secondary inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#E8E8E8] cursor-pointer"
          >
            <Webhook className="h-3.5 w-3.5 text-[#00FF88]" strokeWidth={2} />
            <span className="hidden sm:inline">Webhook Auto</span>
          </button>
          <button
            type="button"
            onClick={loadItems}
            disabled={loading}
            title="Atualizar dados"
            aria-label="Atualizar dados"
            className="chrome-btn-secondary inline-flex h-9 w-9 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={2} />
          </button>
          <Link
            to="/agenda"
            className="chrome-btn-secondary inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-[#E8E8E8]"
          >
            <Calendar className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Ir para Agenda</span>
          </Link>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#FF334F]/45 bg-[#FF334F]/15 px-4 py-3 text-xs font-semibold text-[#FF99A8]">
          {errorMsg}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="chrome-card rounded-2xl p-8 text-center text-sm text-[#B8BBC1]">
          Carregando seu compilado de atividade física...
        </div>
      ) : (
        <PhysicalActivitySummary items={items} folders={folders} metrics={metrics} />
      )}

      {showWebhookModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          onClick={() => setShowWebhookModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="chrome-panel w-full max-w-lg rounded-2xl p-5 text-[#F4F4F4] space-y-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Webhook className="h-4 w-4 text-[#00FF88]" />
                <h3 className="text-sm font-extrabold text-[#F5F6F7]">
                  Sincronização Automática (Samsung Health / Android)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowWebhookModal(false)}
                aria-label="Fechar"
                className="chrome-btn-secondary flex h-7 w-7 items-center justify-center rounded-full cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="text-xs text-[#B8BBC1] leading-relaxed">
              Configure seu app de automação no Android (MacroDroid, Tasker ou Health Connect) para enviar cada treino finalizado para o endpoint abaixo:
            </p>
            <div className="rounded-xl bg-[#101216] border border-[#C0C0C0]/25 p-3 text-[11px] font-mono text-[#00E5FF] break-all">
              POST {window.location.origin}/api/webhooks/workout-sync
            </div>
            <div className="rounded-xl bg-[#101216] border border-[#C0C0C0]/25 p-3 text-[11px] font-mono text-[#D4D8DF] whitespace-pre-wrap">
{`Authorization: Bearer <WORKOUT_SYNC_TOKEN>
Content-Type: application/json

{
  "date": "2026-12-27",
  "activity_name": "Beach Tennis",
  "duration_minutes": 80,
  "calories_kcal": 480,
  "avg_heart_rate": 142,
  "external_id": "sh-2026-12-27-beach-tennis-80"
}`}
            </div>
            <p className="text-[11px] text-[#8E95A3]">
              O envio é idempotente por <code>external_id</code>, cria automaticamente o treino na Agenda e soma duração, calorias e FC média no compilado.
            </p>
          </div>
        </div>
      )}

      {user && (
        <WorkoutImportModal
          open={showImportModal}
          onClose={() => setShowImportModal(false)}
          userId={user.id}
          folders={folders}
          existingItems={items}
          onImported={loadItems}
        />
      )}
    </div>
  )
}
