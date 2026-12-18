import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  Bell,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Mic,
  MicOff,
  Pencil,
  Repeat,
  Trash2,
  Users,
} from 'lucide-react'
import { neon } from '../lib/neon'
import { useAuth } from '../contexts/AuthContext'
import { useFamily } from '../contexts/FamilyContext'
import type { AgendaItem, EventShareRequest } from '../types/database'

type ViewMode = 'month' | 'week' | 'day'

const FIXED_COLORS = [
  '#DC2626', // Vermelho
  '#EA580C', // Laranja
  '#CA8A04', // Amarelo
  '#16A34A', // Verde
  '#0D9488', // Verde-água / Esmeralda
  '#2563EB', // Azul
  '#4F46E5', // Índigo
  '#9333EA', // Roxo
  '#DB2777', // Rosa
  '#9A3412', // Marrom / Terracota
  '#52525B', // Cinza / Grafite
]

function getWeekNumber(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const dayNum = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

export function AgendaPage() {
  const { user } = useAuth()
  const { members, folders, connections, selectedMemberId, visibleFolderIds, updateFolder, addFolder } =
    useFamily()

  const [items, setItems] = useState<AgendaItem[]>([])
  const [participantsMap, setParticipantsMap] = useState<Record<string, string[]>>({})
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'week' : 'month'
  )
  const [selectedMobileDay, setSelectedMobileDay] = useState<Date>(() => new Date())
  const [referenceDate, setReferenceDate] = useState(() => new Date())
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all')
  const [agendaSearch, setAgendaSearch] = useState('')
  const [selectedDayForModal, setSelectedDayForModal] = useState<Date | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [editingItemId, setEditingItemId] = useState<string | null>(null)
  const [editingSharedFrom, setEditingSharedFrom] = useState<string | null>(null)
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null)
  const [showGoogleModal, setShowGoogleModal] = useState(false)
  const [showInvitesModal, setShowInvitesModal] = useState(false)
  const [pendingRequests, setPendingRequests] = useState<EventShareRequest[]>([])
  const [icsUrl, setIcsUrl] = useState(() => localStorage.getItem('hub_google_ics_url') || '')
  const [syncingGoogle, setSyncingGoogle] = useState(false)
  const [googleSyncMsg, setGoogleSyncMsg] = useState('')

  // Form state
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [location, setLocation] = useState('')
  const [startAt, setStartAt] = useState(() => {
    const d = new Date()
    d.setMinutes(0, 0, 0)
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  })
  const [endAt, setEndAt] = useState(() => {
    const d = new Date()
    d.setHours(d.getHours() + 1, 0, 0, 0)
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  })
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null)
  const [allDay, setAllDay] = useState(false)
  const [folderId, setFolderId] = useState('')
  const [newGroupName, setNewGroupName] = useState('')
  const [newGroupColor, setNewGroupColor] = useState('#EF4444')
  const [showNewGroup, setShowNewGroup] = useState(false)
  const [sharedMemberIds, setSharedMemberIds] = useState<string[]>([])
  const [recurrenceRule, setRecurrenceRule] = useState('none')
  const [recurrenceInterval, setRecurrenceInterval] = useState('1')
  const [recurrenceEndType, setRecurrenceEndType] = useState<'never' | 'date' | 'count'>('never')
  const [recurrenceEndDate, setRecurrenceEndDate] = useState('')
  const [recurrenceCount, setRecurrenceCount] = useState('10')
  const [duplicateTargetItem, setDuplicateTargetItem] = useState<AgendaItem | null>(null)
  const [duplicateDateTime, setDuplicateDateTime] = useState('')
  const [quickAiText, setQuickAiText] = useState('')
  const [quickAiLoading, setQuickAiLoading] = useState(false)
  const [quickAiError, setQuickAiError] = useState('')
  const [isListening, setIsListening] = useState(false)
  const [alarmEnabled, setAlarmEnabled] = useState(false)
  const [alarmTime, setAlarmTime] = useState('09:00')
  const [activeAlarmTitle, setActiveAlarmTitle] = useState<string | null>(null)
  const [firedAlarmIds, setFiredAlarmIds] = useState<Record<string, boolean>>({})
  const weekScrollRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (viewMode === 'week' && weekScrollRef.current) {
      weekScrollRef.current.scrollTop = 7 * 48 // Rola automaticamente para 07:00
    }
  }, [viewMode])

  const loadItems = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      const [agendaRes, reqRes] = await Promise.all([
        fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'load_agenda', userId: user.id }),
        }).then((r) => r.json()),
        fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'load_share_requests', userId: user.id }),
        }).then((r) => r.json()),
      ])
      if (agendaRes?.rows) {
        setItems(agendaRes.rows as AgendaItem[])
      }
      if (reqRes?.rows) {
        setPendingRequests(reqRes.rows as EventShareRequest[])
      }
    } catch (err) {
      console.error('Erro ao carregar agenda:', err)
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    loadItems()
    const onFocus = () => loadItems()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [loadItems])

  function playAlarmSoundAndSpeak(eventTitle: string) {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (AudioCtx) {
        const ctx = new AudioCtx()
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(880, ctx.currentTime)
        gain.gain.setValueAtTime(0.15, ctx.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start()
        osc.stop(ctx.currentTime + 0.6)
      }
    } catch {
      // Ignora bloqueio de áudio automático
    }

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(`Alarme: ${eventTitle}`)
      utterance.lang = 'pt-BR'
      utterance.rate = 0.95
      window.speechSynthesis.speak(utterance)
    }
  }

  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date()
      for (const item of items) {
        if (item.is_completed || item.alarm_minutes_before === null || firedAlarmIds[item.id]) {
          continue
        }
        const eventTime = new Date(item.start_at).getTime()
        const triggerTime = eventTime - item.alarm_minutes_before * 60000
        const diff = now.getTime() - triggerTime
        if (diff >= 0 && diff < 60000) {
          setFiredAlarmIds((prev) => ({ ...prev, [item.id]: true }))
          setActiveAlarmTitle(item.title)
          playAlarmSoundAndSpeak(item.title)
          break
        }
      }
    }, 15000)
    return () => clearInterval(interval)
  }, [items, firedAlarmIds])

  const expandedItems = useMemo(() => {
    const result: AgendaItem[] = []
    for (const item of items) {
      result.push(item)
      if (!item.recurrence_rule || item.recurrence_rule === 'none' || item.recurrence_rule === 'interval_hours') {
        continue
      }
      const maxCount =
        item.recurrence_end_type === 'count' && item.recurrence_count
          ? Math.min(item.recurrence_count - 1, 30)
          : 12
      const endDateLimit =
        item.recurrence_end_type === 'date' && item.recurrence_end_date
          ? new Date(item.recurrence_end_date + 'T23:59:59')
          : null

      for (let i = 1; i <= maxCount; i++) {
        const nextStart = new Date(item.start_at)
        if (item.recurrence_rule === 'daily') nextStart.setDate(nextStart.getDate() + i)
        else if (item.recurrence_rule === 'weekly') nextStart.setDate(nextStart.getDate() + i * 7)
        else if (item.recurrence_rule === 'monthly') nextStart.setMonth(nextStart.getMonth() + i)
        if (endDateLimit && nextStart > endDateLimit) break

        const nextEnd = item.end_at ? new Date(item.end_at) : null
        if (nextEnd) {
          if (item.recurrence_rule === 'daily') nextEnd.setDate(nextEnd.getDate() + i)
          else if (item.recurrence_rule === 'weekly') nextEnd.setDate(nextEnd.getDate() + i * 7)
          else if (item.recurrence_rule === 'monthly') nextEnd.setMonth(nextEnd.getMonth() + i)
        }
        result.push({
          ...item,
          id: `${item.id}__occ_${i}`,
          start_at: nextStart.toISOString(),
          end_at: nextEnd ? nextEnd.toISOString() : null,
          is_completed: false,
        })
      }
    }
    return result
  }, [items])

  const filteredItems = useMemo(() => {
    return expandedItems.filter((item) => {
      if (selectedMemberId !== 'all') {
        const shared = participantsMap[item.id] || []
        if (item.family_member_id !== selectedMemberId && !shared.includes(selectedMemberId)) {
          return false
        }
      }
      if (selectedCategoryId !== 'all' && item.folder_id !== selectedCategoryId) {
        return false
      }
      if (item.folder_id && visibleFolderIds.length > 0 && !visibleFolderIds.includes(item.folder_id)) {
        return false
      }
      if (agendaSearch.trim()) {
        const q = agendaSearch.toLowerCase()
        const match =
          item.title.toLowerCase().includes(q) ||
          (item.description || '').toLowerCase().includes(q) ||
          (item.location || '').toLowerCase().includes(q)
        if (!match) return false
      }
      return true
    })
  }, [expandedItems, participantsMap, selectedMemberId, selectedCategoryId, visibleFolderIds, agendaSearch])

  const monthWeeks = useMemo(() => {
    const year = referenceDate.getFullYear()
    const month = referenceDate.getMonth()
    const firstDay = new Date(year, month, 1)
    const startGrid = new Date(firstDay)
    const diffToMonday = firstDay.getDay() === 0 ? -6 : 1 - firstDay.getDay()
    startGrid.setDate(firstDay.getDate() + diffToMonday)

    const weeks: Date[][] = []
    const cursor = new Date(startGrid)
    for (let w = 0; w < 6; w++) {
      const week: Date[] = []
      for (let d = 0; d < 7; d++) {
        week.push(new Date(cursor))
        cursor.setDate(cursor.getDate() + 1)
      }
      weeks.push(week)
    }

    // Se estiver no mês atual, move a semana atual para o topo da grade
    const nowDate = new Date()
    if (year === nowDate.getFullYear() && month === nowDate.getMonth()) {
      const currentWeekIdx = weeks.findIndex((week) =>
        week.some(
          (d) =>
            d.getFullYear() === nowDate.getFullYear() &&
            d.getMonth() === nowDate.getMonth() &&
            d.getDate() === nowDate.getDate()
        )
      )
      if (currentWeekIdx > 0) {
        return [...weeks.slice(currentWeekIdx), ...weeks.slice(0, currentWeekIdx)]
      }
    }

    return weeks
  }, [referenceDate])

  function toLocalInput(d: Date) {
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  }

  function handleStartAtChange(val: string) {
    setStartAt(val)
    if (val) {
      const d = new Date(val)
      if (!isNaN(d.getTime())) {
        d.setHours(d.getHours() + 1)
        setEndAt(toLocalInput(d))
      }
    }
  }

  function openQuickCreateForDate(date: Date) {
    setEditingItemId(null)
    setEditingSharedFrom(null)
    setTitle('')
    setDescription('')
    setLocation('')
    setAllDay(false)
    setAlarmEnabled(false)
    const d = new Date(date)
    if (d.getHours() === 0 && d.getMinutes() === 0) d.setHours(9, 0, 0, 0)
    const end = new Date(d.getTime() + 3600000)
    setStartAt(toLocalInput(d))
    setEndAt(toLocalInput(end))
    setShowModal(true)
  }

  function openEditModal(item: AgendaItem) {
    setEditingItemId(item.id)
    setEditingSharedFrom(item.shared_from_label || null)
    setTitle(item.title)
    setDescription(item.description || '')
    setLocation(item.location || '')
    const d = new Date(item.start_at)
    const end = item.end_at ? new Date(item.end_at) : new Date(d.getTime() + 3600000)
    setStartAt(toLocalInput(d))
    setEndAt(toLocalInput(end))
    setAllDay(item.all_day)
    setFolderId(item.folder_id || '')
    setRecurrenceRule(item.recurrence_rule || 'none')
    setRecurrenceInterval(String(item.recurrence_interval || 1))
    setRecurrenceEndType(item.recurrence_end_type || 'never')
    setRecurrenceEndDate(item.recurrence_end_date || '')
    setRecurrenceCount(String(item.recurrence_count || 10))
    setAlarmEnabled(item.alarm_minutes_before !== null)
    setShowModal(true)
  }

  function openDuplicateModal(item: AgendaItem) {
    setDuplicateTargetItem(item)
    setDuplicateDateTime(toLocalInput(new Date(item.start_at)))
  }

  async function handleQuickAiFill(overrideText?: string) {
    const textToParse = (overrideText ?? quickAiText).trim()
    if (!textToParse) return
    setQuickAiLoading(true)
    setQuickAiError('')
    try {
      const res = await fetch('/api/extrair-documento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo: 'agenda', texto: textToParse }),
      })
      if (!res.ok) throw new Error('Falha ao interpretar texto.')
      const data = await res.json()
      if (data.title) setTitle(data.title)
      if (data.description) setDescription(data.description)
      if (data.location) setLocation(data.location)
      if (data.start_at) {
        const d = new Date(data.start_at)
        if (!isNaN(d.getTime())) {
          setStartAt(toLocalInput(d))
          const end = data.end_at ? new Date(data.end_at) : new Date(d.getTime() + 3600000)
          if (!isNaN(end.getTime())) setEndAt(toLocalInput(end))
        }
      }
      if (typeof data.all_day === 'boolean') setAllDay(data.all_day)
      if (data.is_todo || data.all_day) {
        const todoFolder = folders.find((f) => f.name.toUpperCase() === 'TO DO')
        if (todoFolder) {
          setFolderId(todoFolder.id)
        } else {
          await addFolder('TO DO', '#52525B')
        }
      }
      setQuickAiText('')
    } catch {
      setQuickAiError('Não foi possível interpretar o texto agora. Preencha manualmente.')
    } finally {
      setQuickAiLoading(false)
    }
  }

  function handleVoiceInput() {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition

    if (!SpeechRec) {
      setQuickAiError('Seu navegador não suporta reconhecimento de voz. Digite o texto.')
      return
    }

    try {
      const recognition = new SpeechRec()
      recognition.lang = 'pt-BR'
      recognition.interimResults = false
      recognition.maxAlternatives = 1

      setIsListening(true)
      setQuickAiError('')

      recognition.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript || ''
        if (transcript) {
          setQuickAiText(transcript)
          handleQuickAiFill(transcript)
        }
      }
      recognition.onerror = () => {
        setQuickAiError('Não foi possível acessar o microfone. Verifique a permissão.')
        setIsListening(false)
      }
      recognition.onend = () => {
        setIsListening(false)
      }
      recognition.start()
    } catch {
      setQuickAiError('Erro ao iniciar o microfone.')
      setIsListening(false)
    }
  }

  async function handleConfirmDuplicate(e: FormEvent) {
    e.preventDefault()
    if (!user || !duplicateTargetItem || !duplicateDateTime) return
    const oldStart = new Date(duplicateTargetItem.start_at)
    const oldEnd = duplicateTargetItem.end_at
      ? new Date(duplicateTargetItem.end_at)
      : new Date(oldStart.getTime() + 3600000)
    const durationMs = Math.max(1800000, oldEnd.getTime() - oldStart.getTime())
    const newStart = new Date(duplicateDateTime)
    const newEnd = new Date(newStart.getTime() + durationMs)

    const copyPayload = {
      user_id: user.id,
      title: duplicateTargetItem.title,
      description: duplicateTargetItem.description,
      start_at: newStart.toISOString(),
      end_at: newEnd.toISOString(),
      all_day: duplicateTargetItem.all_day,
      folder_id: duplicateTargetItem.folder_id,
      family_member_id: duplicateTargetItem.family_member_id,
      recurrence_rule: duplicateTargetItem.recurrence_rule || 'none',
      recurrence_interval: duplicateTargetItem.recurrence_interval,
      recurrence_end_type: duplicateTargetItem.recurrence_end_type || 'never',
      recurrence_end_date: duplicateTargetItem.recurrence_end_date || null,
      recurrence_count: duplicateTargetItem.recurrence_count || null,
      alarm_minutes_before: duplicateTargetItem.alarm_minutes_before,
      source_type: 'manual' as const,
    }

    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create_agenda', userId: user.id, payload: copyPayload }),
    })
    const resJson = await res.json()
    if (res.ok && resJson.row) {
      setItems((prev) =>
        [...prev, resJson.row as AgendaItem].sort(
          (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()
        )
      )
    }
    setDuplicateTargetItem(null)
  }

  async function handleDropOnSlot(targetDate: Date, targetHour?: number) {
    if (!draggedItemId) return
    const item = items.find((i) => i.id === draggedItemId)
    setDraggedItemId(null)
    if (!item) return

    const oldStart = new Date(item.start_at)
    const oldEnd = item.end_at ? new Date(item.end_at) : new Date(oldStart.getTime() + 3600000)
    const durationMs = Math.max(1800000, oldEnd.getTime() - oldStart.getTime())

    const newStart = new Date(targetDate)
    if (targetHour !== undefined) {
      newStart.setHours(targetHour, 0, 0, 0)
    } else {
      newStart.setHours(oldStart.getHours(), oldStart.getMinutes(), 0, 0)
    }
    const newEnd = new Date(newStart.getTime() + durationMs)

    const updatedFields = {
      start_at: newStart.toISOString(),
      end_at: newEnd.toISOString(),
    }

    if (!item.id.startsWith('local-')) {
      await neon.from('agenda_items').update(updatedFields).eq('id', item.id)
    }
    setItems((prev) => {
      const next = prev
        .map((i) => (i.id === item.id ? { ...i, ...updatedFields } : i))
        .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())
      localStorage.setItem('hub_local_agenda_items', JSON.stringify(next))
      return next
    })
  }

  function navigatePeriod(dir: -1 | 1) {
    const next = new Date(referenceDate)
    if (viewMode === 'month') next.setMonth(next.getMonth() + dir)
    else if (viewMode === 'week') next.setDate(next.getDate() + dir * 7)
    else next.setDate(next.getDate() + dir)
    setReferenceDate(next)
  }

  async function handleToggleComplete(item: AgendaItem) {
    const nextCompleted = !item.is_completed
    const completedAt = nextCompleted ? new Date().toISOString() : null
    setItems((prev) =>
      prev.map((i) =>
        i.id === item.id ? { ...i, is_completed: nextCompleted, completed_at: completedAt } : i
      )
    )
    await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_agenda',
        userId: user?.id,
        payload: { id: item.id, is_completed: nextCompleted, completed_at: completedAt },
      }),
    })

    if (item.source_type === 'financial' && item.source_id) {
      const { data: fin } = await neon
        .from('financial_entries')
        .select('type')
        .eq('id', item.source_id)
        .single()
      if (fin) {
        const nextStatus = nextCompleted
          ? fin.type === 'receivable'
            ? 'received'
            : 'paid'
          : 'pending'
        await neon.from('financial_entries').update({ status: nextStatus }).eq('id', item.source_id)
      }
    }
    if (item.source_type === 'health_appointment' && item.source_id) {
      await neon
        .from('health_appointments')
        .update({ status: nextCompleted ? 'completed' : 'scheduled' })
        .eq('id', item.source_id)
    }
  }

  async function handleCreateItem(e: FormEvent) {
    e.preventDefault()
    if (!user || !title.trim()) return

    let computedAlarmMinutes: number | null = null
    if (alarmEnabled && alarmTime) {
      const eventDate = new Date(startAt)
      const [hh, mm] = alarmTime.split(':').map(Number)
      const alarmDate = new Date(eventDate)
      alarmDate.setHours(hh || 0, mm || 0, 0, 0)
      computedAlarmMinutes = Math.max(
        0,
        Math.round((eventDate.getTime() - alarmDate.getTime()) / 60000)
      )
    }

    const payload = {
      user_id: user.id,
      title: title.trim(),
      description: description.trim() || null,
      location: location.trim() || null,
      start_at: new Date(startAt).toISOString(),
      end_at: endAt ? new Date(endAt).toISOString() : new Date(new Date(startAt).getTime() + 3600000).toISOString(),
      all_day: allDay,
      folder_id: folderId || folders[0]?.id || null,
      family_member_id: selectedMemberId !== 'all' ? selectedMemberId : null,
      recurrence_rule: recurrenceRule,
      recurrence_interval: recurrenceRule === 'interval_hours' ? Number(recurrenceInterval) || 1 : null,
      recurrence_end_type: recurrenceRule !== 'none' ? recurrenceEndType : 'never',
      recurrence_end_date:
        recurrenceRule !== 'none' && recurrenceEndType === 'date' && recurrenceEndDate
          ? recurrenceEndDate
          : null,
      recurrence_count:
        recurrenceRule !== 'none' && recurrenceEndType === 'count'
          ? Number(recurrenceCount) || 1
          : null,
      alarm_minutes_before: computedAlarmMinutes,
      source_type: 'manual',
    }

    if (editingItemId) {
      const updatedFields = {
        title: payload.title,
        description: payload.description,
        location: payload.location,
        start_at: payload.start_at,
        end_at: payload.end_at,
        all_day: payload.all_day,
        folder_id: payload.folder_id,
        recurrence_rule: payload.recurrence_rule,
        recurrence_interval: payload.recurrence_interval,
        alarm_minutes_before: payload.alarm_minutes_before,
      }
      if (!editingItemId.startsWith('local-')) {
        await neon.from('agenda_items').update(updatedFields).eq('id', editingItemId)
        // Sincroniza alterações com cópias enviadas para familiares
        await neon
          .from('agenda_items')
          .update({
            title: payload.title,
            description: payload.description,
            start_at: payload.start_at,
            end_at: payload.end_at,
            all_day: payload.all_day,
          })
          .eq('origin_event_id', editingItemId)
      }
      setItems((prev) => {
        const next = prev
          .map((i) => (i.id === editingItemId ? { ...i, ...updatedFields } : i))
          .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())
        localStorage.setItem('hub_local_agenda_items', JSON.stringify(next))
        return next
      })
      setEditingItemId(null)
      setTitle('')
      setDescription('')
      setShowModal(false)
      return
    }

    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create_agenda', userId: user.id, payload }),
    })
    const resJson = await res.json()
    const data = resJson.row
    const error = !res.ok ? resJson.error : null
    if (!error && data) {
      const created = data as AgendaItem
      const chosenFolder = folders.find((f) => f.id === created.folder_id)
      const folderName = chosenFolder?.name.toLowerCase() || ''

      if (folderName === 'financeiro') {
        const { data: fin } = await neon
          .from('financial_entries')
          .insert([
            {
              user_id: user.id,
              folder_id: created.folder_id,
              agenda_item_id: created.id,
              type: 'payable',
              title: created.title,
              amount: 0,
              due_date: created.start_at.slice(0, 10),
              status: 'pending',
            },
          ])
          .select()
          .single()
        if (fin) {
          await neon
            .from('agenda_items')
            .update({ source_type: 'financial', source_id: fin.id })
            .eq('id', created.id)
        }
      } else if (folderName === 'saúde' || folderName === 'saude') {
        const targetMember = selectedMemberId !== 'all' ? selectedMemberId : members[0]?.id
        if (targetMember) {
          const { data: appt } = await neon
            .from('health_appointments')
            .insert([
              {
                user_id: user.id,
                family_member_id: targetMember,
                folder_id: created.folder_id,
                agenda_item_id: created.id,
                doctor_name: created.title,
                appointment_at: created.start_at,
                preparation_notes: created.description,
                status: 'scheduled',
              },
            ])
            .select()
            .single()
          if (appt) {
            await neon
              .from('agenda_items')
              .update({ source_type: 'health_appointment', source_id: appt.id })
              .eq('id', created.id)
          }
        }
      }

      if (sharedMemberIds.length > 0) {
        const senderLabel = user.name || user.email
        const requests = sharedMemberIds
          .map((connId) => connections.find((c) => c.id === connId))
          .filter((c): c is NonNullable<typeof c> => Boolean(c && c.connected_user_id))
          .map((c) => ({
            source_agenda_item_id: created.id,
            sender_user_id: user.id,
            sender_name: senderLabel,
            recipient_user_id: c.connected_user_id!,
            title: created.title,
            description: created.description,
            start_at: created.start_at,
            end_at: created.end_at,
            all_day: created.all_day,
            status: 'pending',
          }))
        if (requests.length > 0) {
          await neon.from('event_share_requests').insert(requests)
        }
      }
      setItems((prev) =>
        [...prev, created].sort(
          (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()
        )
      )
      setTitle('')
      setDescription('')
      setSharedMemberIds([])
      setShowModal(false)
    }
  }

  async function handleDeleteItem(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id))
    await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_agenda', userId: user?.id, payload: { id } }),
    })
  }

  async function handleSyncGoogleCalendar(e: FormEvent) {
    e.preventDefault()
    if (!user || !icsUrl.trim()) return
    setSyncingGoogle(true)
    setGoogleSyncMsg('')
    try {
      localStorage.setItem('hub_google_ics_url', icsUrl.trim())
      const res = await fetch('/api/importar-google-agenda', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ icsUrl: icsUrl.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao importar.')

      const existingIds = new Set(items.map((i) => i.google_event_id).filter(Boolean))
      const toInsert = (data.events || [])
        .filter((ev: { uid: string }) => !existingIds.has(ev.uid))
        .map((ev: { uid: string; title: string; description: string | null; start_at: string; end_at: string | null; all_day: boolean }) => ({
          user_id: user.id,
          folder_id: folders[0]?.id || null,
          title: ev.title,
          description: ev.description,
          start_at: ev.start_at,
          end_at: ev.end_at,
          all_day: ev.all_day,
          google_event_id: ev.uid,
          source_type: 'manual',
        }))

      if (toInsert.length > 0) {
        const { error: insertError } = await neon.from('agenda_items').insert(toInsert)
        if (insertError) {
          // Modo aberto (1 pessoa sem login): salva localmente para exibir imediatamente
          const localToSave: AgendaItem[] = toInsert.map((ev: any, idx: number) => ({
            ...ev,
            id: `local-${Date.now()}-${idx}`,
            is_completed: false,
            completed_at: null,
            recurrence_rule: 'none',
            recurrence_interval: null,
            recurrence_days: null,
            alarm_minutes_before: null,
            family_member_id: null,
            source_id: null,
            created_at: new Date().toISOString(),
          }))
          const merged = [...items, ...localToSave].sort(
            (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()
          )
          localStorage.setItem('hub_local_agenda_items', JSON.stringify(merged))
          setItems(merged)
        } else {
          await loadItems()
        }
      }
      setGoogleSyncMsg(`${toInsert.length} novo(s) evento(s) importado(s) do Google Agenda!`)
    } catch (err) {
      setGoogleSyncMsg(err instanceof Error ? err.message : 'Falha ao sincronizar.')
    } finally {
      setSyncingGoogle(false)
    }
  }

  async function handleRespondShareRequest(
    req: EventShareRequest,
    decision: 'accepted' | 'rejected'
  ) {
    if (!user) return
    await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'respond_share_request',
        userId: user.id,
        payload: { id: req.id, decision, folder_id: folders[0]?.id || null },
      }),
    })
    if (decision === 'accepted') {
      await loadItems()
    }
    setPendingRequests((prev) => prev.filter((r) => r.id !== req.id))
  }

  function buildWazeUrl(loc: string) {
    if (loc.startsWith('http')) return loc
    return `https://waze.com/ul?q=${encodeURIComponent(loc)}&navigate=yes`
  }

  function buildGoogleCalendarUrl(item: AgendaItem) {
    const start = new Date(item.start_at).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'
    const end = new Date(new Date(item.start_at).getTime() + 3600000)
      .toISOString()
      .replace(/[-:]/g, '')
      .split('.')[0] + 'Z'
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: item.title,
      dates: `${start}/${end}`,
      details: item.description || 'Evento do Hub Familiar',
    })
    return `https://calendar.google.com/calendar/render?${params.toString()}`
  }

  const now = new Date()
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const rawMonthLabel = referenceDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  const monthLabel = rawMonthLabel.charAt(0).toUpperCase() + rawMonthLabel.slice(1)

  const listItems = useMemo(() => {
    const ref = new Date(referenceDate)
    ref.setHours(0, 0, 0, 0)
    return filteredItems.filter((item) => {
      const d = new Date(item.start_at)
      if (viewMode === 'day') {
        return (
          d.getFullYear() === ref.getFullYear() &&
          d.getMonth() === ref.getMonth() &&
          d.getDate() === ref.getDate()
        )
      }
      const startOfWeek = new Date(ref)
      startOfWeek.setDate(ref.getDate() - ref.getDay())
      const endOfWeek = new Date(startOfWeek)
      endOfWeek.setDate(startOfWeek.getDate() + 7)
      return d >= startOfWeek && d < endOfWeek
    })
  }, [filteredItems, referenceDate, viewMode])

  return (
    <div className="space-y-4">
      {/* Banner de Alarme Ativo */}
      {activeAlarmTitle && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-900 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Bell className="h-5 w-5 text-amber-600 animate-bounce" />
            <span>Alarme: {activeAlarmTitle}</span>
          </div>
          <button
            type="button"
            onClick={() => setActiveAlarmTitle(null)}
            className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-semibold text-white cursor-pointer"
          >
            Dispensar
          </button>
        </div>
      )}

      {/* Barra Superior estilo Google Agenda */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setReferenceDate(new Date())}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Hoje
          </button>
          <div className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => navigatePeriod(-1)}
              className="px-2 h-full text-slate-600 hover:bg-slate-50 cursor-pointer rounded-l-lg"
              aria-label="Período anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => navigatePeriod(1)}
              className="px-2 h-full text-slate-600 hover:bg-slate-50 cursor-pointer rounded-r-lg"
              aria-label="Próximo período"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900">{monthLabel}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={agendaSearch}
            onChange={(e) => setAgendaSearch(e.target.value)}
            placeholder="Buscar evento..."
            className="h-9 w-40 sm:w-48 rounded-md border border-zinc-200 bg-white px-3 text-xs text-zinc-900 focus:border-zinc-400 focus:outline-none"
          />
          <div className="inline-flex h-9 items-center rounded-md border border-zinc-200 bg-white p-0.5">
            {(['month', 'week', 'day'] as ViewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`h-8 rounded px-3 text-xs font-medium transition-colors duration-150 cursor-pointer ${
                  viewMode === mode
                    ? 'bg-[#0F4C5C] text-white'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {mode === 'month' ? 'Mês' : mode === 'week' ? 'Semana' : 'Dia'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowInvitesModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors duration-150 cursor-pointer"
          >
            <Users className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Convites de eventos</span>
            {pendingRequests.length > 0 && (
              <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#1E3A2F] px-1 text-[10px] font-semibold text-white">
                {pendingRequests.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setGoogleSyncMsg('')
              setShowGoogleModal(true)
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors duration-150 cursor-pointer"
          >
            <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Sincronizar Google Agenda</span>
          </button>

          <button
            type="button"
            onClick={() => openQuickCreateForDate(referenceDate)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0F4C5C] px-3.5 text-xs font-medium text-white hover:bg-[#0B3A47] transition-colors duration-150 cursor-pointer"
          >
            <CalendarPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Criar</span>
          </button>
        </div>
      </div>

      {/* Resumo & Gráfico Semanal da Agenda */}
      <div className="grid gap-3 sm:grid-cols-[1fr_2fr] items-stretch">
        <div className="rounded-xl border border-sky-200/80 bg-gradient-to-br from-[#F0F9FF] to-[#ECFDF5] p-4 flex flex-col justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0F4C5C]">
              Resumo da Agenda
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">
              {filteredItems.filter((i) => !i.is_completed).length}{' '}
              <span className="text-sm font-medium text-zinc-600">pendentes</span>
            </p>
          </div>
          <p className="text-xs text-zinc-600 mt-2">
            {filteredItems.filter((i) => i.is_completed).length} concluído(s)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
            Compromissos na Semana (Seg–Dom)
          </p>
          {(() => {
            const startW = new Date(referenceDate)
            const diff = startW.getDay() === 0 ? -6 : 1 - startW.getDay()
            startW.setDate(startW.getDate() + diff)
            startW.setHours(0, 0, 0, 0)
            const counts = Array.from({ length: 7 }, (_, idx) => {
              const d = new Date(startW)
              d.setDate(startW.getDate() + idx)
              const count = filteredItems.filter((it) => {
                const idate = new Date(it.start_at)
                return (
                  idate.getFullYear() === d.getFullYear() &&
                  idate.getMonth() === d.getMonth() &&
                  idate.getDate() === d.getDate()
                )
              }).length
              return {
                label: d.toLocaleDateString('pt-BR', { weekday: 'short' }).slice(0, 3),
                count,
              }
            })
            const maxC = Math.max(1, ...counts.map((c) => c.count))
            return (
              <div className="grid grid-cols-7 gap-2 items-end h-16 pt-2">
                {counts.map((c, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-1 h-full justify-end">
                    <div
                      className="w-full max-w-[28px] rounded-t-md bg-[#0F4C5C]/85 transition-all"
                      style={{ height: `${Math.max(12, (c.count / maxC) * 100)}%` }}
                      title={`${c.label}: ${c.count}`}
                    />
                    <span className="text-[10px] font-medium uppercase text-zinc-500">
                      {c.label}
                    </span>
                  </div>
                ))}
              </div>
            )
          })()}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)] items-start">
        {/* Lista de Categorias: chips horizontais no mobile, sidebar no desktop */}
        <aside className="rounded-lg border border-zinc-200/80 bg-white p-3 lg:p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2.5 lg:space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              Categorias
            </h3>
            <button
              type="button"
              onClick={() => setShowNewGroup((v) => !v)}
              className="rounded px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
            >
              + Criar
            </button>
          </div>

          {showNewGroup && (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <input
                type="text"
                placeholder="Nome (ex: Médico, Urgente)"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {FIXED_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewGroupColor(c)}
                    className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                      newGroupColor === c ? 'border-slate-900 scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`Cor ${c}`}
                  />
                ))}
                <label className="inline-flex items-center gap-1 text-[11px] text-zinc-600 cursor-pointer ml-1">
                  <input
                    type="color"
                    value={newGroupColor}
                    onChange={(e) => setNewGroupColor(e.target.value)}
                    className="h-6 w-6 cursor-pointer rounded border border-zinc-200 p-0"
                    title="Cor personalizada"
                  />
                  <span>Livre</span>
                </label>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!newGroupName.trim()) return
                  if (editingFolderId) {
                    await updateFolder(editingFolderId, newGroupName.trim(), newGroupColor)
                    setEditingFolderId(null)
                  } else {
                    await addFolder(newGroupName.trim(), newGroupColor)
                  }
                  setNewGroupName('')
                  setShowNewGroup(false)
                }}
                className="w-full rounded bg-emerald-600 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                {editingFolderId ? 'Salvar Alterações' : 'Salvar Categoria'}
              </button>
            </div>
          )}

          <div className="flex lg:flex-col gap-1.5 lg:gap-0.5 overflow-x-auto flex-nowrap pb-1 lg:pb-0">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={`shrink-0 flex items-center justify-between rounded-full lg:rounded-md px-3 lg:px-2.5 py-1.5 text-left text-xs lg:text-sm transition-colors duration-150 cursor-pointer ${
                selectedCategoryId === 'all'
                  ? 'bg-[#1E3A2F] text-white lg:bg-zinc-100 lg:text-zinc-900 font-medium'
                  : 'bg-zinc-100 lg:bg-transparent text-zinc-600 hover:bg-zinc-200/70 lg:hover:bg-zinc-50 hover:text-zinc-900'
              }`}
            >
              <span>Todas</span>
            </button>
            {folders.map((folder) => {
              const active = selectedCategoryId === folder.id
              return (
                <div
                  key={folder.id}
                  className={`group shrink-0 flex items-center justify-between rounded-full lg:rounded-md px-3 lg:px-2.5 py-1.5 text-xs lg:text-sm transition-colors duration-150 ${
                    active
                      ? 'bg-[#1E3A2F] text-white lg:bg-zinc-100 lg:text-zinc-900 font-medium'
                      : 'bg-zinc-100 lg:bg-transparent text-zinc-600 hover:bg-zinc-200/70 lg:hover:bg-zinc-50 hover:text-zinc-900'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId(folder.id)}
                    className="flex flex-1 items-center gap-2 truncate text-left cursor-pointer"
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: folder.color }}
                    />
                    <span className="truncate">{folder.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFolderId(folder.id)
                      setNewGroupName(folder.name)
                      setNewGroupColor(folder.color)
                      setShowNewGroup(true)
                    }}
                    className="hidden lg:inline-flex opacity-0 group-hover:opacity-100 focus:opacity-100 rounded p-1 text-zinc-400 hover:bg-white hover:text-zinc-700 transition cursor-pointer"
                    title="Editar categoria"
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              )
            })}
          </div>
        </aside>

        <div>
          {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500">
          Carregando agenda...
        </div>
      ) : viewMode === 'month' ? (
        /* GRADE MENSAL ABERTA ESTILO GOOGLE AGENDA */
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
          <div className="min-w-[700px]">
            <div className="grid grid-cols-[44px_repeat(7,minmax(0,1fr))] border-b border-slate-200 bg-slate-50 text-center text-xs font-semibold text-slate-500">
              <div className="py-2 border-r border-slate-200">Sem</div>
              {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => (
                <div key={d} className="py-2 border-r border-slate-200 last:border-r-0">
                  {d}
                </div>
              ))}
            </div>

            {monthWeeks.map((week, wi) => (
              <div
                key={wi}
                className="grid grid-cols-[44px_repeat(7,minmax(0,1fr))] border-b border-slate-200 last:border-b-0"
              >
                <div className="flex items-start justify-center pt-2 text-[11px] font-medium text-slate-400 border-r border-slate-200 bg-slate-50/50">
                  {getWeekNumber(week[0])}
                </div>
                {week.map((day) => {
                  const key = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`
                  const isToday = key === todayKey
                  const isPastDay = day < startOfToday
                  const isCurrentMonth = day.getMonth() === referenceDate.getMonth()
                  const dayItems = filteredItems.filter((item) => {
                    const d = new Date(item.start_at)
                    const itemDay = new Date(d.getFullYear(), d.getMonth(), d.getDate())
                    const currentCellDay = new Date(day.getFullYear(), day.getMonth(), day.getDate())
                    // Se for dia inteiro e não concluído, adia automaticamente para hoje até ser concluído
                    if (item.all_day && !item.is_completed && itemDay < startOfToday) {
                      return currentCellDay.getTime() === startOfToday.getTime()
                    }
                    return (
                      d.getFullYear() === day.getFullYear() &&
                      d.getMonth() === day.getMonth() &&
                      d.getDate() === day.getDate()
                    )
                  })

                  return (
                    <div
                      key={key}
                      onClick={() => setSelectedDayForModal(day)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropOnSlot(day)}
                      className={`min-h-[108px] border-r border-slate-200 last:border-r-0 p-1.5 cursor-pointer hover:bg-slate-50/80 transition ${
                        isPastDay ? 'opacity-55 bg-slate-50/40' : 'bg-white'
                      }`}
                    >
                      <div className="flex justify-center mb-1">
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                            isToday
                              ? 'bg-blue-600 text-white'
                              : isCurrentMonth
                              ? 'text-slate-800'
                              : 'text-slate-400'
                          }`}
                        >
                          {day.getDate()}
                        </span>
                      </div>

                      <div className="space-y-1">
                        {dayItems.slice(0, 4).map((item) => {
                          const folder = folders.find((f) => f.id === item.folder_id)
                          const color = folder?.color || '#10B981'
                          const isOverdue = !item.is_completed && new Date(item.start_at) < now
                          const isTask = item.source_type === 'financial' || item.source_type === 'health_medication'
                          const sharedCount = (participantsMap[item.id] || []).length

                          if (item.all_day) {
                            const origD = new Date(item.start_at)
                            const origDay = new Date(origD.getFullYear(), origD.getMonth(), origD.getDate())
                            const isRolledOver = !item.is_completed && origDay < startOfToday
                            return (
                              <div
                                key={item.id}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleToggleComplete(item)
                                }}
                                className={`flex items-center justify-between gap-1 truncate rounded px-1.5 py-0.5 text-[11px] font-medium text-white ${
                                  item.is_completed || isOverdue ? 'opacity-50' : ''
                                } ${item.is_completed ? 'line-through' : ''}`}
                                style={{ backgroundColor: color }}
                                title={item.title}
                              >
                                <span className="truncate">{item.title}</span>
                                {isRolledOver && (
                                  <span className="shrink-0 rounded bg-white/25 px-1 text-[9px]">
                                    {origD.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                                  </span>
                                )}
                              </div>
                            )
                          }

                          if (isTask) {
                            return (
                              <div
                                key={item.id}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleToggleComplete(item)
                                }}
                                className={`flex items-center gap-1 truncate rounded px-1.5 py-0.5 text-[11px] font-medium text-white ${
                                  item.is_completed || isOverdue ? 'opacity-50' : ''
                                }`}
                                style={{ backgroundColor: color }}
                                title={item.title}
                              >
                                <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-white text-[9px] leading-none text-center">
                                  {item.is_completed ? '✓' : ''}
                                </span>
                                <span className={`truncate ${item.is_completed ? 'line-through' : ''}`}>
                                  {item.title}
                                </span>
                              </div>
                            )
                          }

                          const timeStr = new Date(item.start_at).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                          return (
                            <div
                              key={item.id}
                              draggable
                              onDragStart={(e) => {
                                e.stopPropagation()
                                setDraggedItemId(item.id)
                              }}
                              onClick={(e) => {
                                e.stopPropagation()
                                handleToggleComplete(item)
                              }}
                              className={`flex items-center gap-1 truncate rounded px-1.5 py-0.5 text-[11px] font-medium text-white cursor-grab active:cursor-grabbing ${
                                item.is_completed || isOverdue ? 'opacity-50' : ''
                              }`}
                              style={{ backgroundColor: color }}
                              title={item.title}
                            >
                              <span className="font-bold">{timeStr}</span>
                              <span className={`truncate ${item.is_completed ? 'line-through' : ''}`}>
                                {item.title}
                              </span>
                              {item.shared_from_label && (
                                <span className="shrink-0 rounded bg-white/25 px-1 text-[9px] font-semibold">
                                  De: {item.shared_from_label}
                                </span>
                              )}
                            </div>
                          )
                        })}
                        {dayItems.length > 4 && (
                          <div className="text-[10px] font-semibold text-slate-500 pl-1">
                            +{dayItems.length - 4} mais
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      ) : viewMode === 'week' ? (
        /* GRADE SEMANAL ESTILO GOOGLE AGENDA */
        (() => {
          const startOfWeek = new Date(referenceDate)
          const dayOfWeek = startOfWeek.getDay()
          const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
          startOfWeek.setDate(startOfWeek.getDate() + diffToMonday)
          startOfWeek.setHours(0, 0, 0, 0)

          const weekDays = Array.from({ length: 7 }, (_, i) => {
            const d = new Date(startOfWeek)
            d.setDate(startOfWeek.getDate() + i)
            return d
          })
          const hours = Array.from({ length: 24 }, (_, i) => i) // 00:00 às 23:00
          const nowHour = now.getHours() + now.getMinutes() / 60

          return (
            <>
              {/* MOBILE: Faixa Semanal + Lista do Dia Selecionado */}
              <div className="md:hidden space-y-3">
                <div className="grid grid-cols-7 gap-1 rounded-lg border border-zinc-200/80 bg-white p-2">
                  {weekDays.map((day) => {
                    const key = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`
                    const isToday = key === todayKey
                    const isSelected =
                      day.getFullYear() === selectedMobileDay.getFullYear() &&
                      day.getMonth() === selectedMobileDay.getMonth() &&
                      day.getDate() === selectedMobileDay.getDate()
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedMobileDay(day)}
                        className={`flex flex-col items-center justify-center rounded-lg py-2 min-h-[52px] transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#1E3A2F] text-white'
                            : isToday
                            ? 'bg-zinc-100 text-zinc-900 font-semibold'
                            : 'text-zinc-600 hover:bg-zinc-50'
                        }`}
                      >
                        <span className="text-[10px] uppercase font-medium">
                          {day.toLocaleDateString('pt-BR', { weekday: 'short' }).slice(0, 3)}
                        </span>
                        <span className="text-sm font-semibold tabular-nums mt-0.5">
                          {day.getDate()}
                        </span>
                      </button>
                    )
                  })}
                </div>

                <div className="rounded-lg border border-zinc-200/80 bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-zinc-900">
                      {`${selectedMobileDay.getFullYear()}-${selectedMobileDay.getMonth()}-${selectedMobileDay.getDate()}` ===
                      todayKey
                        ? 'Hoje'
                        : selectedMobileDay.toLocaleDateString('pt-BR', {
                            weekday: 'long',
                            day: '2-digit',
                            month: '2-digit',
                          })}
                    </h3>
                    <button
                      type="button"
                      onClick={() => openQuickCreateForDate(selectedMobileDay)}
                      className="text-xs font-medium text-[#1E3A2F] hover:underline cursor-pointer"
                    >
                      + Novo neste dia
                    </button>
                  </div>

                  {(() => {
                    const mobileDayTasks = filteredItems.filter((item) => {
                      const d = new Date(item.start_at)
                      const itemDay = new Date(d.getFullYear(), d.getMonth(), d.getDate())
                      const targetDay = new Date(
                        selectedMobileDay.getFullYear(),
                        selectedMobileDay.getMonth(),
                        selectedMobileDay.getDate()
                      )
                      if (item.all_day && !item.is_completed && itemDay < startOfToday) {
                        return targetDay.getTime() === startOfToday.getTime()
                      }
                      return itemDay.getTime() === targetDay.getTime()
                    })

                    if (mobileDayTasks.length === 0) {
                      return (
                        <p className="py-4 text-center text-xs text-zinc-500">
                          Nenhum compromisso para este dia.
                        </p>
                      )
                    }

                    return (
                      <div className="divide-y divide-zinc-100">
                        {mobileDayTasks.map((item) => {
                          const folder = folders.find((f) => f.id === item.folder_id)
                          const isOverdue = !item.is_completed && new Date(item.start_at) < now
                          return (
                            <div
                              key={item.id}
                              className={`flex items-center justify-between gap-3 py-3 min-h-[48px] ${
                                item.is_completed || isOverdue ? 'opacity-50' : ''
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => handleToggleComplete(item)}
                                  aria-label="Concluir"
                                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 cursor-pointer ${
                                    item.is_completed
                                      ? 'border-[#1E3A2F] bg-[#1E3A2F] text-white'
                                      : 'border-zinc-300 bg-white'
                                  }`}
                                >
                                  {item.is_completed && <Check className="h-4 w-4" />}
                                </button>
                                <div
                                  className="min-w-0 flex-1 cursor-pointer"
                                  onClick={() => openEditModal(item)}
                                >
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                                      style={{ backgroundColor: folder?.color || '#1E3A2F' }}
                                    />
                                    <span
                                      className={`text-sm font-medium truncate ${
                                        item.is_completed ? 'line-through text-zinc-400' : 'text-zinc-900'
                                      }`}
                                    >
                                      {item.title}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2 mt-0.5 text-xs text-zinc-500 tabular-nums">
                                    <span>
                                      {item.all_day
                                        ? 'Dia inteiro'
                                        : new Date(item.start_at).toLocaleTimeString('pt-BR', {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                          })}
                                    </span>
                                    {item.shared_from_label && (
                                      <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700">
                                        De: {item.shared_from_label}
                                      </span>
                                    )}
                                    {item.location && (
                                      <a
                                        href={buildWazeUrl(item.location)}
                                        target="_blank"
                                        rel="noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                        className="rounded bg-sky-50 border border-sky-200 px-1.5 py-0.5 text-[10px] font-medium text-sky-700"
                                      >
                                        Waze
                                      </a>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )
                  })()}
                </div>
              </div>

              {/* DESKTOP: Grade Semanal 24h */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
              <div className="min-w-[760px]">
                {/* Cabeçalho dos dias */}
                <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-slate-200 bg-slate-50/70">
                  <div className="py-3 text-center text-[11px] font-medium text-slate-400 border-r border-slate-200">
                    Sem {getWeekNumber(weekDays[0])}
                  </div>
                  {weekDays.map((day) => {
                    const key = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`
                    const isToday = key === todayKey
                    return (
                      <div
                        key={key}
                        onClick={() => setSelectedDayForModal(day)}
                        className="py-2 text-center border-r border-slate-200 last:border-r-0 cursor-pointer hover:bg-slate-100/60"
                      >
                        <div className="text-[11px] font-semibold uppercase text-slate-500">
                          {day.toLocaleDateString('pt-BR', { weekday: 'short' })}
                        </div>
                        <div className="mt-1 flex justify-center">
                          <span
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
                              isToday ? 'bg-blue-600 text-white' : 'text-slate-800'
                            }`}
                          >
                            {day.getDate()}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Linha de Dia Inteiro / Tarefas */}
                <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-slate-200 bg-slate-50/30">
                  <div className="py-2 text-center text-[10px] font-medium text-slate-400 border-r border-slate-200">
                    Dia
                  </div>
                  {weekDays.map((day) => {
                    const allDayItems = filteredItems.filter((item) => {
                      if (!item.all_day) return false
                      const d = new Date(item.start_at)
                      const itemDay = new Date(d.getFullYear(), d.getMonth(), d.getDate())
                      const cellDay = new Date(day.getFullYear(), day.getMonth(), day.getDate())
                      if (!item.is_completed && itemDay < startOfToday) {
                        return cellDay.getTime() === startOfToday.getTime()
                      }
                      return itemDay.getTime() === cellDay.getTime()
                    })
                    return (
                      <div
                        key={day.toISOString()}
                        className="min-h-[36px] p-1 space-y-1 border-r border-slate-200 last:border-r-0"
                      >
                        {allDayItems.map((item) => {
                          const folder = folders.find((f) => f.id === item.folder_id)
                          return (
                            <div
                              key={item.id}
                              onClick={() => handleToggleComplete(item)}
                              className={`truncate rounded px-1.5 py-0.5 text-[11px] font-medium text-white cursor-pointer ${
                                item.is_completed ? 'opacity-50 line-through' : ''
                              }`}
                              style={{ backgroundColor: folder?.color || '#10B981' }}
                              title={item.title}
                            >
                              {item.title}
                            </div>
                          )
                        })}
                      </div>
                    )
                  })}
                </div>

                {/* Grade de Horários */}
                <div ref={weekScrollRef} className="relative max-h-[620px] overflow-y-auto">
                  {hours.map((hour) => (
                    <div
                      key={hour}
                      className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-slate-100 last:border-b-0"
                    >
                      <div className="h-12 pr-2 pt-1 text-right text-[11px] text-slate-400 border-r border-slate-200">
                        {String(hour).padStart(2, '0')}:00
                      </div>
                      {weekDays.map((day) => {
                        const key = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`
                        const isToday = key === todayKey
                        const isPastDay = day < startOfToday
                        const hourItems = filteredItems.filter((item) => {
                          if (item.all_day) return false
                          const d = new Date(item.start_at)
                          return (
                            d.getFullYear() === day.getFullYear() &&
                            d.getMonth() === day.getMonth() &&
                            d.getDate() === day.getDate() &&
                            d.getHours() === hour
                          )
                        })

                        return (
                          <div
                            key={`${key}-${hour}`}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              e.stopPropagation()
                              handleDropOnSlot(day, hour)
                            }}
                            onClick={() => {
                              const clicked = new Date(day)
                              clicked.setHours(hour, 0, 0, 0)
                              openQuickCreateForDate(clicked)
                            }}
                            className={`relative h-12 border-r border-slate-200 last:border-r-0 p-0.5 cursor-pointer hover:bg-slate-50 ${
                              isPastDay ? 'opacity-60' : ''
                            }`}
                          >
                            {isToday && Math.floor(nowHour) === hour && (
                              <div
                                className="absolute inset-x-0 z-10 flex items-center pointer-events-none"
                                style={{ top: `${(nowHour - hour) * 100}%` }}
                              >
                                <span className="h-2.5 w-2.5 -ml-1 rounded-full bg-red-500" />
                                <div className="h-0.5 flex-1 bg-red-500" />
                              </div>
                            )}
                            {hourItems.map((item) => {
                              const folder = folders.find((f) => f.id === item.folder_id)
                              const isOverdue = !item.is_completed && new Date(item.start_at) < now
                              const startD = new Date(item.start_at)
                              const endD = item.end_at
                                ? new Date(item.end_at)
                                : new Date(startD.getTime() + 3600000)
                              const timeStr = startD.toLocaleTimeString('pt-BR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                              const endStr = endD.toLocaleTimeString('pt-BR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                              const durationHours = Math.max(
                                0.5,
                                (endD.getTime() - startD.getTime()) / 3600000
                              )
                              return (
                                <div
                                  key={item.id}
                                  draggable
                                  onDragStart={(e) => {
                                    e.stopPropagation()
                                    setDraggedItemId(item.id)
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    openEditModal(item)
                                  }}
                                  className={`relative z-10 overflow-hidden rounded px-1.5 py-0.5 text-[11px] font-medium text-white shadow-2xs cursor-grab active:cursor-grabbing ${
                                    item.is_completed || isOverdue ? 'opacity-50' : ''
                                  } ${item.is_completed ? 'line-through' : ''}`}
                                  style={{
                                    backgroundColor: folder?.color || '#10B981',
                                    minHeight: `${Math.min(durationHours * 44, 180)}px`,
                                  }}
                                  title={`${timeStr} - ${endStr} ${item.title}`}
                                >
                                  <div className="truncate font-semibold">{item.title}</div>
                                  <div className="text-[10px] opacity-90">
                                    {timeStr} – {endStr}
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            </>
          )
        })()
      ) : (
        /* VISUALIZAÇÃO DIA */
        <div className="space-y-2.5">
          {listItems.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500">
              Nenhum compromisso para este período.
            </div>
          ) : (
            listItems.map((item) => {
              const folder = folders.find((f) => f.id === item.folder_id)
              const isOverdue = !item.is_completed && new Date(item.start_at) < now
              const sharedCount = (participantsMap[item.id] || []).length

              return (
                <div
                  key={item.id}
                  className={`flex items-start justify-between gap-3 rounded-xl border bg-white p-4 transition ${
                    item.is_completed || isOverdue ? 'opacity-50 border-slate-200' : 'border-slate-200 shadow-2xs'
                  }`}
                  style={{ borderLeftWidth: '6px', borderLeftColor: folder?.color || '#10B981' }}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleComplete(item)}
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border cursor-pointer ${
                        item.is_completed
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-400 bg-white'
                      }`}
                    >
                      {item.is_completed && <Check className="h-4 w-4" />}
                    </button>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`font-semibold text-slate-900 ${item.is_completed ? 'line-through' : ''}`}>
                          {item.title}
                        </span>
                        {sharedCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-700">
                            <Users className="h-3 w-3" /> +{sharedCount}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span>
                          {new Date(item.start_at).toLocaleString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {item.recurrence_rule && item.recurrence_rule !== 'none' && (
                          <span className="inline-flex items-center gap-1">
                            <Repeat className="h-3.5 w-3.5" /> {item.recurrence_rule}
                          </span>
                        )}
                        {item.alarm_minutes_before !== null && (
                          <span className="inline-flex items-center gap-1">
                            <Bell className="h-3.5 w-3.5" /> {item.alarm_minutes_before}m
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <a
                      href={buildGoogleCalendarUrl(item)}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}
        </div>
      </div>

      {/* Modal Tarefas do Dia */}
      {selectedDayForModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-lg font-bold text-slate-900">
                Tarefas de {selectedDayForModal.toLocaleDateString('pt-BR')}
              </h3>
              <button
                type="button"
                onClick={() => {
                  const d = selectedDayForModal
                  setSelectedDayForModal(null)
                  openQuickCreateForDate(d)
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>Adicionar Nova</span>
              </button>
            </div>

            {(() => {
              const dayTasks = filteredItems.filter((item) => {
                const d = new Date(item.start_at)
                const itemDay = new Date(d.getFullYear(), d.getMonth(), d.getDate())
                const targetDay = new Date(
                  selectedDayForModal.getFullYear(),
                  selectedDayForModal.getMonth(),
                  selectedDayForModal.getDate()
                )
                if (item.all_day && !item.is_completed && itemDay < startOfToday) {
                  return targetDay.getTime() === startOfToday.getTime()
                }
                return itemDay.getTime() === targetDay.getTime()
              })

              if (dayTasks.length === 0) {
                return (
                  <p className="py-6 text-center text-sm text-slate-500">
                    Nenhuma tarefa ou compromisso para este dia.
                  </p>
                )
              }

              return (
                <div className="space-y-2">
                  {dayTasks.map((item) => {
                    const folder = folders.find((f) => f.id === item.folder_id)
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-3"
                        style={{ borderLeftWidth: '4px', borderLeftColor: folder?.color || '#10B981' }}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleToggleComplete(item)}
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border cursor-pointer ${
                              item.is_completed
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-400 bg-white'
                            }`}
                          >
                            {item.is_completed && <Check className="h-3.5 w-3.5" />}
                          </button>
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-medium truncate ${
                                item.is_completed ? 'line-through text-slate-400' : 'text-slate-900'
                              }`}
                            >
                              {item.title}
                            </p>
                            <p className="text-xs text-slate-500">
                              {item.all_day
                                ? 'Dia inteiro'
                                : new Date(item.start_at).toLocaleTimeString('pt-BR', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDayForModal(null)
                              openDuplicateModal(item)
                            }}
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                            title="Duplicar evento"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDayForModal(null)
                              openEditModal(item)
                            }}
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                            title="Editar evento"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(item.id)}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            title="Excluir evento"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })()}

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedDayForModal(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Criação Rápida + Compartilhamento */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-slate-900 mb-3">
              {editingItemId ? 'Editar Compromisso / Tarefa' : 'Novo Compromisso / Tarefa'}
            </h3>
            {editingSharedFrom && (
              <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800">
                <Users className="h-4 w-4 shrink-0" />
                <span>Evento enviado por {editingSharedFrom}</span>
              </div>
            )}
            <form onSubmit={handleCreateItem} className="space-y-3">
              {!editingItemId && (
                <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-2.5 space-y-1.5">
                  <label className="block text-[11px] font-medium text-zinc-600">
                    Preencher com texto (IA)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={quickAiText}
                      onChange={(e) => setQuickAiText(e.target.value)}
                      placeholder={
                        isListening
                          ? 'Ouvindo... fale sua tarefa ou compromisso'
                          : 'Ex: "ligar mae" ou "Dentista sexta às 10h"'
                      }
                      className="flex-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleVoiceInput}
                      title="Falar tarefa ou compromisso"
                      className={`inline-flex items-center justify-center rounded-md border px-2.5 py-1.5 text-xs cursor-pointer ${
                        isListening
                          ? 'border-rose-500 bg-rose-50 text-rose-700 animate-pulse'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      {isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickAiFill()}
                      disabled={quickAiLoading}
                      className="rounded-md bg-[#1E3A2F] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60 cursor-pointer"
                    >
                      {quickAiLoading ? 'Lendo...' : 'Preencher'}
                    </button>
                  </div>
                  {quickAiError && <p className="text-[11px] text-rose-700">{quickAiError}</p>}
                </div>
              )}
              <input
                type="text"
                required
                placeholder="Adicionar título"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Local ou link do Waze/Maps (opcional)"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <textarea
                placeholder="Descrição (opcional)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {allDay ? (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Data</label>
                  <input
                    type="date"
                    required
                    value={startAt.slice(0, 10)}
                    onChange={(e) => {
                      if (e.target.value) {
                        setStartAt(`${e.target.value}T09:00`)
                        setEndAt(`${e.target.value}T10:00`)
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Início</label>
                    <input
                      type="datetime-local"
                      required
                      value={startAt}
                      onChange={(e) => handleStartAtChange(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Fim (1h padrão)</label>
                    <input
                      type="datetime-local"
                      required
                      value={endAt}
                      onChange={(e) => setEndAt(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}
              <div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-600">Grupo / Cor</label>
                    <button
                      type="button"
                      onClick={() => setShowNewGroup((v) => !v)}
                      className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                    >
                      + Novo grupo
                    </button>
                  </div>
                  <select
                    value={folderId}
                    onChange={(e) => setFolderId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {showNewGroup && (
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <input
                    type="text"
                    placeholder="Ex: Médico, Urgente..."
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-sm"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {FIXED_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setNewGroupColor(c)}
                          className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                            newGroupColor === c ? 'border-slate-900 scale-110' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newGroupName.trim()) return
                        await addFolder(newGroupName.trim(), newGroupColor)
                        setNewGroupName('')
                        setShowNewGroup(false)
                      }}
                      className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white cursor-pointer"
                    >
                      Adicionar
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={recurrenceRule}
                  onChange={(e) => setRecurrenceRule(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="none">Sem recorrência</option>
                  <option value="daily">Diária</option>
                  <option value="weekly">Semanal</option>
                  <option value="monthly">Mensal</option>
                  <option value="interval_hours">Personalizada (a cada X horas)</option>
                </select>
                {recurrenceRule === 'interval_hours' && (
                  <input
                    type="number"
                    min={1}
                    value={recurrenceInterval}
                    onChange={(e) => setRecurrenceInterval(e.target.value)}
                    placeholder="A cada quantas horas?"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                )}
              </div>

              {recurrenceRule !== 'none' && (
                <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-2">
                  <label className="block text-xs font-medium text-zinc-700">Termina em:</label>
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={recurrenceEndType}
                      onChange={(e) =>
                        setRecurrenceEndType(e.target.value as 'never' | 'date' | 'count')
                      }
                      className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="never">Nunca</option>
                      <option value="date">Na data</option>
                      <option value="count">Após X ocorrências</option>
                    </select>
                    {recurrenceEndType === 'date' && (
                      <input
                        type="date"
                        value={recurrenceEndDate}
                        onChange={(e) => setRecurrenceEndDate(e.target.value)}
                        className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    )}
                    {recurrenceEndType === 'count' && (
                      <input
                        type="number"
                        min={1}
                        value={recurrenceCount}
                        onChange={(e) => setRecurrenceCount(e.target.value)}
                        className="w-24 rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                        placeholder="Ex: 10"
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Envio direto para agenda de familiares conectados */}
              {connections.length > 0 && (
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-xs font-semibold text-slate-700 mb-2">
                    Enviar para a agenda de:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {connections.map((c) => {
                      const checked = sharedMemberIds.includes(c.id)
                      return (
                        <label
                          key={c.id}
                          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-1 text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSharedMemberIds((prev) =>
                                checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                              )
                            }
                          />
                          <span>
                            {c.nickname} ({c.connected_email})
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center rounded-lg border border-slate-200 p-3">
                <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alarmEnabled}
                    onChange={(e) => setAlarmEnabled(e.target.checked)}
                  />
                  <span>Criar alarme com voz</span>
                </label>
                {alarmEnabled && (
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-600">Horário:</label>
                    <input
                      type="time"
                      value={alarmTime}
                      onChange={(e) => setAlarmTime(e.target.value)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                  </div>
                )}
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={(e) => setAllDay(e.target.checked)}
                />
                Dia inteiro
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Duplicar Evento */}
      {duplicateTargetItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/30 p-4">
          <div className="w-full max-w-sm rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
            <h3 className="text-base font-semibold text-zinc-900 mb-1">Duplicar Evento</h3>
            <p className="text-xs text-zinc-500 mb-3 truncate">{duplicateTargetItem.title}</p>
            <form onSubmit={handleConfirmDuplicate} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Nova data e horário
                </label>
                <input
                  type="datetime-local"
                  required
                  value={duplicateDateTime}
                  onChange={(e) => setDuplicateDateTime(e.target.value)}
                  className="w-full h-10 rounded-md border border-zinc-200 px-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDuplicateTargetItem(null)}
                  className="h-9 rounded-md border border-zinc-200 px-3 text-xs font-medium text-zinc-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="h-9 rounded-md bg-[#1E3A2F] px-3.5 text-xs font-medium text-white cursor-pointer"
                >
                  Duplicar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Convites de Eventos (Aceitar / Recusar) */}
      {showInvitesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/30 p-4">
          <div className="w-full max-w-lg rounded-lg border border-zinc-200 bg-white p-6 shadow-sm max-h-[85vh] overflow-y-auto">
            <h3 className="text-base font-semibold text-zinc-900 mb-1">Convites de Eventos</h3>
            <p className="text-xs text-zinc-500 mb-4">
              Eventos enviados por familiares aguardando sua aprovação.
            </p>
            {pendingRequests.length === 0 ? (
              <p className="py-6 text-center text-sm text-zinc-500">
                Nenhum convite pendente no momento.
              </p>
            ) : (
              <div className="divide-y divide-zinc-100">
                {pendingRequests.map((req) => (
                  <div key={req.id} className="py-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#1E3A2F] bg-emerald-50 border border-emerald-200 rounded px-2 py-0.5">
                        Enviado por {req.sender_name}
                      </span>
                      <span className="text-xs tabular-nums text-zinc-500">
                        {new Date(req.start_at).toLocaleString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-zinc-900">{req.title}</p>
                    {req.description && (
                      <p className="text-xs text-zinc-600">{req.description}</p>
                    )}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleRespondShareRequest(req, 'accepted')}
                        className="h-8 rounded-md bg-[#1E3A2F] px-3 text-xs font-medium text-white hover:bg-[#162B23] cursor-pointer"
                      >
                        Aceitar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRespondShareRequest(req, 'rejected')}
                        className="h-8 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                      >
                        Recusar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setShowInvitesModal(false)}
                className="h-9 rounded-md border border-zinc-200 px-3.5 text-xs font-medium text-zinc-700 cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Sincronizar Google Agenda (.ics) */}
      {showGoogleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 mb-2">
              Sincronizar Google Agenda (.ics)
            </h3>
            <p className="text-xs text-slate-600 mb-3">
              No Google Agenda, vá em <strong>Configurações &gt; Integrar agenda</strong> e cole
              abaixo o <strong>Endereço secreto no formato iCal</strong>:
            </p>
            {googleSyncMsg && (
              <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800">
                {googleSyncMsg}
              </div>
            )}
            <form onSubmit={handleSyncGoogleCalendar} className="space-y-3">
              <input
                type="url"
                required
                value={icsUrl}
                onChange={(e) => setIcsUrl(e.target.value)}
                placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowGoogleModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm cursor-pointer"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={syncingGoogle}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
                >
                  {syncingGoogle ? 'Sincronizando...' : 'Importar Eventos'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
