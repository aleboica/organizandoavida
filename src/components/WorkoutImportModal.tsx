import { useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Clock,
  Dumbbell,
  Flame,
  ImagePlus,
  MapPin,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { DatePicker } from './ui/DatePicker'
import { TimePicker } from './ui/TimePicker'
import { getLocalDateString } from '../lib/localDate'
import type { AgendaItem, Folder } from '../types/database'

type WorkoutSource = 'Samsung Health' | 'Wellhub (GP)' | 'TotalPass (TP)' | 'Outro'

interface ExtractedWorkoutDraft {
  id: string
  selected: boolean
  title: string
  date: string
  time: string
  duration_minutes: number
  calories: number
  location: string
  source: WorkoutSource
  notes: string
  isDuplicate: boolean
}

const SOURCE_OPTIONS: Array<{ value: WorkoutSource; short: string }> = [
  { value: 'Samsung Health', short: 'Samsung Health' },
  { value: 'Wellhub (GP)', short: 'Wellhub (GP)' },
  { value: 'TotalPass (TP)', short: 'TotalPass (TP)' },
  { value: 'Outro', short: 'Avulso' },
]

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
}

function normalizeSource(raw?: string): WorkoutSource {
  const n = normalizeText(raw || '')
  if (n.includes('samsung')) return 'Samsung Health'
  if (n.includes('wellhub') || n.includes('gympass') || n === 'gp') return 'Wellhub (GP)'
  if (n.includes('totalpass') || n === 'tp') return 'TotalPass (TP)'
  return 'Outro'
}

