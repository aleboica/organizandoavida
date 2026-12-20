import { useEffect, useState } from 'react'
import { BellRing, Calendar, Check, Clock, HeartPulse, ListTodo, Send, Users, Wallet, X } from 'lucide-react'
import { useFamily } from '../contexts/FamilyContext'
import {
  useFamilyShare,
  type FamilyShareRecord,
  type ShareableItemInput,
  type ShareRecordType,
  type ShareSourceModule,
} from '../contexts/FamilyShareContext'

const RECORD_TYPE_LABELS: Record<ShareRecordType, string> = {
  event: 'Compromisso',
  task: 'Tarefa',
  appointment: 'Consulta',
  exam: 'Exame',
  medication: 'Medicamento',
  record: 'Receita / Prontuário',
  financial_entry: 'Lançamento Financeiro',
}

const DESTINATION_LABELS: Record<string, string> = {
  'agenda:event': 'Agenda',
  'listas:task': 'Listas',
  'saude:appointment': 'Saúde • Consultas e Exames',
  'saude:exam': 'Saúde • Consultas e Exames',
  'saude:medication': 'Saúde • Medicações',
  'saude:record': 'Saúde • Receitas e Prontuário',
  'financeiro:financial_entry': 'Financeiro',
}

function getDestinationLabel(mod: ShareSourceModule, type: ShareRecordType): string {
  return DESTINATION_LABELS[`${mod}:${type}`] || mod
}

function ModuleIcon({ mod }: { mod: ShareSourceModule }) {
  if (mod === 'agenda') return <Calendar className="h-3.5 w-3.5 text-[#00E5FF]" />
  if (mod === 'listas') return <ListTodo className="h-3.5 w-3.5 text-[#9B5CFF]" />
  if (mod === 'saude') return <HeartPulse className="h-3.5 w-3.5 text-[#00FF88]" />
  return <Wallet className="h-3.5 w-3.5 text-[#B5FF00]" />
}

function formatShareDate(raw?: string | null): string | null {
  if (!raw) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-')
    return `${d}/${m}/${y}`
  }
  const dt = new Date(raw)
  if (Number.isNaN(dt.getTime())) return raw
  return dt.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function ShareWithFamilyButton({
  item,
  size = 'sm',
  className = '',
}: {
  item: ShareableItemInput
  size?: 'xs' | 'sm'
  className?: string
}) {
  const { openShareModal, getSentStatusForRecord } = useFamilyShare()
  const existing = getSentStatusForRecord(item.sourceModule, item.sourceRecordId)
  const hasPending = existing.some((s) => s.status === 'pending')
  const hasAccepted = existing.some((s) => s.status === 'accepted')

  const dimClass = size === 'xs' ? 'h-6 w-6' : 'h-7 w-7'
  const iconClass = size === 'xs' ? 'h-3 w-3' : 'h-3.5 w-3.5'

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        openShareModal(item)
      }}
      title="Compartilhar com a família"
      aria-label="Compartilhar com a família"
      className={`relative inline-flex ${dimClass} shrink-0 items-center justify-center rounded-full bg-[#14161B]/90 border border-[#C0C0C0]/45 text-[#E8EAED] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_2px_8px_rgba(0,0,0,0.45)] hover:border-[#FFFFFF]/80 hover:text-white hover:shadow-[0_0_12px_rgba(232,234,237,0.35)] transition-all duration-150 cursor-pointer ${className}`}
    >
      <Users className={iconClass} strokeWidth={1.9} />
      {(hasPending || hasAccepted) && (
        <span
          className={`absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full border border-[#08090B] ${
            hasPending ? 'bg-[#FFE600]' : 'bg-[#00FF88]'
          }`}
        />
      )}
    </button>
  )
}

export function SendFamilyShareModal() {
  const { connections } = useFamily()
  const { activeShareItem, closeShareModal, sendShare, cancelShare, getSentStatusForRecord } =
    useFamilyShare()

  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [cancellingId, setCancellingId] = useState<string | null>(null)

  useEffect(() => {
    setSelectedIds([])
    setFeedback(null)
    setSending(false)
  }, [activeShareItem?.sourceRecordId, activeShareItem?.sourceModule])

  if (!activeShareItem) return null

  const activeConnections = connections.filter((c) => c.status === 'accepted')
  const sentHistory = getSentStatusForRecord(
    activeShareItem.sourceModule,
    activeShareItem.sourceRecordId
  )

  function toggleRecipient(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  async function handleSend() {
    if (!activeShareItem || selectedIds.length === 0) return
    setSending(true)
    setFeedback(null)
    try {
      const recipients = activeConnections
        .filter((c) => selectedIds.includes(c.id))
        .map((c) => ({
          connectionId: c.id,
          email: c.connected_email,
          nickname: c.nickname,
        }))
      const result = await sendShare(activeShareItem, recipients)
      if (result.createdCount > 0) {
        const dupNote =
          result.skippedDuplicates.length > 0
            ? ` (${result.skippedDuplicates.join(', ')} já possui convite pendente)`
            : ''
        setFeedback({
          type: 'ok',
          text: `Convite enviado com sucesso!${dupNote}`,
        })
        setSelectedIds([])
      } else if (result.skippedDuplicates.length > 0) {
        setFeedback({
          type: 'err',
          text: `Já existe um convite pendente para ${result.skippedDuplicates.join(', ')}.`,
        })
      }
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'Erro ao enviar compartilhamento.',
      })
    } finally {
      setSending(false)
    }
  }

  async function handleCancel(shareId: string) {
    setCancellingId(shareId)
    try {
      await cancelShare(shareId)
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Erro ao cancelar convite.' })
    } finally {
      setCancellingId(null)
    }
  }

  const statusBadge = (status: FamilyShareRecord['status']) => {
    if (status === 'accepted') {
      return (
        <span className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/40">
          Aceito
        </span>
      )
    }
    if (status === 'rejected') {
      return (
        <span className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-[#FF334F]/15 text-[#FF334F] border border-[#FF334F]/40">
          Recusado
        </span>
      )
    }
    if (status === 'cancelled') {
      return (
        <span className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-white/10 text-[#9CA3AF] border border-white/20">
          Cancelado
        </span>
      )
    }
    return (
      <span className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-[#FFE600]/15 text-[#FFE600] border border-[#FFE600]/40">
        Pendente
      </span>
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={closeShareModal}
    >
      <div
        className="chrome-panel w-full max-w-md rounded-2xl p-5 shadow-[0_24px_60px_rgba(0,0,0,0.85)] max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-b from-[#2A2D35] to-[#13151A] border border-[#D4D8DF]/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]">
              <Users className="h-4 w-4 text-[#F5F6F7]" strokeWidth={2} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold tracking-wide text-[#F5F6F7]">
                COMPARTILHAR COM A FAMÍLIA
              </h3>
              <p className="text-[11px] text-[#A8ADB8]">
                Destino: {getDestinationLabel(activeShareItem.sourceModule, activeShareItem.recordType)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeShareModal}
            aria-label="Fechar"
            className="chrome-btn-secondary flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Resumo do item */}
        <div className="mt-4 rounded-xl bg-[#101216]/90 border border-[#C0C0C0]/25 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <ModuleIcon mod={activeShareItem.sourceModule} />
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1]">
              {RECORD_TYPE_LABELS[activeShareItem.recordType]}
            </span>
          </div>
          <p className="mt-1 text-sm font-bold text-[#F5F6F7] line-clamp-2">
            {activeShareItem.title}
          </p>
          {activeShareItem.eventDate && (
            <p className="mt-1 flex items-center gap-1 text-[11px] text-[#9EA4B0]">
              <Clock className="h-3 w-3" />
              {formatShareDate(activeShareItem.eventDate)}
            </p>
          )}
        </div>

        {/* Lista de familiares conectados */}
        <div className="mt-4 flex-1 overflow-y-auto space-y-2 pr-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#A8ADB8]">
            Familiares conectados
          </p>

          {activeConnections.length === 0 ? (
            <div className="rounded-xl border border-[#C0C0C0]/20 bg-[#101216]/70 p-3.5 text-xs text-[#A8ADB8]">
              Nenhum familiar conectado ainda. Use o botão <strong className="text-[#F5F6F7]">Família</strong> no topo para conectar alguém primeiro.
            </div>
          ) : (
            activeConnections.map((conn) => {
              const isSelected = selectedIds.includes(conn.id)
              return (
                <button
                  key={conn.id}
                  type="button"
                  onClick={() => toggleRecipient(conn.id)}
                  className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left transition-all cursor-pointer border ${
                    isSelected
                      ? 'bg-[#1D222B] border-[#E8EAED] shadow-[0_0_16px_rgba(232,234,237,0.22)]'
                      : 'bg-[#121419]/80 border-[#C0C0C0]/20 hover:border-[#C0C0C0]/45'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#3A3E48] to-[#1A1D24] border border-[#D4D8DF]/40 text-xs font-extrabold text-white">
                      {(conn.nickname || conn.connected_email).slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#F5F6F7] truncate">{conn.nickname}</p>
                      <p className="text-[11px] text-[#9EA4B0] truncate">{conn.connected_email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/35">
                      Conectado
                    </span>
                    <div
                      className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                        isSelected
                          ? 'bg-[#E8EAED] border-white text-[#08090B]'
                          : 'border-[#C0C0C0]/40 bg-transparent'
                      }`}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5" strokeWidth={2.8} />}
                    </div>
                  </div>
                </button>
              )
            })
          )}

          {/* Histórico / Status de envios deste registro */}
          {sentHistory.length > 0 && (
            <div className="pt-3 border-t border-[#C0C0C0]/15 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#A8ADB8]">
                Status dos envios deste item
              </p>
              {sentHistory.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#101216]/80 border border-[#C0C0C0]/15 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#E8EAED] truncate">
                      {s.recipient_name}
                    </p>
                    <p className="text-[10px] text-[#8E95A3] truncate">{s.recipient_email}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {statusBadge(s.status)}
                    {s.status === 'pending' && (
                      <button
                        type="button"
                        disabled={cancellingId === s.id}
                        onClick={() => handleCancel(s.id)}
                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-[#FF6B7E] border border-[#FF334F]/40 hover:bg-[#FF334F]/15 transition cursor-pointer disabled:opacity-50"
                      >
                        {cancellingId === s.id ? '...' : 'Cancelar'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {feedback && (
          <div
            className={`mt-3 rounded-xl px-3 py-2 text-xs font-semibold border ${
              feedback.type === 'ok'
                ? 'bg-[#00FF88]/10 text-[#00FF88] border-[#00FF88]/40'
                : 'bg-[#FF334F]/10 text-[#FF8A9B] border-[#FF334F]/40'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="mt-4 flex items-center justify-end gap-2 pt-2 border-t border-[#C0C0C0]/15">
          <button
            type="button"
            onClick={closeShareModal}
            className="chrome-btn-secondary rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
          >
            Fechar
          </button>
          <button
            type="button"
            disabled={sending || selectedIds.length === 0}
            onClick={handleSend}
            className="chrome-pill-active inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Send className="h-3.5 w-3.5" />
            {sending ? 'Enviando...' : 'ENVIAR CONVITE'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function ReceivedFamilySharesModal() {
  const { receivedPending, showReceivedModal, setShowReceivedModal, respondShare } =
    useFamilyShare()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  if (!showReceivedModal || receivedPending.length === 0) return null

  const count = receivedPending.length
  const headline =
    count === 1
      ? 'VOCÊ RECEBEU UM COMPARTILHAMENTO!'
      : `${count} COMPARTILHAMENTOS AGUARDANDO SUA RESPOSTA`

  async function handleDecision(id: string, decision: 'accepted' | 'rejected') {
    setBusyId(id)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      await respondShare(id, decision)
      setSuccessMsg(
        decision === 'accepted'
          ? 'Item aceito e adicionado à sua conta!'
          : 'Compartilhamento recusado.'
      )
    } catch (err: any) {
      setErrorMsg(err?.message || 'Não foi possível processar sua decisão.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="chrome-panel w-full max-w-lg rounded-2xl p-5 sm:p-6 shadow-[0_0_50px_rgba(0,255,136,0.12),0_28px_70px_rgba(0,0,0,0.92)] max-h-[90vh] flex flex-col border-2 border-[#D4D8DF]/60">
        {/* Cabeçalho destacado */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b from-[#2E323B] to-[#111318] border border-[#00FF88]/60 shadow-[0_0_20px_rgba(0,255,136,0.28),inset_0_1px_0_rgba(255,255,255,0.3)]">
              <BellRing className="h-5 w-5 text-[#00FF88]" strokeWidth={2.1} />
            </div>
            <div>
              <span className="inline-flex items-center rounded-full bg-[#00FF88]/15 border border-[#00FF88]/45 px-2.5 py-0.5 text-[10px] font-extrabold tracking-widest text-[#00FF88]">
                NOVO COMPARTILHAMENTO
              </span>
              <h2 className="mt-1.5 text-base sm:text-lg font-black tracking-tight bg-gradient-to-b from-[#FFFFFF] via-[#E8E8E8] to-[#A4AAB4] bg-clip-text text-transparent">
                {headline}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowReceivedModal(false)}
            aria-label="Fechar por enquanto"
            title="Fechar (os convites continuam pendentes no sino)"
            className="chrome-btn-secondary flex h-8 w-8 shrink-0 items-center justify-center rounded-full cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs text-[#A8ADB8]">
          Ao aceitar, uma cópia independente será adicionada ao módulo correspondente na sua conta.
          Fechar esta janela mantém os convites pendentes no sino de notificações.
        </p>

        {errorMsg && (
          <div className="mt-3 rounded-xl bg-[#FF334F]/15 border border-[#FF334F]/45 px-3 py-2 text-xs font-semibold text-[#FF99A8]">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="mt-3 rounded-xl bg-[#00FF88]/12 border border-[#00FF88]/45 px-3 py-2 text-xs font-semibold text-[#00FF88]">
            {successMsg}
          </div>
        )}

        {/* Lista de convites com rolagem interna */}
        <div className="mt-4 flex-1 overflow-y-auto space-y-3 pr-1">
          {receivedPending.map((share) => {
            const isBusy = busyId === share.id
            const formattedDate = formatShareDate(share.event_date)
            return (
              <div
                key={share.id}
                className="rounded-2xl bg-[#101216]/95 border border-[#C0C0C0]/35 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#D4D8DF]">
                    <ModuleIcon mod={share.source_module} />
                    {RECORD_TYPE_LABELS[share.record_type]} •{' '}
                    <span className="text-[#9EA4B0]">
                      {getDestinationLabel(share.source_module, share.record_type)}
                    </span>
                  </span>
                  <span className="text-[11px] text-[#9EA4B0]">
                    De: <strong className="text-[#F5F6F7]">{share.sender_name}</strong>
                  </span>
                </div>

                <h3 className="mt-2 text-sm sm:text-base font-extrabold text-[#FFFFFF]">
                  {share.title}
                </h3>

                {formattedDate && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-[#00E5FF]">
                    <Clock className="h-3.5 w-3.5" />
                    {formattedDate}
                  </p>
                )}

                {share.summary && (
                  <p className="mt-1.5 text-xs text-[#B8BBC1] leading-relaxed">{share.summary}</p>
                )}

                <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDecision(share.id, 'accepted')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black tracking-wide bg-[#00FF88] text-[#06120B] shadow-[0_0_22px_rgba(0,255,136,0.42)] hover:brightness-110 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" strokeWidth={2.6} />
                    {isBusy ? 'Adicionando...' : 'ACEITAR E ADICIONAR'}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDecision(share.id, 'rejected')}
                    className="chrome-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    RECUSAR
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