export function WorkoutImportModal({
  open,
  onClose,
  userId,
  folders,
  existingItems,
  onImported,
}: {
  open: boolean
  onClose: () => void
  userId: string
  folders: Folder[]
  existingItems: AgendaItem[]
  onImported: () => Promise<void>
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<'upload' | 'review'>('upload')
  const [sourceHint, setSourceHint] = useState<'auto' | WorkoutSource>('auto')
  const [fileName, setFileName] = useState('')
  const [mimeType, setMimeType] = useState('')
  const [imageBase64, setImageBase64] = useState('')
  const [previewUrl, setPreviewUrl] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [uncertainNotes, setUncertainNotes] = useState('')
  const [detectedSource, setDetectedSource] = useState('')
  const [drafts, setDrafts] = useState<ExtractedWorkoutDraft[]>([])
  const [markCompleted, setMarkCompleted] = useState(true)
  const [doneMsg, setDoneMsg] = useState('')

  const activityFolder = useMemo(
    () =>
      folders.find((f) => {
        const norm = normalizeText(f.name)
        return norm === 'atividade fisica' || norm.includes('atividade fisica')
      }) || null,
    [folders]
  )

  const existingKeys = useMemo(() => {
    const keys = new Set<string>()
    for (const item of existingItems) {
      if (item.source_type === 'list' || !item.start_at) continue
      if (activityFolder && item.folder_id !== activityFolder.id) continue
      const dt = new Date(item.start_at)
      if (Number.isNaN(dt.getTime())) continue
      const ymd = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
        dt.getDate()
      ).padStart(2, '0')}`
      keys.add(`${normalizeText(item.title || '')}::${ymd}`)
    }
    return keys
  }, [existingItems, activityFolder])

  if (!open) return null

  function resetAll() {
    setStep('upload')
    setFileName('')
    setMimeType('')
    setImageBase64('')
    setPreviewUrl('')
    setAnalyzing(false)
    setSaving(false)
    setErrorMsg('')
    setUncertainNotes('')
    setDetectedSource('')
    setDrafts([])
    setDoneMsg('')
    setMarkCompleted(true)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function handleClose() {
    resetAll()
    onClose()
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setErrorMsg('')
    setDoneMsg('')
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = String(reader.result || '')
      const commaIdx = dataUrl.indexOf(',')
      const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : ''
      setFileName(file.name)
      setMimeType(file.type || 'image/jpeg')
      setImageBase64(b64)
      setPreviewUrl(file.type.startsWith('image/') ? dataUrl : '')
    }
    reader.readAsDataURL(file)
  }

  async function handleAnalyze() {
    if (!imageBase64) {
      setErrorMsg('Selecione um print, foto ou PDF primeiro.')
      return
    }
    setAnalyzing(true)
    setErrorMsg('')
    setDoneMsg('')
    try {
      const hintText =
        sourceHint !== 'auto' ? `Origem provável do print/documento: ${sourceHint}.` : ''
      const res = await fetch('/api/extrair-documento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'atividade_fisica_imagem',
          imageBase64,
          mimeType,
          texto: hintText,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || 'Falha ao analisar a imagem com IA.')
      }
      const payload = json.data || json
      const rawWorkouts = Array.isArray(payload.workouts) ? payload.workouts : []
      if (rawWorkouts.length === 0) {
        throw new Error(
          'Nenhum treino ou check-in foi identificado nesta imagem. Tente um print mais nítido ou com as datas visíveis.'
        )
      }

      const fallbackDate = getLocalDateString()
      const nextDrafts: ExtractedWorkoutDraft[] = rawWorkouts.map((w: any, idx: number) => {
        const cleanTitle = String(w.title || 'Treino').trim()
        const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(String(w.date || ''))
          ? String(w.date)
          : fallbackDate
        const cleanTime = /^\d{2}:\d{2}$/.test(String(w.time || '')) ? String(w.time) : ''
        const resolvedSource =
          sourceHint !== 'auto' ? sourceHint : normalizeSource(w.source || payload.detected_source)
        const dupKey = `${normalizeText(cleanTitle)}::${cleanDate}`
        const isDuplicate = existingKeys.has(dupKey)

        return {
          id: `${Date.now()}-${idx}`,
          selected: !isDuplicate,
          title: cleanTitle,
          date: cleanDate,
          time: cleanTime,
          duration_minutes: Number(w.duration_minutes) > 0 ? Number(w.duration_minutes) : 0,
          calories: Number(w.calories) > 0 ? Number(w.calories) : 0,
          location: String(w.location || '').trim(),
          source: resolvedSource,
          notes: String(w.notes || '').trim(),
          isDuplicate,
        }
      })

      setDetectedSource(String(payload.detected_source || '').trim())
      setUncertainNotes(String(payload.uncertain_notes || '').trim())
      setDrafts(nextDrafts)
      setStep('review')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao processar arquivo com IA.')
    } finally {
      setAnalyzing(false)
    }
  }

  function updateDraft(id: string, patch: Partial<ExtractedWorkoutDraft>) {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.id !== id) return d
        const next = { ...d, ...patch }
        if (patch.title !== undefined || patch.date !== undefined) {
          next.isDuplicate = existingKeys.has(`${normalizeText(next.title || '')}::${next.date}`)
        }
        return next
      })
    )
  }

  function removeDraft(id: string) {
    setDrafts((prev) => prev.filter((d) => d.id !== id))
  }

  const selectedDrafts = drafts.filter((d) => d.selected && d.title.trim() && d.date)

  async function handleConfirmImport() {
    if (selectedDrafts.length === 0 || saving) return
    setSaving(true)
    setErrorMsg('')
    let importedCount = 0

    try {
      for (const w of selectedDrafts) {
        const hasTime = /^\d{2}:\d{2}$/.test(w.time)
        const startD = new Date(`${w.date}T${hasTime ? w.time : '09:00'}:00`)
        const endD =
          hasTime && w.duration_minutes > 0
            ? new Date(startD.getTime() + w.duration_minutes * 60000)
            : hasTime
            ? new Date(startD.getTime() + 3600000)
            : null

        const detailParts = [
          `Origem: ${w.source}`,
          w.duration_minutes > 0 ? `Duração: ${w.duration_minutes} min` : '',
          w.calories > 0 ? `Calorias: ${w.calories} kcal` : '',
          w.notes || '',
        ].filter(Boolean)

        const createRes = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create_agenda',
            userId,
            payload: {
              title: w.title.trim(),
              description: detailParts.join(' • ') || null,
              location: w.location.trim() || null,
              folder_id: activityFolder?.id || null,
              start_at: startD.toISOString(),
              end_at: endD ? endD.toISOString() : null,
              all_day: !hasTime,
              recurrence_rule: 'none',
              source_type: 'manual',
            },
          }),
        })
        const createData = await createRes.json()
        if (!createRes.ok || !createData.row?.id) {
          throw new Error(createData.error || `Erro ao salvar "${w.title}".`)
        }

        if (markCompleted) {
          await fetch('/api/db', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'update_agenda',
              userId,
              payload: {
                id: createData.row.id,
                is_completed: true,
                completed_at: startD.toISOString(),
              },
            }),
          })
        }

        await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create_workout_metric',
            userId,
            payload: {
              event_id: createData.row.id,
              date: w.date,
              activity_name: w.title.trim(),
              duration_minutes: w.duration_minutes,
              calories_kcal: w.calories,
              avg_heart_rate: null,
              source: w.source === 'Samsung Health' ? 'samsung_health_print' : 'manual',
            },
          }),
        })

        importedCount += 1
      }

      await onImported()
      handleClose()
    } catch (err) {
      if (importedCount > 0) await onImported()
      setErrorMsg(
        err instanceof Error
          ? `${err.message}${importedCount > 0 ? ` (${importedCount} importado(s) antes do erro)` : ''}`
          : 'Erro ao importar treinos.'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4"
      onClick={handleClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="chrome-panel w-full max-w-2xl rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-[#F4F4F4] max-h-[92dvh] flex flex-col"
      >
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="chrome-pill-active flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
              <Sparkles className="h-4 w-4 text-[#08090B]" strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold tracking-tight text-[#F5F6F7]">
                Importar Print com IA
              </h3>
              <p className="text-[11px] text-[#A8ADB8]">
                Samsung Health, Wellhub (GP), TotalPass (TP) ou PDF de atividades. Nada é salvo sem sua confirmação.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar"
            className="chrome-btn-secondary flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3 rounded-xl border border-[#FF334F]/45 bg-[#FF334F]/15 px-3 py-2 text-xs font-semibold text-[#FF99A8]">
            {errorMsg}
          </div>
        )}
        {doneMsg && (
          <div className="mt-3 rounded-xl border border-[#00FF88]/45 bg-[#00FF88]/12 px-3 py-2 text-xs font-semibold text-[#00FF88]">
            {doneMsg}
          </div>
        )}

        {step === 'upload' ? (
          <div className="mt-4 space-y-4 overflow-y-auto pr-1">
            {!activityFolder && (
              <div className="flex items-start gap-2 rounded-xl border border-[#FFE600]/40 bg-[#FFE600]/10 px-3 py-2 text-xs text-[#FFE600]">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Categoria <strong>Atividade Física</strong> não encontrada. Crie-a na Agenda para que os treinos importados sejam contabilizados automaticamente no compilado.
                </span>
              </div>
            )}

            {/* Origem opcional */}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#A8ADB8] mb-2">
                Origem do print (opcional)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: 'auto', label: 'Detectar automaticamente' },
                    { key: 'Samsung Health', label: 'Samsung Health' },
                    { key: 'Wellhub (GP)', label: 'Wellhub (GP)' },
                    { key: 'TotalPass (TP)', label: 'TotalPass (TP)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setSourceHint(opt.key)}
                    className={`h-8 rounded-full px-3 text-xs font-bold transition-all cursor-pointer ${
                      sourceHint === opt.key
                        ? 'chrome-pill-active text-[#08090B]'
                        : 'chrome-btn-secondary text-[#C0C0C0]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Área de upload */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full rounded-2xl border-2 border-dashed border-[#C0C0C0]/35 bg-[#101216]/80 hover:border-[#E8EAED]/65 px-4 py-7 flex flex-col items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <ImagePlus className="h-7 w-7 text-[#D4D8DF]" strokeWidth={1.8} />
              <span className="text-sm font-bold text-[#F5F6F7]">
                {fileName ? 'Trocar arquivo selecionado' : 'Escolher print, foto ou PDF'}
              </span>
              <span className="text-[11px] text-[#8E95A3]">
                Aceita capturas do Samsung Health, histórico do Wellhub/TotalPass ou extrato mensal em PDF
              </span>
            </button>

            {fileName && (
              <div className="flex items-center gap-3 rounded-xl bg-[#101216]/90 border border-[#C0C0C0]/25 p-2.5">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Pré-visualização do print"
                    className="h-16 w-16 rounded-lg object-cover border border-white/15 shrink-0"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-[#1A1D24] border border-white/15 shrink-0">
                    <Dumbbell className="h-6 w-6 text-[#66A3FF]" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#F5F6F7] truncate">{fileName}</p>
                  <p className="text-[11px] text-[#8E95A3] mt-0.5">
                    Pronto para análise com IA. Você poderá revisar cada treino antes de salvar.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFileName('')
                    setImageBase64('')
                    setPreviewUrl('')
                    if (fileInputRef.current) fileInputRef.current.value = ''
                  }}
                  aria-label="Remover arquivo"
                  className="chrome-btn-secondary flex h-7 w-7 shrink-0 items-center justify-center rounded-full cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={handleClose}
                className="chrome-btn-secondary h-9 rounded-full px-4 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!imageBase64 || analyzing}
                onClick={handleAnalyze}
                className="chrome-pill-active inline-flex h-9 items-center gap-1.5 rounded-full px-5 text-xs font-extrabold text-[#08090B] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{analyzing ? 'Analisando...' : 'Analisar com IA'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex-1 min-h-0 flex flex-col gap-3">
            {/* Resumo e toggles */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#F5F6F7]">
                  {drafts.length} {drafts.length === 1 ? 'treino identificado' : 'treinos identificados'}
                </span>
                {detectedSource && (
                  <span className="rounded-full bg-[#2979FF]/20 border border-[#2979FF]/50 px-2.5 py-0.5 text-[10px] font-bold text-[#8AB8FF]">
                    {detectedSource}
                  </span>
                )}
              </div>

              <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-[#D4D8DF] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={markCompleted}
                  onChange={(e) => setMarkCompleted(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#00FF88]"
                />
                Marcar como concluídos
              </label>
            </div>

            {uncertainNotes && (
              <div className="flex items-start gap-2 rounded-xl border border-[#FFE600]/40 bg-[#FFE600]/10 px-3 py-2 text-[11px] text-[#FFE600]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>{uncertainNotes}</span>
              </div>
            )}

            {/* Lista revisável com rolagem interna */}
            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {drafts.map((w) => (
                <div
                  key={w.id}
                  className={`rounded-2xl border p-3 transition-all ${
                    w.selected
                      ? 'bg-[#12151C]/95 border-[#C0C0C0]/35'
                      : 'bg-[#0D0E11]/70 border-white/10 opacity-60'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => updateDraft(w.id, { selected: !w.selected })}
                      aria-label={w.selected ? 'Desmarcar treino' : 'Selecionar treino'}
                      className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border cursor-pointer ${
                        w.selected
                          ? 'bg-[#00FF88] border-[#00FF88] text-[#06120B]'
                          : 'border-[#C0C0C0]/45 bg-transparent'
                      }`}
                    >
                      {w.selected && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </button>

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={w.title}
                          onChange={(e) => updateDraft(w.id, { title: e.target.value })}
                          placeholder="Modalidade"
                          className="chrome-input flex-1 min-w-[140px] h-8 rounded-lg px-2.5 text-xs font-bold"
                        />
                        {w.isDuplicate && (
                          <span className="rounded-full border border-[#FFE600]/50 bg-[#FFE600]/15 px-2 py-0.5 text-[10px] font-bold text-[#FFE600]">
                            Já existe nessa data
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <DatePicker
                          value={w.date}
                          onChange={(val) => updateDraft(w.id, { date: val })}
                          className="chrome-input h-8 rounded-lg px-2.5 text-xs"
                        />
                        <TimePicker
                          value={w.time}
                          onChange={(val) => updateDraft(w.id, { time: val })}
                          className="chrome-input h-8 rounded-lg px-2.5 text-xs"
                        />
                        <input
                          type="number"
                          min={0}
                          value={w.duration_minutes || ''}
                          onChange={(e) =>
                            updateDraft(w.id, {
                              duration_minutes: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          placeholder="Min (ex: 60)"
                          aria-label="Duração em minutos"
                          className="chrome-input h-8 rounded-lg px-2.5 text-xs"
                        />
                        <input
                          type="number"
                          min={0}
                          value={w.calories || ''}
                          onChange={(e) =>
                            updateDraft(w.id, {
                              calories: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          placeholder="Kcal (ex: 350)"
                          aria-label="Calorias (kcal)"
                          className="chrome-input h-8 rounded-lg px-2.5 text-xs"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {SOURCE_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => updateDraft(w.id, { source: opt.value })}
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold cursor-pointer border transition-all ${
                              w.source === opt.value
                                ? 'bg-[#2979FF]/25 border-[#66A3FF] text-[#FFFFFF]'
                                : 'bg-white/[0.04] border-white/15 text-[#9EA4B0] hover:text-white'
                            }`}
                          >
                            {opt.short}
                          </button>
                        ))}

                        {w.duration_minutes > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-[#D4D8DF]">
                            <Clock className="h-3 w-3 text-[#00E5FF]" />
                            {w.duration_minutes} min
                          </span>
                        )}
                        {w.calories > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-[#D4D8DF]">
                            <Flame className="h-3 w-3 text-[#FF6B00]" />
                            {w.calories} kcal
                          </span>
                        )}
                      </div>

                      {w.location && (
                        <p className="flex items-center gap-1 text-[11px] text-[#9EA4B0]">
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span className="truncate">{w.location}</span>
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => removeDraft(w.id)}
                      aria-label="Remover item"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#FF334F]/35 bg-[#FF334F]/10 text-[#FF6B7E] hover:bg-[#FF334F]/20 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setStep('upload')}
                className="chrome-btn-secondary h-9 rounded-full px-4 text-xs font-bold cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={saving || selectedDrafts.length === 0}
                onClick={handleConfirmImport}
                className="chrome-pill-active inline-flex h-9 items-center gap-1.5 rounded-full px-5 text-xs font-extrabold text-[#08090B] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Check className="h-4 w-4" strokeWidth={2.5} />
                <span>
                  {saving
                    ? 'Importando...'
                    : `Confirmar e Importar (${selectedDrafts.length})`}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
