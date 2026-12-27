import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { DatePicker } from '../components/ui/DatePicker'
import { TimePicker } from '../components/ui/TimePicker'
import { ShareWithFamilyButton } from '../components/FamilyShareModals'
import { PhysicalActivitySummary } from '../components/PhysicalActivitySummary'
import { TitleAutocompleteInput } from '../components/TitleAutocompleteInput'
import { getLocalDateString } from '../lib/localDate'
import {
  buildWhatsAppUrl,
  findSimilarEvents,
  isDeviceContactPickerSupported,
  pickDeviceContact,
  type AgendaItemWithContact,
} from '../lib/contactMemory'
import {
  ArrowLeft,
  Bell,
  Briefcase,
  Calendar,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Dumbbell,
  ExternalLink,
  ImagePlus,
  HeartPulse,
  Info,
  LayoutGrid,
  MapPin,
  MessageCircle,
  Mic,
  MicOff,
  Navigation,
  Pencil,
  Phone,
  RefreshCw,
  Repeat,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  Undo2,
  User,
  Users,
  X,
} from 'lucide-react'
import { neon } from '../lib/neon'
import { useAuth } from '../contexts/AuthContext'
import { useFamily } from '../contexts/FamilyContext'
import type { AgendaItem, EventShareRequest } from '../types/database'

type ViewMode = 'month' | 'week' | 'lists'

const CHROME_SILVER_COLOR = '#C9CDD2'

const FIXED_COLORS = [
  '#00E5FF', // Ciano
  '#FF35B8', // Pink
  '#B5FF00', // Verde ácido
  '#9B5CFF', // Roxo
  '#2979FF', // Azul elétrico
  '#FF6B00', // Laranja
  '#FFE600', // Amarelo
  '#FF334F', // Vermelho
  '#00FF88', // Verde laser
  '#FF00E5', // Magenta
  '#00FFC8', // Turquesa
  '#FF4D6D', // Coral
  '#6C3BFF', // Violeta intenso
  '#D4FF00', // Lima
  '#4169FF', // Azul royal
  CHROME_SILVER_COLOR, // Prata Cromada (metálico espelhado)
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
  const { members, folders, connections, selectedMemberId, visibleFolderIds, updateFolder, addFolder, deleteFolder } =
    useFamily()
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null)
  const [categoryError, setCategoryError] = useState('')

  const [items, setItems] = useState<AgendaItem[]>([])
  const [participantsMap, setParticipantsMap] = useState<Record<string, string[]>>({})
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState<ViewMode>('week')
  const [selectedMobileDay, setSelectedMobileDay] = useState<Date>(() => new Date())
  const [referenceDate, setReferenceDate] = useState(() => new Date())
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all')
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([])
  const [draftCategoryIds, setDraftCategoryIds] = useState<string[]>([])
  const [showMobileCategoriesModal, setShowMobileCategoriesModal] = useState(false)
  const [mobileDayDetailDate, setMobileDayDetailDate] = useState<Date | null>(null)
  const [monthZoom, setMonthZoom] = useState<number>(1)
  const pinchStartDistRef = useRef<number | null>(null)
  const pinchStartZoomRef = useRef<number>(1)
  const [agendaSearch, setAgendaSearch] = useState('')
  const [selectedDayForModal, setSelectedDayForModal] = useState<Date | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [convertingListTaskId, setConvertingListTaskId] = useState<string | null>(null)
  const [modalFormError, setModalFormError] = useState('')
  const [quickAiSuccess, setQuickAiSuccess] = useState('')
  const [aiImageFile, setAiImageFile] = useState<{
    name: string
    dataUrl: string
    base64: string
    mimeType: string
  } | null>(null)
  const [aiImageLoading, setAiImageLoading] = useState(false)
  const [aiImageWarning, setAiImageWarning] = useState('')
  const aiImageInputRef = useRef<HTMLInputElement>(null)
  const timeInputRef = useRef<HTMLInputElement>(null)
  const [locationConfirmed, setLocationConfirmed] = useState(false)
  const [contactName, setContactName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [memoryDismissed, setMemoryDismissed] = useState(false)
  const [memoryIndex, setMemoryIndex] = useState(0)
  const [showMemoryPicker, setShowMemoryPicker] = useState(false)
  const [savingItem, setSavingItem] = useState(false)

  // Aba Listas (tarefas sem data/horário)
  const [listStatusFilter, setListStatusFilter] = useState<'all' | 'pending' | 'completed'>('all')
  const [listsSubTab, setListsSubTab] = useState<'tasks' | 'fitness'>('tasks')
  const [showListModal, setShowListModal] = useState(false)
  const [editingListItemId, setEditingListItemId] = useState<string | null>(null)
  const [listTitle, setListTitle] = useState('')
  const [listDescription, setListDescription] = useState('')
  const [listFolderId, setListFolderId] = useState('')
  const [listDate, setListDate] = useState('')
  const [listTime, setListTime] = useState('')
  const [listFormError, setListFormError] = useState('')
  const [listVoiceState, setListVoiceState] = useState<'idle' | 'listening' | 'processing'>('idle')
  const [listVoiceError, setListVoiceError] = useState('')
  const listRecognitionRef = useRef<any>(null)
  const [savingListTask, setSavingListTask] = useState(false)
  const [transferringListId, setTransferringListId] = useState<string | null>(null)
  const [listToast, setListToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  function showToastMessage(type: 'ok' | 'err', text: string) {
    setListToast({ type, text })
    window.setTimeout(() => {
      setListToast((curr) => (curr?.text === text ? null : curr))
    }, 3500)
  }

  function stopListVoice() {
    try {
      listRecognitionRef.current?.stop()
    } catch {
      // ignore
    }
    listRecognitionRef.current = null
    setListVoiceState('idle')
  }

  function handleListVoiceInput() {
    setListVoiceError('')
    if (listVoiceState === 'listening') {
      stopListVoice()
      return
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition

    if (!SpeechRec) {
      setListVoiceError('Seu navegador não suporta reconhecimento de voz. Você pode digitar normalmente.')
      return
    }

    try {
      const recognition = new SpeechRec()
      recognition.lang = 'pt-BR'
      recognition.interimResults = false
      recognition.maxAlternatives = 1

      recognition.onstart = () => {
        setListVoiceState('listening')
      }
      recognition.onspeechend = () => {
        setListVoiceState('processing')
      }
      recognition.onresult = (event: any) => {
        const transcript = (event?.results?.[0]?.[0]?.transcript || '').trim()
        if (transcript) {
          setListTitle((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript))
        }
        setListVoiceState('idle')
        listRecognitionRef.current = null
      }
      recognition.onerror = (event: any) => {
        const code = event?.error
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setListVoiceError('Permissão de microfone negada. Você pode continuar digitando normalmente.')
        } else if (code !== 'aborted') {
          setListVoiceError('Não foi possível capturar o áudio. Tente novamente ou digite o título.')
        }
        setListVoiceState('idle')
        listRecognitionRef.current = null
      }
      recognition.onend = () => {
        setListVoiceState('idle')
        listRecognitionRef.current = null
      }

      listRecognitionRef.current = recognition
      recognition.start()
    } catch {
      setListVoiceError('Não foi possível iniciar o microfone. Você pode digitar normalmente.')
      setListVoiceState('idle')
    }
  }

  function openNewListModal() {
    stopListVoice()
    setEditingListItemId(null)
    setListTitle('')
    setListDescription('')
    setListFolderId('')
    setListDate('')
    setListTime('')
    setListFormError('')
    setListVoiceError('')
    setShowListModal(true)
  }

  function openEditListModal(item: AgendaItem) {
    setEditingListItemId(item.id)
    setListTitle(item.title)
    setListDescription(item.description || '')
    setListFolderId(item.folder_id || '')
    setListDate('')
    setListTime('')
    setListFormError('')
    setShowListModal(true)
  }

  async function handleSaveListTask(e: FormEvent) {
    e.preventDefault()
    if (!user || !listTitle.trim() || savingListTask) return

    // MODO CRIAÇÃO (NOVA TAREFA): somente título -> cria em Listas sem data, horário ou categoria
    if (!editingListItemId) {
      setSavingListTask(true)
      try {
        const nowIso = new Date().toISOString()
        const res = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create_agenda',
            userId: user.id,
            payload: {
              title: listTitle.trim(),
              description: null,
              folder_id: null,
              start_at: nowIso,
              end_at: null,
              all_day: true,
              recurrence_rule: 'none',
              source_type: 'list',
            },
          }),
        })
        const data = await res.json()
        if (!res.ok || !data.row) {
          showToastMessage('err', data.error || 'Erro ao criar tarefa.')
          return
        }
        setItems((prev) => [...prev, data.row as AgendaItem])
        setShowListModal(false)
        setListTitle('')
      } catch {
        showToastMessage('err', 'Falha de conexão ao salvar tarefa.')
      } finally {
        setSavingListTask(false)
      }
      return
    }

    // MODO EDIÇÃO (EDITAR TAREFA): valida regras de data/horário
    if (!listDate && listTime) {
      setListFormError('Selecione uma data para utilizar este horário.')
      return
    }
    setListFormError('')
    setSavingListTask(true)

    try {
      const existing = items.find((i) => i.id === editingListItemId)
      const movingToAgenda = Boolean(listDate)
      const defaultDotId = folders.find((f) => f.name.trim() === '.')?.id || null
      const targetFolderId = listFolderId || defaultDotId

      let computedStart = existing ? new Date(existing.start_at) : new Date()
      let computedEnd: Date | null = existing?.end_at ? new Date(existing.end_at) : null
      let computedAllDay = true

      if (listDate && !listTime) {
        const [y, m, d] = listDate.split('-').map(Number)
        computedStart = new Date(y, (m || 1) - 1, d || 1, 9, 0, 0, 0)
        computedEnd = new Date(computedStart.getTime() + 3600000)
        computedAllDay = true
      } else if (listDate && listTime) {
        const [y, m, d] = listDate.split('-').map(Number)
        const [hh, mm] = listTime.split(':').map(Number)
        computedStart = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0)
        computedEnd = new Date(computedStart.getTime() + 3600000)
        computedAllDay = false
      }

      const res = await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_agenda',
          userId: user.id,
          payload: {
            id: editingListItemId,
            title: listTitle.trim(),
            description: listDescription.trim() || null,
            location: existing?.location || null,
            folder_id: targetFolderId,
            start_at: computedStart.toISOString(),
            end_at: computedEnd?.toISOString() || null,
            all_day: computedAllDay,
            recurrence_rule: 'none',
          },
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.row) {
        showToastMessage('err', data.error || 'Erro ao atualizar tarefa.')
        return
      }
      let updatedRow = data.row as AgendaItem
      if (movingToAgenda && existing?.source_type === 'list') {
        const tr = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'transfer_list_to_agenda',
            userId: user.id,
            payload: {
              id: editingListItemId,
              start_at: computedStart.toISOString(),
              end_at: computedEnd?.toISOString() || null,
              all_day: computedAllDay,
            },
          }),
        })
        const trData = await tr.json()
        if (tr.ok && trData.row) {
          updatedRow = trData.row as AgendaItem
          showToastMessage('ok', 'Tarefa agendada na Agenda.')
        }
      }
      setItems((prev) => prev.map((i) => (i.id === editingListItemId ? updatedRow : i)))
      setShowListModal(false)
      setListTitle('')
      setListDescription('')
      setListDate('')
      setListTime('')
      setListFormError('')
      setEditingListItemId(null)
    } catch {
      showToastMessage('err', 'Falha de conexão ao salvar tarefa.')
    } finally {
      setSavingListTask(false)
    }
  }

  useEffect(() => {
    if (!selectedDayForModal && !showMobileCategoriesModal && !showModal) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedDayForModal(null)
        setShowMobileCategoriesModal(false)
        setShowModal(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedDayForModal, showMobileCategoriesModal, showModal])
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
  const [recurringDeleteTarget, setRecurringDeleteTarget] = useState<{
    item: AgendaItem
    scope: 'single' | 'following' | 'all'
  } | null>(null)
  const [recurringEditPending, setRecurringEditPending] = useState<{
    item: AgendaItem
    updatedFields: Record<string, unknown>
    payload: Record<string, unknown>
    scope: 'single' | 'following' | 'all'
  } | null>(null)
  const [processingRecurrenceAction, setProcessingRecurrenceAction] = useState(false)
  const [undoingGlobal, setUndoingGlobal] = useState(false)
  const [lastUndoAction, setLastUndoAction] = useState<
    | { type: 'create'; createdId: string; title: string; timestamp: number }
    | { type: 'update'; itemId: string; previousItem: AgendaItem; label: string; timestamp: number }
    | { type: 'delete'; deletedItem: AgendaItem; label: string; timestamp: number }
    | null
  >(null)

  const undoStorageKey = user ? `hub_agenda_last_undo_${user.id}` : null

  useEffect(() => {
    if (!undoStorageKey) return
    try {
      const raw = localStorage.getItem(undoStorageKey)
      if (raw) setLastUndoAction(JSON.parse(raw))
    } catch {
      // ignore
    }
  }, [undoStorageKey])

  function recordUndoAction(
    action:
      | { type: 'create'; createdId: string; title: string; timestamp: number }
      | { type: 'update'; itemId: string; previousItem: AgendaItem; label: string; timestamp: number }
      | { type: 'delete'; deletedItem: AgendaItem; label: string; timestamp: number }
      | null
  ) {
    setLastUndoAction(action)
    if (!undoStorageKey) return
    try {
      if (action) localStorage.setItem(undoStorageKey, JSON.stringify(action))
      else localStorage.removeItem(undoStorageKey)
    } catch {
      // ignore
    }
  }

  async function handleGlobalUndo() {
    if (!lastUndoAction || !user || undoingGlobal) return
    setUndoingGlobal(true)
    try {
      if (lastUndoAction.type === 'create') {
        const res = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'delete_agenda',
            userId: user.id,
            payload: { id: lastUndoAction.createdId },
          }),
        })
        if (!res.ok) throw new Error('Falha ao desfazer criação.')
        setItems((prev) => prev.filter((i) => i.id !== lastUndoAction.createdId))
        recordUndoAction(null)
        showToastMessage('ok', `Criação desfeita ("${lastUndoAction.title}").`)
      } else if (lastUndoAction.type === 'update') {
        const prevItem = lastUndoAction.previousItem
        const res = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'update_agenda',
            userId: user.id,
            payload: {
              id: prevItem.id,
              title: prevItem.title,
              description: prevItem.description,
              location: prevItem.location,
              start_at: prevItem.start_at,
              end_at: prevItem.end_at,
              all_day: prevItem.all_day,
              folder_id: prevItem.folder_id,
              is_completed: prevItem.is_completed,
              completed_at: prevItem.completed_at,
              recurrence_rule: prevItem.recurrence_rule,
              recurrence_interval: prevItem.recurrence_interval,
              recurrence_end_type: prevItem.recurrence_end_type,
              recurrence_end_date: prevItem.recurrence_end_date,
              recurrence_count: prevItem.recurrence_count,
              recurrence_exceptions: (prevItem as AgendaItem & { recurrence_exceptions?: unknown }).recurrence_exceptions ?? null,
            },
          }),
        })
        if (!res.ok) throw new Error('Falha ao restaurar estado anterior.')
        setItems((prev) =>
          prev
            .map((i) => (i.id === prevItem.id ? prevItem : i))
            .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())
        )
        recordUndoAction(null)
        showToastMessage('ok', lastUndoAction.label)
      } else if (lastUndoAction.type === 'delete') {
        const del = lastUndoAction.deletedItem
        const res = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create_agenda',
            userId: user.id,
            payload: {
              title: del.title,
              description: del.description,
              location: del.location,
              start_at: del.start_at,
              end_at: del.end_at,
              all_day: del.all_day,
              folder_id: del.folder_id,
              recurrence_rule: del.recurrence_rule || 'none',
              recurrence_interval: del.recurrence_interval,
              recurrence_end_type: del.recurrence_end_type || 'never',
              recurrence_end_date: del.recurrence_end_date,
              recurrence_count: del.recurrence_count,
              alarm_minutes_before: del.alarm_minutes_before,
              source_type: del.source_type || 'manual',
            },
          }),
        })
        const json = await res.json()
        if (!res.ok || !json.row) throw new Error('Falha ao restaurar compromisso.')
        setItems((prev) =>
          [...prev, json.row as AgendaItem].sort(
            (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()
          )
        )
        recordUndoAction(null)
        showToastMessage('ok', lastUndoAction.label)
      }
    } catch {
      showToastMessage('err', 'Não foi possível desfazer a última ação.')
    } finally {
      setUndoingGlobal(false)
    }
  }
  const [dragOverDayKey, setDragOverDayKey] = useState<string | null>(null)
  const [touchDragGhost, setTouchDragGhost] = useState<{
    item: AgendaItem
    x: number
    y: number
    color: string
  } | null>(null)
  const touchLongPressRef = useRef<number | null>(null)
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null)
  const droppingItemRef = useRef(false)
  const [allDay, setAllDay] = useState(false)
  const [folderId, setFolderId] = useState('')
  const [newGroupName, setNewGroupName] = useState('')
  const [newGroupColor, setNewGroupColor] = useState('#EF4444')
  const [showNewGroup, setShowNewGroup] = useState(false)
  const [sharedMemberIds, setSharedMemberIds] = useState<string[]>([])
  const [recurrenceRule, setRecurrenceRule] = useState('none')
  const [recurrenceInterval, setRecurrenceInterval] = useState('1')
  const [recurrenceUnit, setRecurrenceUnit] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('weekly')
  const [recurrenceWeekdays, setRecurrenceWeekdays] = useState<number[]>([])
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

      const exc = ((item as AgendaItem & {
        recurrence_exceptions?: {
          deleted?: string[]
          overrides?: Record<string, Partial<AgendaItem>>
        } | null
      }).recurrence_exceptions || {}) as {
        deleted?: string[]
        overrides?: Record<string, Partial<AgendaItem>>
      }
      const deletedDates = new Set(exc.deleted || [])
      const overrides = exc.overrides || {}
      const step = Math.max(1, Number(item.recurrence_interval) || 1)

      // Verifica se a primeira ocorrência (i=0) foi excluída ou editada individualmente
      const firstKey = getLocalDateString(new Date(item.start_at))
      if (deletedDates.has(firstKey)) {
        result.pop()
      } else if (overrides[firstKey]) {
        result[result.length - 1] = { ...result[result.length - 1], ...overrides[firstKey] }
      }

      for (let i = 1; i <= maxCount; i++) {
        const nextStart = new Date(item.start_at)
        if (item.recurrence_rule === 'daily') nextStart.setDate(nextStart.getDate() + i * step)
        else if (item.recurrence_rule === 'weekly') nextStart.setDate(nextStart.getDate() + i * 7 * step)
        else if (item.recurrence_rule === 'monthly') nextStart.setMonth(nextStart.getMonth() + i * step)
        else if (item.recurrence_rule === 'yearly') nextStart.setFullYear(nextStart.getFullYear() + i * step)
        if (endDateLimit && nextStart > endDateLimit) break

        const occKey = getLocalDateString(nextStart)
        if (deletedDates.has(occKey)) continue

        const nextEnd = item.end_at ? new Date(item.end_at) : null
        if (nextEnd) {
          if (item.recurrence_rule === 'daily') nextEnd.setDate(nextEnd.getDate() + i * step)
          else if (item.recurrence_rule === 'weekly') nextEnd.setDate(nextEnd.getDate() + i * 7 * step)
          else if (item.recurrence_rule === 'monthly') nextEnd.setMonth(nextEnd.getMonth() + i * step)
          else if (item.recurrence_rule === 'yearly') nextEnd.setFullYear(nextEnd.getFullYear() + i * step)
        }
        const baseOcc: AgendaItem = {
          ...item,
          id: `${item.id}__occ_${i}`,
          start_at: nextStart.toISOString(),
          end_at: nextEnd ? nextEnd.toISOString() : null,
          is_completed: false,
        }
        result.push(overrides[occKey] ? { ...baseOcc, ...overrides[occKey] } : baseOcc)
      }
    }
    return result
  }, [items])

  const filteredItems = useMemo(() => {
    return expandedItems.filter((item) => {
      if (item.source_type === 'list') return false
      if (selectedMemberId !== 'all') {
        const shared = participantsMap[item.id] || []
        if (item.family_member_id !== selectedMemberId && !shared.includes(selectedMemberId)) {
          return false
        }
      }
      if (selectedCategoryIds.length > 0) {
        if (!item.folder_id || !selectedCategoryIds.includes(item.folder_id)) {
          return false
        }
      } else if (selectedCategoryId !== 'all' && item.folder_id !== selectedCategoryId) {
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
  }, [expandedItems, participantsMap, selectedMemberId, selectedCategoryId, selectedCategoryIds, visibleFolderIds, agendaSearch])

  const memoryMatches = useMemo(() => {
    if (editingItemId || convertingListTaskId || memoryDismissed) return []
    return findSimilarEvents(title, items as AgendaItemWithContact[])
  }, [title, items, editingItemId, convertingListTaskId, memoryDismissed])

  function applyMemoryMatch(match: AgendaItemWithContact) {
    if (match.location) {
      setLocation(match.location)
      setLocationConfirmed(true)
    }
    if (match.contact_name) setContactName(match.contact_name)
    if (match.contact_phone) setContactPhone(match.contact_phone)
    if (match.folder_id) setFolderId(match.folder_id)
    if (match.description && !description.trim()) setDescription(match.description)
    setMemoryDismissed(true)
    setShowMemoryPicker(false)
    showToastMessage('ok', 'Informações anteriores aplicadas. Revise data e horário antes de salvar.')
  }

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
      if (week.some((d) => d.getMonth() === month)) {
        weeks.push(week)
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

  function openQuickCreateForDate(date?: Date) {
    setConvertingListTaskId(null)
    setModalFormError('')
    setEditingItemId(null)
    setEditingSharedFrom(null)
    setQuickAiText('')
    setQuickAiSuccess('')
    setQuickAiError('')
    setAiImageFile(null)
    setAiImageWarning('')
    setTitle('')
    setDescription('')
    setLocation('')
    setLocationConfirmed(false)
    setContactName('')
    setContactPhone('')
    setMemoryDismissed(false)
    setMemoryIndex(0)
    setShowMemoryPicker(false)
    setAllDay(false)
    setFolderId('')
    setSharedMemberIds([])
    setRecurrenceRule('none')
    setRecurrenceInterval('1')
    setRecurrenceUnit('weekly')
    setRecurrenceWeekdays([])
    setRecurrenceEndType('never')
    setRecurrenceEndDate('')
    setRecurrenceCount('')
    setAlarmEnabled(false)
    const d = date ? new Date(date) : new Date()
    if (d.getHours() === 0 && d.getMinutes() === 0) d.setHours(9, 0, 0, 0)
    const end = new Date(d.getTime() + 3600000)
    setStartAt(toLocalInput(d))
    setEndAt(toLocalInput(end))
    setShowModal(true)
  }

  const routeLocation = useLocation()
  const routeNavigate = useNavigate()

  useEffect(() => {
    const onOpenCreate = () => {
      openQuickCreateForDate(new Date())
    }
    window.addEventListener('hub:open-create', onOpenCreate)
    return () => window.removeEventListener('hub:open-create', onOpenCreate)
  }, [])

  useEffect(() => {
    const state = routeLocation.state as { openCreate?: boolean } | null
    if (state?.openCreate) {
      openQuickCreateForDate(new Date())
      routeNavigate(routeLocation.pathname, { replace: true, state: null })
    }
  }, [routeLocation.state])

  function openEditModal(item: AgendaItem) {
    setConvertingListTaskId(null)
    setModalFormError('')
    setEditingItemId(item.id)
    setEditingSharedFrom(item.shared_from_label || null)
    setTitle(item.title)
    setDescription(item.description || '')
    setLocation(item.location || '')
    setLocationConfirmed(Boolean(item.location?.trim()))
    const withContact = item as AgendaItemWithContact
    setContactName(withContact.contact_name || '')
    setContactPhone(withContact.contact_phone || '')
    setMemoryDismissed(true)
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

  function openConvertListToAgendaModal(item: AgendaItem) {
    setConvertingListTaskId(item.id)
    setEditingItemId(item.id)
    setEditingSharedFrom(null)
    setModalFormError('')
    setQuickAiText('')
    setQuickAiSuccess('')
    setQuickAiError('')
    setTitle(item.title)
    setDescription(item.description || '')
    setLocation(item.location || '')
    setLocationConfirmed(Boolean(item.location?.trim()))
    setStartAt('')
    setEndAt('')
    setAllDay(false)
    setFolderId(item.folder_id || '')
    setRecurrenceRule('none')
    setRecurrenceInterval('1')
    setRecurrenceEndType('never')
    setRecurrenceEndDate('')
    setRecurrenceCount('10')
    setAlarmEnabled(false)
    setShowModal(true)
  }

  function openDuplicateModal(item: AgendaItem) {
    setDuplicateTargetItem(item)
    setDuplicateDateTime(toLocalInput(new Date(item.start_at)))
  }

  function handleAiImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setAiImageWarning('')
    setQuickAiError('')
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = String(reader.result || '')
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl
      setAiImageFile({
        name: file.name,
        dataUrl,
        base64,
        mimeType: file.type || 'image/jpeg',
      })
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  async function handleExtractFromImage() {
    if (!aiImageFile || aiImageLoading) return
    setAiImageLoading(true)
    setQuickAiError('')
    setQuickAiSuccess('')
    setAiImageWarning('')
    try {
      const res = await fetch('/api/extrair-documento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'agenda_imagem',
          imageBase64: aiImageFile.base64,
          mimeType: aiImageFile.mimeType,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.data) {
        throw new Error(json.error || 'Não foi possível interpretar o arquivo.')
      }
      const d = json.data as {
        title?: string
        start_date?: string
        end_date?: string
        start_time?: string
        end_time?: string
        all_day?: boolean
        is_recurring?: boolean
        recurrence_frequency?: string
        recurrence_weekdays?: number[]
        location?: string
        suggested_category?: string
        observations?: string
        uncertain_notes?: string
      }

      if (d.title) setTitle(d.title)
      if (d.location) {
        setLocation(d.location)
        setLocationConfirmed(false)
      }
      if (d.observations) setDescription(d.observations)

      if (d.start_date) {
        const isAllDay = Boolean(d.all_day) || !d.start_time
        setAllDay(isAllDay)
        const sTime = isAllDay ? '09:00' : d.start_time || '09:00'
        setStartAt(`${d.start_date}T${sTime}`)
        if (d.end_time && !isAllDay) {
          setEndAt(`${d.start_date}T${d.end_time}`)
        } else {
          const sDate = new Date(`${d.start_date}T${sTime}`)
          if (!isNaN(sDate.getTime())) {
            setEndAt(toLocalInput(new Date(sDate.getTime() + 3600000)))
          }
        }
      } else {
        // Não inventa data quando ausente na imagem
        setStartAt('')
        setEndAt('')
      }

      if (d.is_recurring && d.recurrence_frequency && d.recurrence_frequency !== 'none') {
        const hasWeekdays = Array.isArray(d.recurrence_weekdays) && d.recurrence_weekdays.length > 0
        if (hasWeekdays && d.recurrence_frequency === 'weekly') {
          setRecurrenceRule('custom')
          setRecurrenceUnit('weekly')
          setRecurrenceInterval('1')
          setRecurrenceWeekdays(d.recurrence_weekdays!)
        } else {
          setRecurrenceRule(d.recurrence_frequency)
        }
        if (d.end_date) {
          setRecurrenceEndType('date')
          setRecurrenceEndDate(d.end_date)
        }
      }

      if (d.suggested_category) {
        const q = d.suggested_category.toLowerCase()
        const matched = folders.find((f) => f.name.toLowerCase().includes(q) || q.includes(f.name.toLowerCase()))
        if (matched) setFolderId(matched.id)
      }

      if (d.uncertain_notes) {
        setAiImageWarning(d.uncertain_notes)
      }
      setQuickAiSuccess('Campos preenchidos pela IA. Revise e clique em SALVAR para confirmar.')
    } catch (err) {
      setQuickAiError(err instanceof Error ? err.message : 'Erro ao processar imagem com IA.')
    } finally {
      setAiImageLoading(false)
    }
  }

  async function handleQuickAiFill(overrideText?: string) {
    const textToParse = (overrideText ?? quickAiText).trim()
    if (!textToParse) return
    setQuickAiLoading(true)
    setQuickAiError('')
    setQuickAiSuccess('')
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
      if (data.location) {
        setLocation(data.location)
        setLocationConfirmed(false)
      }
      setQuickAiSuccess('Campos preenchidos pela IA. Revise antes de salvar.')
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
        const transcript = (event.results?.[0]?.[0]?.transcript || '').trim()
        if (transcript) {
          setQuickAiText((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript))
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

  async function handleDropOnSlot(targetDate: Date, targetHour?: number, explicitItemId?: string) {
    const activeId = explicitItemId || draggedItemId
    setDraggedItemId(null)
    setDragOverDayKey(null)
    if (!activeId || droppingItemRef.current) return
    const item = items.find((i) => i.id === activeId)
    if (!item || item.is_completed) return

    const oldStart = new Date(item.start_at)
    const isSameDay =
      oldStart.getFullYear() === targetDate.getFullYear() &&
      oldStart.getMonth() === targetDate.getMonth() &&
      oldStart.getDate() === targetDate.getDate()
    if (isSameDay && targetHour === undefined) return

    if (item.recurrence_rule && item.recurrence_rule !== 'none') {
      const proceed = window.confirm(
        `"${item.title}" pertence a uma série recorrente. Deseja mover a série para ${targetDate.toLocaleDateString('pt-BR')}?`
      )
      if (!proceed) return
    }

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
      end_at: item.end_at ? newEnd.toISOString() : null,
    }

    const previousSnapshot = items
    droppingItemRef.current = true

    // Atualização otimista imediata
    setItems((prev) => {
      const next = prev
        .map((i) => (i.id === item.id ? { ...i, ...updatedFields } : i))
        .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())
      localStorage.setItem('hub_local_agenda_items', JSON.stringify(next))
      return next
    })

    try {
      if (!item.id.startsWith('local-') && user) {
        const res = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'update_agenda',
            userId: user.id,
            payload: { id: item.id, ...updatedFields },
          }),
        })
        if (!res.ok) throw new Error('Falha ao atualizar data no banco.')
      }
      showToastMessage(
        'ok',
        `Movido para ${newStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}.`
      )
      recordUndoAction({
        type: 'update',
        itemId: item.id,
        previousItem: item,
        label: `Alteração desfeita. Restaurado para ${oldStart.toLocaleDateString('pt-BR')}.`,
        timestamp: Date.now(),
      })
    } catch {
      // Restaura data original em caso de erro
      setItems(previousSnapshot)
      localStorage.setItem('hub_local_agenda_items', JSON.stringify(previousSnapshot))
      showToastMessage('err', 'Não foi possível alterar a data. Posição restaurada.')
    } finally {
      droppingItemRef.current = false
    }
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
    const toggleRes = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_agenda',
        userId: user?.id,
        payload: { id: item.id, is_completed: nextCompleted, completed_at: completedAt },
      }),
    })
    if (toggleRes.ok) {
      recordUndoAction({
        type: 'update',
        itemId: item.id,
        previousItem: item,
        label: `Status restaurado ("${item.title}").`,
        timestamp: Date.now(),
      })
    }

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
    if (!user || !title.trim() || savingItem) return
    setModalFormError('')

    let effectiveStartAt = startAt
    let effectiveAllDay = allDay

    if (convertingListTaskId) {
      const datePart = startAt.startsWith('T') ? '' : startAt.slice(0, 10)
      const timePart = startAt.includes('T') ? startAt.split('T')[1]?.slice(0, 5) || '' : ''
      if (!datePart) {
        setModalFormError(
          timePart
            ? 'Selecione uma data para utilizar este horário.'
            : 'Selecione uma data para colocar na Agenda.'
        )
        return
      }
      effectiveAllDay = allDay || !timePart
      effectiveStartAt = `${datePart}T${effectiveAllDay ? '09:00' : timePart}`
    }

    setSavingItem(true)
    try {

    let computedAlarmMinutes: number | null = null
    if (alarmEnabled && alarmTime) {
      const eventDate = new Date(effectiveStartAt)
      const [hh, mm] = alarmTime.split(':').map(Number)
      const alarmDate = new Date(eventDate)
      alarmDate.setHours(hh || 0, mm || 0, 0, 0)
      computedAlarmMinutes = Math.max(
        0,
        Math.round((eventDate.getTime() - alarmDate.getTime()) / 60000)
      )
    }

      const isCustom = recurrenceRule === 'custom'
      const effectiveRule = isCustom ? recurrenceUnit : recurrenceRule
      const effectiveInterval = isCustom ? Math.max(1, Number(recurrenceInterval) || 1) : 1

      const defaultDotId = folders.find((f) => f.name.trim() === '.')?.id || null
      const payload = {
      user_id: user.id,
      title: title.trim(),
      description: description.trim() || null,
      location: location.trim() || null,
      contact_name: contactName.trim() || null,
      contact_phone: contactPhone.trim() || null,
      start_at: new Date(effectiveStartAt).toISOString(),
      end_at:
        !convertingListTaskId && endAt
          ? new Date(endAt).toISOString()
          : new Date(new Date(effectiveStartAt).getTime() + 3600000).toISOString(),
      all_day: effectiveAllDay,
      folder_id: folderId || defaultDotId,
      family_member_id: selectedMemberId !== 'all' ? selectedMemberId : null,
      recurrence_rule: effectiveRule,
      recurrence_interval: effectiveRule !== 'none' ? effectiveInterval : null,
      recurrence_end_type: effectiveRule !== 'none' ? recurrenceEndType : 'never',
      recurrence_end_date:
        effectiveRule !== 'none' && recurrenceEndType === 'date' && recurrenceEndDate
          ? recurrenceEndDate
          : null,
      recurrence_count:
        effectiveRule !== 'none' && recurrenceEndType === 'count'
          ? Number(recurrenceCount) || 1
          : null,
      alarm_minutes_before: computedAlarmMinutes,
      source_type: 'manual' as const,
    }

    if (editingItemId) {
      const updatedFields = {
        title: payload.title,
        description: payload.description,
        location: payload.location,
        contact_name: payload.contact_name,
        contact_phone: payload.contact_phone,
        start_at: payload.start_at,
        end_at: payload.end_at,
        all_day: payload.all_day,
        folder_id: payload.folder_id,
        recurrence_rule: payload.recurrence_rule,
        recurrence_interval: payload.recurrence_interval,
        recurrence_end_type: payload.recurrence_end_type,
        recurrence_end_date: payload.recurrence_end_date,
        recurrence_count: payload.recurrence_count,
        alarm_minutes_before: payload.alarm_minutes_before,
        ...(convertingListTaskId ? { source_type: 'manual' as const } : {}),
      }

      const baseEditId = editingItemId.includes('__occ_')
        ? editingItemId.split('__occ_')[0]
        : editingItemId
      const masterForEdit = items.find((i) => i.id === baseEditId)
      const clickedOccForEdit = expandedItems.find((i) => i.id === editingItemId) || masterForEdit

      if (
        !convertingListTaskId &&
        masterForEdit &&
        masterForEdit.recurrence_rule &&
        masterForEdit.recurrence_rule !== 'none' &&
        clickedOccForEdit
      ) {
        setRecurringEditPending({
          item: clickedOccForEdit,
          updatedFields,
          payload,
          scope: 'single',
        })
        setSavingItem(false)
        return
      }

      if (!baseEditId.startsWith('local-')) {
        const updateRes = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'update_agenda',
            userId: user.id,
            payload: { id: baseEditId, ...updatedFields },
          }),
        })
        if (!updateRes.ok) {
          setModalFormError('Não foi possível salvar no banco de dados. Tente novamente.')
          return
        }
      }
      if (masterForEdit) {
        recordUndoAction({
          type: 'update',
          itemId: baseEditId,
          previousItem: masterForEdit,
          label: `Alteração desfeita ("${masterForEdit.title}").`,
          timestamp: Date.now(),
        })
      }
      setItems((prev) => {
        const next = prev
          .map((i) => (i.id === baseEditId ? { ...i, ...updatedFields } : i))
          .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())
        localStorage.setItem('hub_local_agenda_items', JSON.stringify(next))
        return next
      })
      setConvertingListTaskId(null)
      setEditingItemId(null)
      setModalFormError('')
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
      recordUndoAction({
        type: 'create',
        createdId: created.id,
        title: created.title,
        timestamp: Date.now(),
      })
      setTitle('')
      setDescription('')
      setSharedMemberIds([])
      setShowModal(false)
    }
    } finally {
      setSavingItem(false)
    }
  }

  async function handleDeleteItem(id: string) {
    const baseId = id.includes('__occ_') ? id.split('__occ_')[0] : id
    const master = items.find((i) => i.id === baseId)
    const clickedOcc = expandedItems.find((i) => i.id === id) || master
    if (master && master.recurrence_rule && master.recurrence_rule !== 'none' && clickedOcc) {
      setRecurringDeleteTarget({ item: clickedOcc, scope: 'single' })
      return
    }

    setItems((prev) => prev.filter((i) => i.id !== baseId))
    const delRes = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_agenda', userId: user?.id, payload: { id: baseId } }),
    })
    if (delRes.ok && master) {
      recordUndoAction({
        type: 'delete',
        deletedItem: master,
        label: `Exclusão desfeita ("${master.title}" restaurado).`,
        timestamp: Date.now(),
      })
    }
  }

  async function handleConfirmRecurringDelete() {
    if (!recurringDeleteTarget || !user || processingRecurrenceAction) return
    const { item, scope } = recurringDeleteTarget
    const baseId = item.id.includes('__occ_') ? item.id.split('__occ_')[0] : item.id
    const master = items.find((i) => i.id === baseId)
    if (!master) {
      setRecurringDeleteTarget(null)
      return
    }

    setProcessingRecurrenceAction(true)
    try {
      const occDateKey = getLocalDateString(new Date(item.start_at))
      const masterDateKey = getLocalDateString(new Date(master.start_at))

      if (scope === 'all' || (scope === 'following' && occDateKey <= masterDateKey)) {
        const res = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'delete_agenda', userId: user.id, payload: { id: baseId } }),
        })
        if (!res.ok) throw new Error('Falha ao excluir série.')
        setItems((prev) => prev.filter((i) => i.id !== baseId))
        showToastMessage('ok', 'Série recorrente excluída.')
      } else if (scope === 'following') {
        const prevDay = new Date(item.start_at)
        prevDay.setDate(prevDay.getDate() - 1)
        const endDateStr = getLocalDateString(prevDay)
        const res = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'update_agenda',
            userId: user.id,
            payload: {
              id: baseId,
              recurrence_end_type: 'date',
              recurrence_end_date: endDateStr,
            },
          }),
        })
        if (!res.ok) throw new Error('Falha ao encerrar série.')
        setItems((prev) =>
          prev.map((i) =>
            i.id === baseId
              ? { ...i, recurrence_end_type: 'date' as const, recurrence_end_date: endDateStr }
              : i
          )
        )
        showToastMessage('ok', 'Esta e as próximas ocorrências foram excluídas.')
      } else {
        const currentExc = ((master as AgendaItem & {
          recurrence_exceptions?: { deleted?: string[]; overrides?: Record<string, Partial<AgendaItem>> } | null
        }).recurrence_exceptions || {}) as {
          deleted?: string[]
          overrides?: Record<string, Partial<AgendaItem>>
        }
        const nextExc = {
          ...currentExc,
          deleted: Array.from(new Set([...(currentExc.deleted || []), occDateKey])),
        }
        const res = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'update_agenda',
            userId: user.id,
            payload: { id: baseId, recurrence_exceptions: nextExc },
          }),
        })
        if (!res.ok) throw new Error('Falha ao excluir ocorrência.')
        setItems((prev) =>
          prev.map((i) => (i.id === baseId ? ({ ...i, recurrence_exceptions: nextExc } as AgendaItem) : i))
        )
        showToastMessage('ok', 'Ocorrência excluída.')
      }
      setRecurringDeleteTarget(null)
    } catch {
      showToastMessage('err', 'Não foi possível excluir no banco. Tente novamente.')
    } finally {
      setProcessingRecurrenceAction(false)
    }
  }

  async function handleConfirmRecurringEdit() {
    if (!recurringEditPending || !user || processingRecurrenceAction) return
    const { item, updatedFields, payload, scope } = recurringEditPending
    const baseId = item.id.includes('__occ_') ? item.id.split('__occ_')[0] : item.id
    const master = items.find((i) => i.id === baseId)
    if (!master) {
      setRecurringEditPending(null)
      return
    }

    setProcessingRecurrenceAction(true)
    try {
      const occDateKey = getLocalDateString(new Date(item.start_at))
      const masterDateKey = getLocalDateString(new Date(master.start_at))

      if (scope === 'all' || (scope === 'following' && occDateKey <= masterDateKey)) {
        const res = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'update_agenda',
            userId: user.id,
            payload: { id: baseId, ...updatedFields },
          }),
        })
        if (!res.ok) throw new Error('Falha ao atualizar série.')
        setItems((prev) => prev.map((i) => (i.id === baseId ? ({ ...i, ...updatedFields } as AgendaItem) : i)))
        showToastMessage('ok', 'Toda a série foi atualizada.')
      } else if (scope === 'following') {
        const prevDay = new Date(item.start_at)
        prevDay.setDate(prevDay.getDate() - 1)
        const endDateStr = getLocalDateString(prevDay)
        const truncRes = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'update_agenda',
            userId: user.id,
            payload: { id: baseId, recurrence_end_type: 'date', recurrence_end_date: endDateStr },
          }),
        })
        if (!truncRes.ok) throw new Error('Falha ao encerrar série anterior.')
        const createRes = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'create_agenda', userId: user.id, payload }),
        })
        const createJson = await createRes.json()
        if (!createRes.ok || !createJson.row) throw new Error('Falha ao criar nova série.')
        setItems((prev) => [
          ...prev.map((i) =>
            i.id === baseId
              ? { ...i, recurrence_end_type: 'date' as const, recurrence_end_date: endDateStr }
              : i
          ),
          createJson.row as AgendaItem,
        ])
        showToastMessage('ok', 'Esta e as próximas ocorrências foram atualizadas.')
      } else {
        const currentExc = ((master as AgendaItem & {
          recurrence_exceptions?: { deleted?: string[]; overrides?: Record<string, Partial<AgendaItem>> } | null
        }).recurrence_exceptions || {}) as {
          deleted?: string[]
          overrides?: Record<string, Partial<AgendaItem>>
        }
        const nextExc = {
          ...currentExc,
          overrides: {
            ...(currentExc.overrides || {}),
            [occDateKey]: {
              title: updatedFields.title as string,
              description: updatedFields.description as string | null,
              location: updatedFields.location as string | null,
              start_at: updatedFields.start_at as string,
              end_at: updatedFields.end_at as string | null,
              all_day: updatedFields.all_day as boolean,
              folder_id: updatedFields.folder_id as string | null,
            },
          },
        }
        const res = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'update_agenda',
            userId: user.id,
            payload: { id: baseId, recurrence_exceptions: nextExc },
          }),
        })
        if (!res.ok) throw new Error('Falha ao atualizar ocorrência.')
        setItems((prev) =>
          prev.map((i) => (i.id === baseId ? ({ ...i, recurrence_exceptions: nextExc } as AgendaItem) : i))
        )
        showToastMessage('ok', 'Ocorrência atualizada.')
      }

      setRecurringEditPending(null)
      setEditingItemId(null)
      setShowModal(false)
    } catch {
      showToastMessage('err', 'Não foi possível salvar no banco. Tente novamente.')
    } finally {
      setProcessingRecurrenceAction(false)
    }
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
      if (false) {
        return false
      }
      const startOfWeek = new Date(ref)
      startOfWeek.setDate(ref.getDate() - ref.getDay())
      const endOfWeek = new Date(startOfWeek)
      endOfWeek.setDate(startOfWeek.getDate() + 7)
      return d >= startOfWeek && d < endOfWeek
    })
  }, [filteredItems, referenceDate, viewMode])

  return (
    <div
      className="overflow-auto touch-pan-x touch-pan-y -mx-2.5 sm:mx-0"
      onTouchStart={(e) => {
        if (window.innerWidth < 768 && e.touches.length === 2) {
          const dx = e.touches[0].clientX - e.touches[1].clientX
          const dy = e.touches[0].clientY - e.touches[1].clientY
          pinchStartDistRef.current = Math.hypot(dx, dy)
          pinchStartZoomRef.current = monthZoom
        }
      }}
      onTouchMove={(e) => {
        if (window.innerWidth < 768 && e.touches.length === 2 && pinchStartDistRef.current) {
          const dx = e.touches[0].clientX - e.touches[1].clientX
          const dy = e.touches[0].clientY - e.touches[1].clientY
          const dist = Math.hypot(dx, dy)
          const nextZoom = Math.min(2.2, Math.max(1, (dist / pinchStartDistRef.current) * pinchStartZoomRef.current))
          setMonthZoom(nextZoom)
        }
      }}
      onTouchEnd={() => {
        pinchStartDistRef.current = null
      }}
    >
      <div
        className="chrome-stage p-1.5 sm:p-4 space-y-2.5 sm:space-y-4 origin-top-left transition-transform duration-75"
        style={
          monthZoom > 1
            ? {
                width: `${Math.round(monthZoom * 100)}%`,
                fontSize: `${Math.round(monthZoom * 100)}%`,
              }
            : undefined
        }
      >
        {monthZoom > 1.05 && (
          <div className="flex items-center justify-between gap-2 px-1 md:hidden">
            <span className="text-[11px] font-semibold text-[#B8BBC1] tabular-nums">
              Zoom da página: {Math.round(monthZoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setMonthZoom(1)}
              className="chrome-btn-secondary rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer"
            >
              Redefinir (100%)
            </button>
          </div>
        )}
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

      {/* Cabeçalho Unificado da Agenda (2 Linhas — Black Glass Chrome + Neon Categories) */}
      {(() => {
        const weekStartHeader = new Date(referenceDate)
        const dowHeader = weekStartHeader.getDay()
        const diffHeader = dowHeader === 0 ? -6 : 1 - dowHeader
        weekStartHeader.setDate(weekStartHeader.getDate() + diffHeader)
        weekStartHeader.setHours(0, 0, 0, 0)
        const weekEndHeader = new Date(weekStartHeader.getTime() + 7 * 86400000 - 1)
        const weekEventCount = filteredItems.filter((it) => {
          const d = new Date(it.start_at)
          return d >= weekStartHeader && d <= weekEndHeader
        }).length
        const monthEventCount = filteredItems.filter((it) => {
          const d = new Date(it.start_at)
          return (
            d.getFullYear() === referenceDate.getFullYear() &&
            d.getMonth() === referenceDate.getMonth()
          )
        }).length
        const googleConnected = Boolean(googleSyncMsg && !googleSyncMsg.toLowerCase().includes('erro'))

        const renderCategoryIcon = (name: string, color: string) => {
          const lower = name.toLowerCase()
          const props = { className: 'h-4 w-4', style: { color }, strokeWidth: 1.9 }
          if (lower.includes('saúd') || lower.includes('saud') || lower.includes('médic') || lower.includes('medic')) {
            return <HeartPulse {...props} />
          }
          if (lower.includes('trabalh') || lower.includes('reuni') || lower.includes('escrit')) {
            return <Briefcase {...props} />
          }
          if (lower.includes('esport') || lower.includes('trein') || lower.includes('acad') || lower.includes('físic')) {
            return <Dumbbell {...props} />
          }
          if (lower.includes('pessoal') || lower.includes('famíl') || lower.includes('famil')) {
            return <User {...props} />
          }
          if (lower.includes('compromiss') || lower.includes('agend')) {
            return <Calendar {...props} />
          }
          return <Tag {...props} />
        }

        return (
          <div
            className="chrome-panel rounded-2xl sm:rounded-3xl px-2.5 py-2 sm:px-5 sm:py-4 text-[#F4F4F4] overflow-hidden"
            style={{
              boxShadow:
                '0 18px 42px -16px rgba(0,0,0,0.96), 0 0 24px -10px rgba(245,246,247,0.22), inset 0 1px 1px rgba(245,246,247,0.4)',
            }}
          >
            {/* ==================== CABEÇALHO MOBILE (MÁXIMO 2 LINHAS) ==================== */}
            <div className="md:hidden space-y-2">
              {/* Linha 1: Ícone + Agenda + Contador discreto | Sync Google + Criar */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E8E8E8]/60 bg-gradient-to-b from-[#24262B] to-[#0D0E11]"
                    style={{ boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.4)' }}
                  >
                    <Calendar className="h-4 w-4 text-[#F5F6F7]" strokeWidth={1.9} />
                  </span>
                  <div className="flex items-baseline gap-2 min-w-0">
                    <div className="flex flex-col">
                      <h2 className="text-base font-extrabold tracking-tight leading-none bg-gradient-to-b from-[#FFFFFF] via-[#E8E8E8] to-[#9EA3AC] bg-clip-text text-transparent">
                        Agenda
                      </h2>
                      <span
                        aria-hidden="true"
                        className="mt-0.5 h-[2px] w-full rounded-full bg-gradient-to-r from-[#FFFFFF] via-[#C0C0C0] to-transparent"
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-[#B8BBC1] tabular-nums whitespace-nowrap">
                      {viewMode === 'week'
                        ? `${weekEventCount} na sem.`
                        : viewMode === 'month'
                        ? `${monthEventCount} no mês`
                        : `${items.filter((i) => i.source_type === 'list' && !i.is_completed).length} pend.`}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setGoogleSyncMsg('')
                      setShowGoogleModal(true)
                    }}
                    title="Sincronizar Google Agenda"
                    aria-label="Sincronizar Google Agenda"
                    className="chrome-btn-secondary relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
                    <span
                      aria-hidden="true"
                      className={`absolute top-0 right-0 h-2 w-2 rounded-full border border-[#08090B] ${
                        googleConnected
                          ? 'bg-[#00FF88] shadow-[0_0_6px_#00FF88]'
                          : 'bg-[#E8E8E8]'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => openQuickCreateForDate(new Date())}
                    aria-label="Criar compromisso ou tarefa"
                    className="chrome-pill-active inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-extrabold text-[#08090B] cursor-pointer"
                  >
                    <span className="text-sm leading-none">+</span>
                    <span>Criar</span>
                  </button>
                </div>
              </div>

              {/* Linha 2: < Mês/Ano > | Semana/Mês | Ícone Categorias e Listas */}
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => navigatePeriod(-1)}
                    className="chrome-btn-secondary flex h-8 w-7 shrink-0 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
                    aria-label="Período anterior"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const today = new Date()
                      setReferenceDate(today)
                      setSelectedMobileDay(today)
                    }}
                    className="chrome-capsule h-8 rounded-full px-2.5 text-xs font-bold text-[#F4F4F4] capitalize truncate cursor-pointer"
                  >
                    {referenceDate
                      .toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' })
                      .replace('.', '')}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigatePeriod(1)}
                    className="chrome-btn-secondary flex h-8 w-7 shrink-0 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
                    aria-label="Próximo período"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  {(viewMode === 'month' || viewMode === 'week') && (
                    <button
                      type="button"
                      onClick={() => {
                        const today = new Date()
                        setReferenceDate(today)
                        setSelectedMobileDay(today)
                      }}
                      className="chrome-btn-secondary h-8 shrink-0 rounded-full px-2 text-[10px] font-bold uppercase tracking-wide text-[#F4F4F4] cursor-pointer"
                    >
                      Hoje
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="chrome-capsule inline-flex h-8 items-center rounded-full p-0.5">
                    {(['week', 'month', 'lists'] as ViewMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setViewMode(mode)}
                        className={`h-7 rounded-full px-2 text-[11px] font-semibold transition-all cursor-pointer ${
                          viewMode === mode
                            ? 'chrome-pill-active'
                            : 'text-[#C0C0C0] hover:text-[#F4F4F4]'
                        }`}
                      >
                        {mode === 'month' ? 'Mês' : mode === 'lists' ? 'Listas' : 'Sem.'}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setDraftCategoryIds(selectedCategoryIds)
                      setShowMobileCategoriesModal(true)
                    }}
                    title="Categorias e Listas"
                    aria-label="Categorias e Listas"
                    className="chrome-btn-secondary relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#F4F4F4] cursor-pointer"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[#E8E8E8]" strokeWidth={2} />
                    {selectedCategoryIds.length > 0 && (
                      <span className="chrome-pill-active absolute -top-1 -right-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold">
                        {selectedCategoryIds.length}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* ==================== CABEÇALHO DESKTOP (>= md — PRESERVADO) ==================== */}
            <div className="hidden md:block">
            {/* PRIMEIRA LINHA: Identificação | Navegação Mês/Ano | Semana/Mês | Sync Google | Imagem IA | Desfazer | + Criar (SEMPRE EM LINHA ÚNICA) */}
            <div className="flex flex-nowrap items-center justify-between gap-2 min-w-0">
              {/* A + B. AGENDA + Mês/Ano lado a lado na mesma linha */}
              <div className="flex items-center gap-3 shrink-0">
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-xl border-[1.5px] border-[#E8E8E8]/65 bg-gradient-to-b from-[#24262B] to-[#0D0E11]"
                  style={{
                    boxShadow:
                      '0 0 14px rgba(245,246,247,0.26), inset 0 1px 1px rgba(255,255,255,0.45)',
                  }}
                >
                  <Calendar className="h-4 w-4 text-[#F5F6F7]" strokeWidth={1.9} />
                </span>
                <div className="flex flex-col">
                  <h2 className="text-lg lg:text-xl font-extrabold tracking-tight leading-none bg-gradient-to-b from-[#FFFFFF] via-[#E8E8E8] to-[#9EA3AC] bg-clip-text text-transparent">
                    Agenda
                  </h2>
                  <span
                    aria-hidden="true"
                    className="mt-1 h-[2px] w-full rounded-full bg-gradient-to-r from-[#FFFFFF] via-[#C0C0C0] to-transparent shadow-[0_0_10px_rgba(245,246,247,0.7)]"
                  />
                </div>
              </div>

              {/* B. Navegação de período com Mês e Ano em destaque */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => navigatePeriod(-1)}
                  className="chrome-btn-secondary flex h-8 w-8 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
                  aria-label="Período anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const today = new Date()
                    setReferenceDate(today)
                    setSelectedMobileDay(today)
                  }}
                  title="Ir para hoje"
                  className="chrome-capsule h-8 lg:h-9 rounded-full px-3 lg:px-4 text-xs lg:text-sm font-bold tracking-tight text-[#F4F4F4] capitalize whitespace-nowrap hover:brightness-110 transition-all cursor-pointer"
                >
                  {monthLabel}
                </button>
                <button
                  type="button"
                  onClick={() => navigatePeriod(1)}
                  className="chrome-btn-secondary flex h-8 w-8 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
                  aria-label="Próximo período"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                {(viewMode === 'month' || viewMode === 'week') && (
                  <button
                    type="button"
                    onClick={() => {
                      const today = new Date()
                      setReferenceDate(today)
                      setSelectedMobileDay(today)
                    }}
                    className="chrome-btn-secondary h-8 lg:h-9 rounded-full px-2.5 text-[11px] font-bold uppercase tracking-wide text-[#F4F4F4] hover:brightness-110 transition-all cursor-pointer"
                  >
                    Hoje
                  </button>
                )}
              </div>
              </div>

              {/* C. Seletor Semana | Mês + D. Sync Google (ícone) + E. + Criar (Prata Cromada Intensa) */}
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 ml-auto sm:ml-0">
                <div className="chrome-capsule inline-flex h-9 sm:h-10 items-center rounded-full p-1">
                  {(['week', 'month', 'lists'] as ViewMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setViewMode(mode)}
                      className={`inline-flex items-center gap-1.5 h-7 sm:h-8 rounded-full px-2.5 sm:px-3.5 text-xs font-semibold transition-all duration-150 cursor-pointer ${
                        viewMode === mode
                          ? 'chrome-pill-active'
                          : 'text-[#C0C0C0] hover:text-[#F4F4F4]'
                      }`}
                    >
                      <span>{mode === 'month' ? 'Mês' : mode === 'lists' ? 'Listas' : 'Semanal'}</span>
                    </button>
                  ))}
                </div>

                {/* D. Botão circular compacto de Sincronização Google Agenda (somente ícone) */}
                <button
                  type="button"
                  onClick={() => {
                    setGoogleSyncMsg('')
                    setShowGoogleModal(true)
                  }}
                  title="Sincronizar Google Agenda"
                  aria-label="Sincronizar Google Agenda"
                  className="chrome-btn-secondary relative flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" strokeWidth={2} />
                  <span
                    aria-hidden="true"
                    className={`absolute top-0.5 right-0.5 h-2.5 w-2.5 rounded-full border border-[#08090B] ${
                      googleConnected
                        ? 'bg-[#00FF88] shadow-[0_0_8px_#00FF88]'
                        : 'bg-[#E8E8E8]'
                    }`}
                  />
                </button>

                {/* Botão Global DESFAZER última ação (Black Glass Chrome) */}
                <button
                  type="button"
                  disabled={!lastUndoAction || undoingGlobal}
                  onClick={handleGlobalUndo}
                  title={lastUndoAction ? 'Desfazer última ação' : 'Nenhuma ação para desfazer'}
                  aria-label="Desfazer última ação"
                  className="chrome-btn-secondary inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-full px-3 text-xs font-bold tracking-wide text-[#E8E8E8] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-all"
                >
                  <Undo2 className="h-3.5 w-3.5" strokeWidth={2.2} />
                  <span>{undoingGlobal ? 'Desfazendo...' : 'Desfazer'}</span>
                </button>

                {/* Botão Criar a partir de Imagem (Prata Cromada) */}
                <button
                  type="button"
                  onClick={() => {
                    openQuickCreateForDate(new Date())
                    setTimeout(() => aiImageInputRef.current?.click(), 80)
                  }}
                  title="Criar compromisso a partir de imagem ou PDF com IA"
                  aria-label="Criar a partir de imagem"
                  className="chrome-btn-secondary inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-full px-3 text-xs font-bold tracking-wide text-[#E8E8E8] cursor-pointer transition-all"
                >
                  <ImagePlus className="h-3.5 w-3.5" strokeWidth={2.1} />
                  <span className="hidden xl:inline">Imagem IA</span>
                </button>

                {/* E. Botão Criar (Prata Cromada Espelhada com texto escuro) */}
                <button
                  type="button"
                  onClick={() => openQuickCreateForDate(new Date())}
                  className="chrome-pill-active inline-flex h-9 sm:h-10 items-center gap-1 rounded-full px-3.5 sm:px-5 text-xs sm:text-sm font-bold transition-all duration-150 hover:brightness-105 active:scale-95 cursor-pointer"
                >
                  <span className="text-base leading-none">+</span>
                  <span>Criar</span>
                </button>
              </div>
            </div>

            {/* SEGUNDA LINHA: Desktop (Todas + Categorias + Gerenciar com flex-wrap) | Mobile ("Categorias e Listas") | Contador */}
            <div className="mt-3 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
              {/* Mobile (< md): Botão único "Categorias e Listas" */}
              <div className="flex md:hidden items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setDraftCategoryIds(selectedCategoryIds)
                    setShowMobileCategoriesModal(true)
                  }}
                  className="chrome-btn-secondary inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-xs font-semibold text-[#F4F4F4] cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#E8E8E8]" strokeWidth={2} />
                  <span>Categorias e Listas</span>
                  {selectedCategoryIds.length > 0 && (
                    <span className="chrome-pill-active inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold">
                      {selectedCategoryIds.length}
                    </span>
                  )}
                </button>
              </div>

              {/* Desktop (>= md): Todas + Categorias compactas + Engrenagem (linha única) */}
              <div className="hidden md:flex flex-nowrap items-center gap-1.5 py-0.5 min-w-0 flex-1 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId('all')
                    setSelectedCategoryIds([])
                  }}
                  className={`shrink-0 inline-flex items-center gap-1.5 h-8 rounded-full px-2.5 text-[11px] font-semibold transition-all cursor-pointer ${
                    selectedCategoryId === 'all' && selectedCategoryIds.length === 0
                      ? 'chrome-pill-active'
                      : 'chrome-btn-secondary text-[#E8E8E8]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Todas</span>
                </button>

                {folders.map((folder) => {
                  const active =
                    selectedCategoryIds.length > 0
                      ? selectedCategoryIds.includes(folder.id)
                      : selectedCategoryId === folder.id
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategoryIds([])
                        setSelectedCategoryId(folder.id)
                      }}
                      className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold transition-all cursor-pointer border-l border-white/10 first:border-l-0 ${
                        active
                          ? 'bg-white/[0.1] text-[#F4F4F4]'
                          : 'text-[#B8BBC1] hover:text-[#F4F4F4]'
                      }`}
                    >
                      <span
                        className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0D0E11] transition-all"
                        style={{
                          border: `1.5px solid ${folder.color}`,
                          boxShadow: active
                            ? `0 0 12px ${folder.color}85, inset 0 0 6px ${folder.color}35`
                            : `0 0 6px ${folder.color}40`,
                        }}
                      >
                        {renderCategoryIcon(folder.name, folder.color)}
                      </span>
                      <span className="whitespace-nowrap">{folder.name}</span>
                    </button>
                  )
                })}

                <button
                  type="button"
                  onClick={() => {
                    setCategoryError('')
                    setConfirmDeleteFolderId(null)
                    setEditingFolderId(null)
                    setNewGroupName('')
                    setShowNewGroup(true)
                  }}
                  title="Gerenciar Categorias"
                  aria-label="Gerenciar Categorias"
                  className="chrome-btn-secondary shrink-0 inline-flex h-8 w-8 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer ml-0.5"
                >
                  <Settings className="h-3.5 w-3.5 text-[#E8E8E8]" strokeWidth={1.9} />
                </button>
              </div>

              {/* Contador dinâmico de eventos */}
              <span className="shrink-0 text-[11px] font-semibold text-[#C0C0C0] tabular-nums whitespace-nowrap">
                {viewMode === 'week'
                  ? `Eventos da semana: ${weekEventCount}`
                  : viewMode === 'month'
                  ? `Eventos do mês: ${monthEventCount}`
                  : `Tarefas pendentes: ${items.filter((i) => i.source_type === 'list' && !i.is_completed).length}`}
              </span>
            </div>
            </div>
          </div>
        )
      })()}

      {/* Modal Centralizado Gerenciar Categorias (Black Glass Chrome) */}
      {showNewGroup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => {
            setShowNewGroup(false)
            setEditingFolderId(null)
            setConfirmDeleteFolderId(null)
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="chrome-panel w-full max-w-md rounded-2xl p-5 text-[#F4F4F4] max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-base font-bold tracking-tight text-[#F4F4F4]">
                Gerenciar Categorias
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowNewGroup(false)
                  setEditingFolderId(null)
                  setConfirmDeleteFolderId(null)
                }}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#B8BBC1] hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {categoryError && (
              <p className="mb-3 rounded-lg border border-[#FF334F]/50 bg-[#FF334F]/15 px-3 py-2 text-xs text-[#F4F4F4]">
                {categoryError}
              </p>
            )}

            {/* Formulário Criar / Editar Categoria */}
            <div className="chrome-card rounded-xl p-3.5 space-y-3 mb-4">
              <p className="text-xs font-semibold text-[#B8BBC1]">
                {editingFolderId ? 'Editar categoria' : 'Nova categoria'}
              </p>
              <input
                type="text"
                placeholder="Nome da categoria (ex: Saúde, Trabalho, Esporte)"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                className="chrome-input w-full rounded-lg px-3 py-2 text-xs placeholder:text-[#858991]"
              />
              <div className="flex flex-wrap items-center gap-2">
                {FIXED_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewGroupColor(c)}
                    className={`h-6 w-6 rounded-full border-2 cursor-pointer transition-transform ${
                      newGroupColor === c ? 'border-white scale-115' : 'border-transparent'
                    }`}
                    style={{
                      backgroundColor: c,
                      boxShadow: `0 0 8px ${c}80`,
                    }}
                    aria-label={`Cor ${c}`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (!newGroupName.trim()) return
                    setCategoryError('')
                    try {
                      if (editingFolderId) {
                        await updateFolder(editingFolderId, newGroupName.trim(), newGroupColor)
                        setEditingFolderId(null)
                      } else {
                        await addFolder(newGroupName.trim(), newGroupColor)
                      }
                      setNewGroupName('')
                    } catch (err) {
                      setCategoryError(err instanceof Error ? err.message : 'Erro ao salvar categoria.')
                    }
                  }}
                  className="chrome-pill-active flex-1 rounded-full py-2 text-xs font-bold cursor-pointer"
                >
                  {editingFolderId ? 'Salvar Alterações' : 'Criar Categoria'}
                </button>
                {editingFolderId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFolderId(null)
                      setNewGroupName('')
                    }}
                    className="chrome-btn-secondary rounded-full px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </div>

            {/* Lista de Categorias Existentes (Editar / Excluir com confirmação) */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#858991]">
                Categorias cadastradas ({folders.length})
              </p>
              {folders.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#858991]">
                  Nenhuma categoria cadastrada ainda.
                </p>
              ) : (
                folders.map((folder) => (
                  <div
                    key={folder.id}
                    className="chrome-card flex items-center justify-between gap-2 rounded-xl px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{
                          backgroundColor: folder.color,
                          boxShadow: `0 0 8px ${folder.color}`,
                        }}
                      />
                      <span className="text-xs font-semibold text-[#F4F4F4] truncate">
                        {folder.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {confirmDeleteFolderId === folder.id ? (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              setCategoryError('')
                              try {
                                await deleteFolder(folder.id)
                                if (selectedCategoryId === folder.id) setSelectedCategoryId('all')
                                setConfirmDeleteFolderId(null)
                              } catch (err) {
                                setCategoryError(
                                  err instanceof Error ? err.message : 'Erro ao excluir categoria.'
                                )
                              }
                            }}
                            className="rounded-full bg-[#FF334F] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFolderId(null)}
                            className="chrome-btn-secondary rounded-full px-2 py-1 text-[11px] font-semibold cursor-pointer"
                          >
                            Não
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFolderId(folder.id)
                              setNewGroupName(folder.name)
                              setNewGroupColor(folder.color)
                              setConfirmDeleteFolderId(null)
                            }}
                            className="chrome-btn-secondary rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFolderId(folder.id)}
                            className="rounded-full border border-[#FF334F]/50 bg-[#FF334F]/15 px-2.5 py-1 text-[11px] font-semibold text-[#FF334F] hover:bg-[#FF334F]/25 cursor-pointer"
                          >
                            Excluir
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <div className="space-y-3">
        <div>
          {loading ? (
        <div className="chrome-card rounded-2xl p-6 text-center text-sm text-[#B8BBC1]">
          Carregando agenda...
        </div>
      ) : viewMode === 'month' ? (
        /* GRADE MENSAL DESKTOP & MOBILE (LARGURA TOTAL + ALTA LEGIBILIDADE) */
        <div className="chrome-panel rounded-2xl p-1 sm:p-4">
          <div className="space-y-1 sm:space-y-2">
            <div className="grid grid-cols-7 gap-0.5 sm:gap-2 text-center text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#B8BBC1] pb-1 border-b border-white/10">
              {['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            {monthWeeks.map((week, wi) => (
              <div key={wi} className="grid grid-cols-7 gap-0.5 sm:gap-2">
                {week.map((day) => {
                  const key = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`
                  const isCurrentMonth = day.getMonth() === referenceDate.getMonth()

                  if (!isCurrentMonth) {
                    return (
                      <div
                        key={key}
                        className="min-h-[78px] sm:min-h-[98px] rounded-lg sm:rounded-xl bg-[#08090B]/60 border border-white/[0.04]"
                        aria-hidden="true"
                      />
                    )
                  }

                  const isToday = key === todayKey
                  const isSelectedDay =
                    selectedDayForModal &&
                    selectedDayForModal.getFullYear() === day.getFullYear() &&
                    selectedDayForModal.getMonth() === day.getMonth() &&
                    selectedDayForModal.getDate() === day.getDate()
                  const isPastDay = day < startOfToday
                  const dayItems = filteredItems
                    .filter((item) => {
                      if (item.is_completed) return false
                      const d = new Date(item.start_at)
                      return (
                        d.getFullYear() === day.getFullYear() &&
                        d.getMonth() === day.getMonth() &&
                        d.getDate() === day.getDate()
                      )
                    })
                    .sort((a, b) => {
                      if (a.all_day && !b.all_day) return -1
                      if (!a.all_day && b.all_day) return 1
                      return new Date(a.start_at).getTime() - new Date(b.start_at).getTime()
                    })

                  const handleSelectMonthDay = () => {
                    setMonthZoom(1)
                    setSelectedMobileDay(day)
                    if (window.innerWidth < 768) {
                      window.scrollTo({ top: 0, behavior: 'smooth' })
                    }
                    setSelectedDayForModal(day)
                  }

                  return (
                    <div
                      key={key}
                      data-month-day-key={key}
                      onClick={handleSelectMonthDay}
                      onDragOver={(e) => {
                        e.preventDefault()
                        if (dragOverDayKey !== key) setDragOverDayKey(key)
                      }}
                      onDragLeave={() => {
                        if (dragOverDayKey === key) setDragOverDayKey(null)
                      }}
                      onDrop={(e) => {
                        e.preventDefault()
                        handleDropOnSlot(day)
                      }}
                      className={`h-full min-h-[68px] sm:min-h-[82px] rounded-lg sm:rounded-xl p-1 sm:p-2 cursor-pointer transition-all duration-150 ${
                        dragOverDayKey === key
                          ? 'ring-2 ring-[#00E5FF] bg-[#00E5FF]/15 shadow-[0_0_18px_rgba(0,229,255,0.45)] scale-[1.01]'
                          : isToday
                          ? 'chrome-today-tile'
                          : isSelectedDay
                          ? 'chrome-selected-tile'
                          : isPastDay
                          ? 'chrome-card opacity-75 hover:opacity-100'
                          : 'chrome-card'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1 sm:mb-1.5">
                        <span
                          className={`text-xs sm:text-sm font-black tabular-nums leading-none ${
                            isToday
                              ? 'inline-flex h-6 min-w-[24px] items-center justify-center rounded-md bg-gradient-to-b from-[#FFFFFF] via-[#DCE0E6] to-[#9FA5AE] px-1.5 text-[#08090B] shadow-[0_1px_4px_rgba(0,0,0,0.65)] ring-1 ring-black/30'
                              : 'text-[#F4F4F4]'
                          }`}
                        >
                          {day.getDate()}
                        </span>
                        {isToday && (
                          <span className="hidden sm:inline-block rounded-full bg-gradient-to-b from-[#FFFFFF] to-[#BFC4CC] px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-[#08090B] shadow-sm">
                            Hoje
                          </span>
                        )}
                      </div>

                      <div className="space-y-0.5 sm:space-y-1">
                        {dayItems.map((item) => {
                          const folder = folders.find((f) => f.id === item.folder_id)
                          const color = folder?.color || '#00E5FF'
                          const isOverdue = !item.is_completed && new Date(item.start_at) < now
                          const timeStr = !item.all_day
                            ? new Date(item.start_at).toLocaleTimeString('pt-BR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : null

                          return (
                            <div
                              key={item.id}
                              draggable={!item.is_completed}
                              onDragStart={(e) => {
                                e.stopPropagation()
                                setDraggedItemId(item.id)
                                e.dataTransfer.effectAllowed = 'move'
                                e.dataTransfer.setData('text/plain', item.id)
                              }}
                              onDragEnd={() => {
                                setDraggedItemId(null)
                                setDragOverDayKey(null)
                              }}
                              onTouchStart={(e) => {
                                if (item.is_completed || e.touches.length !== 1) return
                                const touch = e.touches[0]
                                touchStartPosRef.current = { x: touch.clientX, y: touch.clientY }
                                touchLongPressRef.current = window.setTimeout(() => {
                                  setDraggedItemId(item.id)
                                  setTouchDragGhost({
                                    item,
                                    x: touch.clientX,
                                    y: touch.clientY,
                                    color,
                                  })
                                }, 320)
                              }}
                              onTouchMove={(e) => {
                                const touch = e.touches[0]
                                if (!touch) return
                                if (!touchDragGhost && touchStartPosRef.current) {
                                  const dx = Math.abs(touch.clientX - touchStartPosRef.current.x)
                                  const dy = Math.abs(touch.clientY - touchStartPosRef.current.y)
                                  if (dx > 8 || dy > 8) {
                                    if (touchLongPressRef.current) {
                                      clearTimeout(touchLongPressRef.current)
                                      touchLongPressRef.current = null
                                    }
                                  }
                                  return
                                }
                                if (touchDragGhost) {
                                  e.preventDefault()
                                  setTouchDragGhost((prev) =>
                                    prev ? { ...prev, x: touch.clientX, y: touch.clientY } : null
                                  )
                                  const el = document.elementFromPoint(touch.clientX, touch.clientY)
                                  const dayCell = el?.closest('[data-month-day-key]') as HTMLElement | null
                                  setDragOverDayKey(dayCell?.dataset.monthDayKey || null)
                                }
                              }}
                              onTouchEnd={() => {
                                if (touchLongPressRef.current) {
                                  clearTimeout(touchLongPressRef.current)
                                  touchLongPressRef.current = null
                                }
                                touchStartPosRef.current = null
                                if (touchDragGhost) {
                                  const targetKey = dragOverDayKey
                                  const movingId = touchDragGhost.item.id
                                  setTouchDragGhost(null)
                                  setDragOverDayKey(null)
                                  if (targetKey) {
                                    const [yy, mm, dd] = targetKey.split('-').map(Number)
                                    handleDropOnSlot(new Date(yy, (mm || 1) - 1, dd || 1), undefined, movingId)
                                  } else {
                                    setDraggedItemId(null)
                                  }
                                }
                              }}
                              onClick={(e) => {
                                e.stopPropagation()
                                handleSelectMonthDay()
                              }}
                              className={`flex items-center gap-1 min-w-0 rounded-md sm:rounded-full px-1 sm:px-2 py-0.5 text-[10px] leading-tight font-semibold transition-all select-none ${
                                draggedItemId === item.id
                                  ? 'opacity-40 scale-95 cursor-grabbing'
                                  : isOverdue
                                  ? 'opacity-65 cursor-grab'
                                  : 'cursor-grab'
                              }`}
                              style={{
                                background: `linear-gradient(90deg, ${color}52 0%, ${color}24 55%, #0A0B0F 100%)`,
                                border: `2px solid ${color}`,
                                color: '#FFFFFF',
                                boxShadow: `0 0 12px ${color}7A, inset 3px 0 10px ${color}55`,
                                textShadow: '0 1px 2px rgba(0,0,0,0.85)',
                              }}
                              title={timeStr ? `${timeStr} ${item.title}` : item.title}
                            >
                              {timeStr && (
                                <span className="shrink-0 font-extrabold tabular-nums text-[#F5F6F7]">
                                  {timeStr}
                                </span>
                              )}
                              <span className="truncate flex-1 min-w-0">
                                {item.title}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      ) : viewMode === 'week' ? (
        /* VISÃO SEMANAL LAYOUT C — BLACK GLASS CHROME + NEON CATEGORIES */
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

          const selectedWeekday = selectedMobileDay.toLocaleDateString('pt-BR', { weekday: 'long' })
          const selectedDayMonth = selectedMobileDay.toLocaleDateString('pt-BR', {
            day: 'numeric',
            month: 'long',
          })

          const dayTasks = filteredItems.filter((item) => {
            const d = new Date(item.start_at)
            const itemDay = new Date(d.getFullYear(), d.getMonth(), d.getDate())
            const targetDay = new Date(
              selectedMobileDay.getFullYear(),
              selectedMobileDay.getMonth(),
              selectedMobileDay.getDate()
            )
            return itemDay.getTime() === targetDay.getTime()
          })

          const allDayTasks = dayTasks.filter((t) => t.all_day)
          const timedTasks = dayTasks
            .filter((t) => !t.all_day)
            .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())

          return (
            <div className="space-y-4">
              {/* Faixa horizontal fixa no topo com os sete dias (SEG | TER | QUA | QUI | SEX | SÁB | DOM) */}
              <div className="sticky top-0 lg:top-16 z-20 bg-[#08090B]/95 backdrop-blur-xl py-1.5 -mx-1 px-1 overflow-x-auto no-scrollbar">
                <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5 min-w-[330px]">
                  {weekDays.map((day) => {
                    const key = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`
                    const isToday = key === todayKey
                    const isSelected =
                      day.getFullYear() === selectedMobileDay.getFullYear() &&
                      day.getMonth() === selectedMobileDay.getMonth() &&
                      day.getDate() === selectedMobileDay.getDate()
                    const dayEvents = filteredItems.filter((item) => {
                      const d = new Date(item.start_at)
                      return (
                        d.getFullYear() === day.getFullYear() &&
                        d.getMonth() === day.getMonth() &&
                        d.getDate() === day.getDate()
                      )
                    })

                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedMobileDay(day)}
                        className={`relative flex flex-col items-center justify-center rounded-2xl py-2.5 sm:py-3 px-1 transition-all duration-150 cursor-pointer ${
                          isSelected
                            ? 'chrome-selected-tile text-white'
                            : isToday
                            ? 'chrome-today-tile'
                            : 'chrome-card text-[#B8BBC1]'
                        }`}
                      >
                        <span
                          className={`text-[10px] font-bold uppercase tracking-widest ${
                            isSelected
                              ? 'text-[#F5F6F7]'
                              : isToday
                              ? 'text-[#08090B]/80'
                              : 'text-[#858991]'
                          }`}
                        >
                          {day.toLocaleDateString('pt-BR', { weekday: 'short' }).slice(0, 3)}
                        </span>
                        <span
                          className={`mt-0.5 text-base sm:text-lg font-extrabold tabular-nums ${
                            isSelected ? 'text-white' : isToday ? 'text-[#08090B]' : 'text-[#F4F4F4]'
                          }`}
                        >
                          {day.getDate()}
                        </span>
                        <div className="mt-1 flex items-center justify-center gap-1 min-h-[6px]">
                          {dayEvents.slice(0, 4).map((ev) => {
                            const f = folders.find((fl) => fl.id === ev.folder_id)
                            const dotColor = f?.color || '#00E5FF'
                            return (
                              <span
                                key={ev.id}
                                className="h-1.5 w-1.5 rounded-full"
                                style={{
                                  backgroundColor: dotColor,
                                  boxShadow: `0 0 6px ${dotColor}`,
                                }}
                              />
                            )
                          })}
                          {dayEvents.length > 4 && (
                            <span className="text-[9px] font-bold leading-none text-[#E8E8E8]">+</span>
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Lista Completa Cronológica do Dia Selecionado até Domingo (Desktop e Mobile) */}
              {(() => {
                const selectedIdx = weekDays.findIndex(
                  (d) =>
                    d.getFullYear() === selectedMobileDay.getFullYear() &&
                    d.getMonth() === selectedMobileDay.getMonth() &&
                    d.getDate() === selectedMobileDay.getDate()
                )
                const remainingDays = selectedIdx >= 0 ? weekDays.slice(selectedIdx) : weekDays

                return (
                  <div className="space-y-5">
                    {remainingDays.map((day, idx) => {
                      const dayKey = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`
                      const isDayToday = dayKey === todayKey
                      const weekdayName = day.toLocaleDateString('pt-BR', { weekday: 'long' })
                      const fullDateStr = day.toLocaleDateString('pt-BR', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })

                      const itemsForDay = filteredItems.filter((item) => {
                        const d = new Date(item.start_at)
                        return (
                          d.getFullYear() === day.getFullYear() &&
                          d.getMonth() === day.getMonth() &&
                          d.getDate() === day.getDate()
                        )
                      })
                      const dayPendingAllDay = itemsForDay.filter((t) => !t.is_completed && t.all_day)
                      const dayPendingTimed = itemsForDay
                        .filter((t) => !t.is_completed && !t.all_day)
                        .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())
                      const dayCompleted = itemsForDay
                        .filter((t) => t.is_completed)
                        .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())
                      const orderedDayItems = [...dayPendingAllDay, ...dayPendingTimed, ...dayCompleted]

                      return (
                        <section
                          key={dayKey}
                          className={`space-y-2.5 ${idx > 0 ? 'pt-3 border-t border-white/10' : ''}`}
                        >
                          {/* Cabeçalho do dia */}
                          <div className="flex items-center justify-between gap-2 px-0.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <h3 className="text-sm sm:text-base font-bold tracking-tight text-[#F4F4F4] capitalize truncate">
                                {weekdayName}, {fullDateStr}
                              </h3>
                              {isDayToday && (
                                <span className="chrome-pill-active shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
                                  Hoje
                                </span>
                              )}
                            </div>
                            <div className="hidden sm:block flex-1 h-px bg-gradient-to-r from-[#C0C0C0]/30 via-[#777B82]/15 to-transparent" />
                            <button
                              type="button"
                              onClick={() => openQuickCreateForDate(day)}
                              className="chrome-btn-secondary shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer"
                            >
                              + Adicionar
                            </button>
                          </div>

                          {/* Compromissos do dia ou indicação discreta */}
                          {orderedDayItems.length === 0 ? (
                            <div className="chrome-card rounded-xl px-4 py-2.5 text-xs text-[#858991]">
                              Nenhum compromisso
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {orderedDayItems.map((item) => {
                                const folder = folders.find((f) => f.id === item.folder_id)
                                const accent = folder?.color || '#00E5FF'
                                const isOverdue = !item.all_day && !item.is_completed && new Date(item.start_at) < now
                                const startD = new Date(item.start_at)
                                const endD = item.end_at
                                  ? new Date(item.end_at)
                                  : new Date(startD.getTime() + 3600000)
                                const hasRecurrence = item.recurrence_rule && item.recurrence_rule !== 'none'
                                const hasAlarm = item.alarm_minutes_before !== null

                                return (
                                  <div
                                    key={item.id}
                                    onClick={() => openEditModal(item)}
                                    className={`chrome-card relative flex items-center justify-between gap-3 rounded-2xl pl-4 pr-3.5 py-3 cursor-pointer overflow-hidden ${
                                      item.is_completed || isOverdue ? 'opacity-55' : ''
                                    }`}
                                    style={{
                                      background: `linear-gradient(90deg, ${accent}38 0%, ${accent}18 42%, rgba(10,11,15,0.95) 100%)`,
                                      border: `2px solid ${accent}`,
                                      boxShadow: `inset 12px 0 32px -12px ${accent}, 0 0 20px -4px ${accent}75, 0 10px 24px -14px rgba(0,0,0,0.92)`,
                                    }}
                                  >
                                    <span
                                      aria-hidden="true"
                                      className="absolute left-0 top-1 bottom-1 w-2.5 rounded-r-full"
                                      style={{
                                        backgroundColor: accent,
                                        boxShadow: `0 0 18px ${accent}`,
                                      }}
                                    />
                                    <div className="flex items-start justify-between gap-2.5 min-w-0 flex-1">
                                      <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          {item.all_day ? (
                                            <span className="rounded-full border border-[#C0C0C0]/40 bg-[#191B20] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#E8E8E8]">
                                              Dia inteiro
                                            </span>
                                          ) : (
                                            <span className="text-xs font-bold tabular-nums text-[#E8E8E8]">
                                              {startD.toLocaleTimeString('pt-BR', {
                                                hour: '2-digit',
                                                minute: '2-digit',
                                              })}{' '}
                                              –{' '}
                                              {endD.toLocaleTimeString('pt-BR', {
                                                hour: '2-digit',
                                                minute: '2-digit',
                                              })}
                                            </span>
                                          )}
                                          {folder && (
                                            <span
                                              className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                                              style={{
                                                backgroundColor: '#0D0E11',
                                                color: '#F4F4F4',
                                                border: `1px solid ${accent}`,
                                                boxShadow: `0 0 8px ${accent}40`,
                                              }}
                                            >
                                              {folder.name}
                                            </span>
                                          )}
                                          {hasRecurrence && (
                                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#B8BBC1]">
                                              <Repeat className="h-3 w-3" /> Recorrente
                                            </span>
                                          )}
                                          {hasAlarm && (
                                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#B8BBC1]">
                                              <Bell className="h-3 w-3" /> Lembrete
                                            </span>
                                          )}
                                          {item.shared_from_label && (
                                            <span className="rounded-full border border-[#C0C0C0]/40 bg-[#24262B] px-2 py-0.5 text-[10px] font-semibold text-[#E8E8E8]">
                                              De: {item.shared_from_label}
                                            </span>
                                          )}
                                        </div>
                                        <p
                                          className={`mt-1 text-sm sm:text-[15px] font-bold leading-snug ${
                                            item.is_completed ? 'line-through text-[#858991]' : 'text-[#F4F4F4]'
                                          }`}
                                        >
                                          {item.title}
                                        </p>
                                        {item.location && (
                                          <p className="mt-0.5 text-xs text-[#B8BBC1] truncate">
                                            Local: {item.location}
                                          </p>
                                        )}
                                        {(() => {
                                          const c = item as AgendaItemWithContact
                                          if (!c.contact_name && !c.contact_phone) return null
                                          const waUrl = c.contact_phone ? buildWhatsAppUrl(c.contact_phone) : null
                                          return (
                                            <div
                                              className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#E8E8E8]"
                                              onClick={(e) => e.stopPropagation()}
                                            >
                                              <span className="inline-flex items-center gap-1 text-[#B8BBC1]">
                                                <Phone className="h-3 w-3 text-[#C0C0C0]" />
                                                <span>
                                                  {c.contact_name || 'Responsável'}
                                                  {c.contact_phone ? ` • ${c.contact_phone}` : ''}
                                                </span>
                                              </span>
                                              {waUrl && (
                                                <a
                                                  href={waUrl}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  className="inline-flex items-center gap-1 rounded-full border border-[#00FF88]/60 bg-[#00FF88]/15 px-2 py-0.5 text-[10px] font-bold text-[#00FF88] hover:bg-[#00FF88]/25 transition-colors"
                                                >
                                                  <MessageCircle className="h-3 w-3" />
                                                  <span>WhatsApp</span>
                                                </a>
                                              )}
                                            </div>
                                          )
                                        })()}
                                        {item.description && (
                                          <p className="mt-0.5 text-xs text-[#858991] line-clamp-2">
                                            {item.description}
                                          </p>
                                        )}
                                      </div>
                                      <div
                                        className="flex flex-row items-center gap-1.5 shrink-0 self-start"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <button
                                          type="button"
                                          onClick={() => handleToggleComplete(item)}
                                          title={item.is_completed ? 'Desfazer conclusão' : 'Concluir'}
                                          aria-label={item.is_completed ? 'Desfazer conclusão' : 'Concluir'}
                                          className={`flex h-7 w-7 items-center justify-center rounded-full border transition-all cursor-pointer ${
                                            item.is_completed
                                              ? 'border-[#00FF88] bg-[#00FF88]/20 text-[#00FF88] shadow-[0_0_8px_rgba(0,255,136,0.45)]'
                                              : 'border-[#C0C0C0]/60 bg-[#0D0E11]/90 text-transparent hover:border-[#E8E8E8]'
                                          }`}
                                        >
                                          {item.is_completed && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                                        </button>
                                        <ShareWithFamilyButton
                                          item={{
                                            sourceModule: 'agenda',
                                            recordType: 'event',
                                            sourceRecordId: item.id,
                                            title: item.title,
                                            summary: item.description || item.location || undefined,
                                            eventDate: item.start_at,
                                            recordPayload: {
                                              title: item.title,
                                              description: item.description,
                                              start_at: item.start_at,
                                              end_at: item.end_at,
                                              all_day: item.all_day,
                                              location: item.location,
                                            },
                                          }}
                                        />
                                        <button
                                          type="button"
                                          onClick={() => openEditModal(item)}
                                          title="Editar compromisso"
                                          aria-label="Editar compromisso"
                                          className="chrome-btn-secondary flex h-7 w-7 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
                                        >
                                          <Pencil className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (window.confirm(`Deseja excluir "${item.title}"?`)) {
                                              handleDeleteItem(item.id)
                                            }
                                          }}
                                          title="Excluir compromisso"
                                          aria-label="Excluir compromisso"
                                          className="flex h-7 w-7 items-center justify-center rounded-full border border-[#FF334F]/45 bg-[#FF334F]/15 text-[#FF334F] hover:bg-[#FF334F]/25 cursor-pointer"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </section>
                      )
                    })}
                  </div>
                )
              })()}
            </div>
          )
        })()
      ) : viewMode === 'lists' ? (
        /* ABA LISTAS — CENTRAL DE TAREFAS SEM DATA E SEM HORÁRIO */
        (() => {
          const allListTasks = items.filter((item) => {
            if (item.source_type !== 'list') return false
            if (selectedCategoryIds.length > 0) {
              if (!item.folder_id || !selectedCategoryIds.includes(item.folder_id)) return false
            } else if (selectedCategoryId !== 'all' && item.folder_id !== selectedCategoryId) {
              return false
            }
            return true
          })

          const pendingCount = allListTasks.filter((t) => !t.is_completed).length
          const completedCount = allListTasks.filter((t) => t.is_completed).length
          const visibleListTasks = allListTasks
            .filter((t) => {
              if (listStatusFilter === 'pending') return !t.is_completed
              if (listStatusFilter === 'completed') return t.is_completed
              return true
            })
            .sort((a, b) => Number(a.is_completed) - Number(b.is_completed))

          return (
            <div className="space-y-4">
              {/* Cabeçalho Listas + Botão + NOVA TAREFA */}
              <div className="chrome-panel rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h3 className="text-lg sm:text-xl font-extrabold tracking-tight bg-gradient-to-b from-[#FFFFFF] via-[#E8E8E8] to-[#9EA3AC] bg-clip-text text-transparent">
                    LISTAS
                  </h3>
                  <p className="text-xs text-[#B8BBC1] mt-0.5">
                    Suas tarefas pendentes, sem data marcada.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openNewListModal}
                  className="chrome-pill-active inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-5 text-xs font-extrabold tracking-wide uppercase cursor-pointer"
                >
                  <span>+ NOVA TAREFA</span>
                </button>
              </div>

              {/* Sub-abas da seção Listas: Minhas Tarefas vs Compilado de Atividade Física */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setListsSubTab('tasks')}
                  className={`inline-flex items-center gap-2 h-9 rounded-full px-4 text-xs font-bold tracking-wide transition-all cursor-pointer ${
                    listsSubTab === 'tasks'
                      ? 'chrome-pill-active text-[#08090B]'
                      : 'chrome-btn-secondary text-[#B8BBC1]'
                  }`}
                >
                  <span>Minhas Tarefas</span>
                  <span className="tabular-nums opacity-85">{allListTasks.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setListsSubTab('fitness')}
                  className={`inline-flex items-center gap-2 h-9 rounded-full px-4 text-xs font-bold tracking-wide transition-all cursor-pointer ${
                    listsSubTab === 'fitness'
                      ? 'chrome-pill-active text-[#08090B]'
                      : 'chrome-btn-secondary text-[#B8BBC1]'
                  }`}
                >
                  <Dumbbell className="h-3.5 w-3.5" />
                  <span>Compilado de Atividade Física</span>
                </button>
              </div>

              {listsSubTab === 'fitness' ? (
                <PhysicalActivitySummary items={items} folders={folders} />
              ) : (
                <>
              {/* Filtros de Status com Contadores Reais */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: 'all', label: 'TODAS', count: allListTasks.length },
                    { key: 'pending', label: 'PENDENTES', count: pendingCount },
                    { key: 'completed', label: 'CONCLUÍDAS', count: completedCount },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setListStatusFilter(tab.key)}
                    className={`inline-flex items-center gap-2 h-8 rounded-full px-3.5 text-[11px] font-bold tracking-wider transition-all cursor-pointer ${
                      listStatusFilter === tab.key
                        ? 'chrome-pill-active'
                        : 'chrome-btn-secondary text-[#B8BBC1]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="tabular-nums opacity-85">{tab.count}</span>
                  </button>
                ))}
              </div>

              {/* Lista / Grade de Cards de Tarefas */}
              {visibleListTasks.length === 0 ? (
                <div className="chrome-card rounded-2xl px-5 py-8 text-center space-y-2.5">
                  <p className="text-sm font-semibold text-[#F4F4F4]">
                    {listStatusFilter === 'completed'
                      ? 'Nenhuma tarefa concluída ainda.'
                      : 'Nenhuma tarefa pendente nesta lista.'}
                  </p>
                  <p className="text-xs text-[#858991]">
                    Registre aqui o que precisa fazer sem data marcada e envie para a Agenda quando decidir.
                  </p>
                  <button
                    type="button"
                    onClick={openNewListModal}
                    className="chrome-pill-active inline-flex h-9 items-center rounded-full px-4 text-xs font-bold cursor-pointer mt-1"
                  >
                    + Nova tarefa
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {visibleListTasks.map((item) => {
                    const folder = folders.find((f) => f.id === item.folder_id)
                    const accent = folder?.color || '#00E5FF'
                    const isTransferring = transferringListId === item.id

                    return (
                      <div
                        key={item.id}
                        className={`chrome-card relative flex flex-col justify-between gap-3 rounded-2xl pl-4 pr-3.5 py-3.5 overflow-hidden ${
                          item.is_completed ? 'opacity-60' : ''
                        }`}
                        style={{
                          boxShadow: `inset 7px 0 20px -12px ${accent}, 0 12px 26px -14px rgba(0,0,0,0.92)`,
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-1.5 rounded-r-full"
                          style={{
                            backgroundColor: accent,
                            boxShadow: `0 0 12px ${accent}`,
                          }}
                        />

                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => handleToggleComplete(item)}
                              aria-label={item.is_completed ? 'Reabrir tarefa' : 'Marcar tarefa como concluída'}
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors cursor-pointer ${
                                item.is_completed
                                  ? 'border-[#00FF88] bg-[#00FF88] text-[#08090B]'
                                  : 'border-[#858991] hover:border-[#E8E8E8]'
                              }`}
                            >
                              {item.is_completed && <Check className="h-3 w-3" strokeWidth={3} />}
                            </button>
                            <div className="min-w-0 flex-1">
                              <p
                                className={`text-sm font-bold leading-snug ${
                                  item.is_completed ? 'line-through text-[#858991]' : 'text-[#F4F4F4]'
                                }`}
                              >
                                {item.title}
                              </p>
                              {folder && (
                                <span
                                  className="mt-1 inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                                  style={{
                                    backgroundColor: '#0D0E11',
                                    color: '#F4F4F4',
                                    border: `1px solid ${accent}`,
                                    boxShadow: `0 0 8px ${accent}40`,
                                  }}
                                >
                                  {folder.name}
                                </span>
                              )}
                              {item.description && (
                                <p className="mt-1.5 text-xs text-[#B8BBC1] leading-relaxed">
                                  {item.description}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <ShareWithFamilyButton
                              item={{
                                sourceModule: 'listas',
                                recordType: 'task',
                                sourceRecordId: item.id,
                                title: item.title,
                                summary: item.description || undefined,
                                recordPayload: {
                                  title: item.title,
                                  description: item.description,
                                },
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => openEditListModal(item)}
                              title="Editar tarefa"
                              aria-label="Editar tarefa"
                              className="chrome-btn-secondary flex h-7 w-7 items-center justify-center rounded-full text-[#C0C0C0] hover:text-white cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item.id)}
                              title="Excluir tarefa"
                              aria-label="Excluir tarefa"
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#FF334F]/45 bg-[#FF334F]/15 text-[#FF334F] hover:bg-[#FF334F]/25 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Ação Principal: COLOCAR NA AGENDA (unificado com o pop-up Editar Tarefa) */}
                        {!item.is_completed && (
                          <div className="pt-2 border-t border-white/10 flex justify-end">
                            <button
                              type="button"
                              onClick={() => openEditListModal(item)}
                              className="chrome-pill-active inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-extrabold tracking-wide uppercase cursor-pointer"
                            >
                              <CalendarPlus className="h-3.5 w-3.5" strokeWidth={2.25} />
                              <span>Colocar na Agenda</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
                </>
              )}
            </div>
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

      {/* Modal Mobile: Categorias e Listas (Multi-seleção Black Glass Chrome) */}
      {showMobileCategoriesModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setShowMobileCategoriesModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="chrome-panel w-full max-w-sm rounded-2xl p-5 text-[#F4F4F4] max-h-[82vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-[#E8E8E8]" strokeWidth={2} />
                <h3 className="text-base font-bold tracking-tight text-[#F4F4F4]">
                  Categorias e Listas
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMobileCategoriesModal(false)}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#B8BBC1] hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDraftCategoryIds(folders.map((f) => f.id))}
                  className="chrome-btn-secondary rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer"
                >
                  Selecionar todas
                </button>
                <button
                  type="button"
                  onClick={() => setDraftCategoryIds([])}
                  className="chrome-btn-secondary rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer"
                >
                  Limpar
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowMobileCategoriesModal(false)
                  setCategoryError('')
                  setConfirmDeleteFolderId(null)
                  setEditingFolderId(null)
                  setNewGroupName('')
                  setShowNewGroup(true)
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C0C0C0] hover:text-white cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Gerenciar</span>
              </button>
            </div>

            <div className="space-y-2 mb-4">
              {folders.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#858991]">
                  Nenhuma categoria cadastrada ainda.
                </p>
              ) : (
                folders.map((folder) => {
                  const checked = draftCategoryIds.includes(folder.id)
                  return (
                    <label
                      key={folder.id}
                      className="chrome-card flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{
                            backgroundColor: folder.color,
                            boxShadow: `0 0 8px ${folder.color}`,
                          }}
                        />
                        <span className="text-xs font-semibold text-[#F4F4F4] truncate">
                          {folder.name}
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setDraftCategoryIds((prev) =>
                            prev.includes(folder.id)
                              ? prev.filter((id) => id !== folder.id)
                              : [...prev, folder.id]
                          )
                        }
                        className="h-4 w-4 rounded accent-[#E8E8E8] cursor-pointer"
                      />
                    </label>
                  )
                })
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowMobileCategoriesModal(false)}
                className="chrome-btn-secondary h-10 rounded-full text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategoryIds(draftCategoryIds)
                  if (draftCategoryIds.length === 0) setSelectedCategoryId('all')
                  setShowMobileCategoriesModal(false)
                }}
                className="chrome-pill-active h-10 rounded-full text-xs font-bold cursor-pointer"
              >
                Aplicar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tela Completa Mobile: Detalhes do Dia (sem pop-up no celular) */}
      {mobileDayDetailDate && (
        <div className="md:hidden fixed inset-0 z-50 bg-[#08090B] text-[#F4F4F4] overflow-y-auto pb-28">
          <div className="p-4 space-y-4">
            {/* Topo: Voltar + Ícone + Data Completa + Quantidade */}
            <div className="chrome-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMobileDayDetailDate(null)}
                  className="chrome-btn-secondary inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Voltar</span>
                </button>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E8E8E8]/50 bg-[#191B20]">
                  <Calendar className="h-4 w-4 text-[#F5F6F7]" strokeWidth={1.9} />
                </span>
              </div>

              {(() => {
                const mobileTasks = filteredItems.filter((item) => {
                  const d = new Date(item.start_at)
                  return (
                    d.getFullYear() === mobileDayDetailDate.getFullYear() &&
                    d.getMonth() === mobileDayDetailDate.getMonth() &&
                    d.getDate() === mobileDayDetailDate.getDate()
                  )
                })
                const mobilePendingAllDay = mobileTasks.filter((t) => !t.is_completed && t.all_day)
                const mobilePendingTimed = mobileTasks
                  .filter((t) => !t.is_completed && !t.all_day)
                  .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())
                const mobileCompleted = mobileTasks
                  .filter((t) => t.is_completed)
                  .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())
                const orderedMobileTasks = [
                  ...mobilePendingAllDay,
                  ...mobilePendingTimed,
                  ...mobileCompleted,
                ]

                return (
                  <>
                    <div>
                      <h3 className="text-lg font-extrabold tracking-tight capitalize text-[#F4F4F4]">
                        {mobileDayDetailDate.toLocaleDateString('pt-BR', {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </h3>
                      <span className="mt-1.5 inline-flex items-center rounded-full border border-[#C0C0C0]/45 bg-[#191B20] px-3 py-0.5 text-[11px] font-semibold text-[#E8E8E8] tabular-nums">
                        {orderedMobileTasks.length}{' '}
                        {orderedMobileTasks.length === 1 ? 'compromisso' : 'compromissos'}
                      </span>
                    </div>

                    {/* Lista de Cards Individuais */}
                    <div className="space-y-2.5 pt-2">
                      {orderedMobileTasks.length === 0 ? (
                        <div className="chrome-card rounded-2xl px-4 py-6 text-center text-xs text-[#858991]">
                          Nenhum compromisso agendado para esta data.
                        </div>
                      ) : (
                        orderedMobileTasks.map((item) => {
                          const folder = folders.find((f) => f.id === item.folder_id)
                          const accent = folder?.color || '#00E5FF'
                          const hasRecurrence = item.recurrence_rule && item.recurrence_rule !== 'none'
                          const hasAlarm = item.alarm_minutes_before !== null
                          return (
                            <div
                              key={item.id}
                              onClick={() => openEditModal(item)}
                              className={`chrome-card relative rounded-2xl pl-4 pr-3.5 py-3.5 cursor-pointer overflow-hidden ${
                                item.is_completed ? 'opacity-50' : ''
                              }`}
                              style={{
                                boxShadow: `inset 7px 0 20px -12px ${accent}`,
                              }}
                            >
                              <span
                                aria-hidden="true"
                                className="absolute left-0 top-1.5 bottom-1.5 w-1.5 rounded-r-full"
                                style={{
                                  backgroundColor: accent,
                                  boxShadow: `0 0 12px ${accent}`,
                                }}
                              />
                              <div className="flex items-start justify-between gap-2.5">
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs font-bold tabular-nums text-[#E8E8E8]">
                                      {item.all_day
                                        ? 'Dia inteiro'
                                        : new Date(item.start_at).toLocaleTimeString('pt-BR', {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                          })}
                                    </span>
                                    {folder && (
                                      <span
                                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                        style={{
                                          backgroundColor: '#0D0E11',
                                          color: '#F4F4F4',
                                          border: `1px solid ${accent}`,
                                        }}
                                      >
                                        {folder.name}
                                      </span>
                                    )}
                                    {hasRecurrence && (
                                      <span className="inline-flex items-center gap-0.5 text-[10px] text-[#B8BBC1]">
                                        <Repeat className="h-3 w-3" /> Recorrente
                                      </span>
                                    )}
                                    {hasAlarm && (
                                      <span className="inline-flex items-center gap-0.5 text-[10px] text-[#B8BBC1]">
                                        <Bell className="h-3 w-3" /> Lembrete
                                      </span>
                                    )}
                                  </div>
                                  <p
                                    className={`mt-1 text-sm font-bold ${
                                      item.is_completed ? 'line-through text-[#858991]' : 'text-[#F4F4F4]'
                                    }`}
                                  >
                                    {item.title}
                                  </p>
                                  {item.location && (
                                    <p className="mt-0.5 text-xs text-[#B8BBC1]">
                                      Local: {item.location}
                                    </p>
                                  )}
                                  {item.description && (
                                    <p className="mt-0.5 text-xs text-[#858991]">
                                      {item.description}
                                    </p>
                                  )}
                                </div>
                                <div
                                  className="flex flex-row items-center gap-1.5 shrink-0 self-start"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleToggleComplete(item)}
                                    title={item.is_completed ? 'Desfazer conclusão' : 'Concluir'}
                                    aria-label={item.is_completed ? 'Desfazer conclusão' : 'Concluir'}
                                    className={`flex h-7 w-7 items-center justify-center rounded-full border transition-all cursor-pointer ${
                                      item.is_completed
                                        ? 'border-[#00FF88] bg-[#00FF88]/20 text-[#00FF88] shadow-[0_0_8px_rgba(0,255,136,0.45)]'
                                        : 'border-[#C0C0C0]/60 bg-[#0D0E11]/90 text-transparent hover:border-[#E8E8E8]'
                                    }`}
                                  >
                                    {item.is_completed && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                                  </button>
                                  <ShareWithFamilyButton
                                    item={{
                                      sourceModule: 'agenda',
                                      recordType: 'event',
                                      sourceRecordId: item.id,
                                      title: item.title,
                                      summary: item.description || item.location || undefined,
                                      eventDate: item.start_at,
                                      recordPayload: {
                                        title: item.title,
                                        description: item.description,
                                        start_at: item.start_at,
                                        end_at: item.end_at,
                                        all_day: item.all_day,
                                        location: item.location,
                                      },
                                    }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(item)}
                                    title="Editar compromisso"
                                    aria-label="Editar compromisso"
                                    className="chrome-btn-secondary flex h-7 w-7 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (window.confirm(`Deseja excluir "${item.title}"?`)) {
                                        handleDeleteItem(item.id)
                                      }
                                    }}
                                    title="Excluir compromisso"
                                    aria-label="Excluir compromisso"
                                    className="flex h-7 w-7 items-center justify-center rounded-full border border-[#FF334F]/45 bg-[#FF334F]/15 text-[#FF334F] hover:bg-[#FF334F]/25 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          )
                        })
                      )}
                    </div>

                    {/* Ações inferiores: Adicionar compromisso + Ver no calendário mensal */}
                    <div className="pt-3 space-y-2.5">
                      <button
                        type="button"
                        onClick={() => openQuickCreateForDate(mobileDayDetailDate)}
                        className="chrome-pill-active w-full h-11 rounded-full text-xs font-bold cursor-pointer"
                      >
                        + Adicionar compromisso
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobileDayDetailDate(null)}
                        className="chrome-btn-secondary w-full h-10 rounded-full text-xs font-semibold cursor-pointer"
                      >
                        Ver no calendário mensal
                      </button>
                    </div>
                  </>
                )
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Modal Centralizado de Detalhes do Dia (Black Glass Chrome) */}
      {selectedDayForModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setSelectedDayForModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="chrome-panel w-full max-w-md rounded-2xl p-5 text-[#F4F4F4] max-h-[85vh] overflow-y-auto"
          >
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

              const pendingTasks = dayTasks
                .filter((t) => !t.is_completed)
                .sort((a, b) => {
                  if (a.all_day && !b.all_day) return -1
                  if (!a.all_day && b.all_day) return 1
                  return new Date(a.start_at).getTime() - new Date(b.start_at).getTime()
                })
              const completedTasks = dayTasks
                .filter((t) => t.is_completed)
                .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())

              const renderDayModalCard = (item: AgendaItem, isDone: boolean) => {
                const folder = folders.find((f) => f.id === item.folder_id)
                const accent = folder?.color || '#00E5FF'
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      setSelectedDayForModal(null)
                      openEditModal(item)
                    }}
                    className={`chrome-card relative flex items-center justify-between gap-3 rounded-xl pl-4 pr-3 py-3 cursor-pointer overflow-hidden transition-all ${
                      isDone ? 'bg-[#0B0C0F]/90' : ''
                    }`}
                    style={
                      isDone
                        ? {
                            background: `linear-gradient(90deg, ${accent}10 0%, rgba(11,12,15,0.95) 60%)`,
                            border: `1px solid ${accent}40`,
                            boxShadow: 'inset 4px 0 12px -8px rgba(0,0,0,0.9)',
                          }
                        : {
                            background: `linear-gradient(90deg, ${accent}26 0%, ${accent}0D 40%, rgba(13,14,17,0.94) 100%)`,
                            border: `1.5px solid ${accent}88`,
                            boxShadow: `inset 8px 0 22px -12px ${accent}, 0 0 14px -4px ${accent}50`,
                          }
                    }
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute left-0 top-1.5 bottom-1.5 rounded-r-full ${
                        isDone ? 'w-1 opacity-45' : 'w-2'
                      }`}
                      style={{
                        backgroundColor: accent,
                        boxShadow: isDone ? 'none' : `0 0 14px ${accent}`,
                      }}
                    />
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleToggleComplete(item)
                        }}
                        title={isDone ? 'Desfazer conclusão' : 'Concluir'}
                        aria-label={isDone ? 'Desfazer conclusão' : 'Concluir'}
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-all cursor-pointer ${
                          isDone
                            ? 'border-[#00FF88] bg-[#00FF88]/20 text-[#00FF88] shadow-[0_0_8px_rgba(0,255,136,0.45)]'
                            : 'border-[#C0C0C0]/65 bg-[#0D0E11]/90 text-transparent hover:border-[#E8E8E8]'
                        }`}
                      >
                        {isDone && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                      </button>
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-bold truncate ${
                            isDone ? 'line-through text-[#B8BBC1]' : 'text-[#F4F4F4]'
                          }`}
                        >
                          {item.title}
                        </p>
                        <p
                          className={`text-xs tabular-nums ${
                            isDone ? 'text-[#858991]' : 'text-[#E8E8E8]'
                          }`}
                        >
                          {item.all_day
                            ? 'Dia inteiro'
                            : new Date(item.start_at).toLocaleTimeString('pt-BR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                          {folder ? ` • ${folder.name}` : ''}
                        </p>
                        {item.description && (
                          <p
                            className={`text-xs truncate mt-0.5 ${
                              isDone ? 'text-[#777B82]' : 'text-[#B8BBC1]'
                            }`}
                          >
                            {item.description}
                          </p>
                        )}
                        {(() => {
                          const c = item as AgendaItemWithContact
                          if (!c.contact_name && !c.contact_phone) return null
                          const waUrl = c.contact_phone ? buildWhatsAppUrl(c.contact_phone) : null
                          return (
                            <div
                              className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span className="text-[#B8BBC1]">
                                {c.contact_name || 'Responsável'}
                                {c.contact_phone ? ` • ${c.contact_phone}` : ''}
                              </span>
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-full border border-[#00FF88]/60 bg-[#00FF88]/15 px-2 py-0.5 text-[10px] font-bold text-[#00FF88] hover:bg-[#00FF88]/25"
                                >
                                  <MessageCircle className="h-2.5 w-2.5" />
                                  <span>WhatsApp</span>
                                </a>
                              )}
                            </div>
                          )
                        })()}
                      </div>
                    </div>
                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item.id)}
                        className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[#FF334F] hover:bg-[#FF334F]/15 cursor-pointer"
                        title="Excluir evento"
                      >
                        Excluir
                      </button>
                    </div>
                  </div>
                )
              }

              return (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-base font-bold uppercase tracking-wide text-[#F4F4F4] truncate">
                      {selectedDayForModal.toLocaleDateString('pt-BR', {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSelectedDayForModal(null)}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#B8BBC1] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                      aria-label="Fechar"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-2 mb-4">
                    <span className="inline-flex items-center rounded-full border border-[#C0C0C0]/40 bg-[#191B20] px-3 py-0.5 text-[11px] font-semibold text-[#E8E8E8] tabular-nums">
                      {dayTasks.length} {dayTasks.length === 1 ? 'evento' : 'eventos'}
                    </span>
                  </div>

                  {dayTasks.length === 0 ? (
                    <div className="chrome-card rounded-xl px-4 py-6 text-center text-xs text-[#858991]">
                      Nenhuma tarefa ou compromisso para este dia.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {pendingTasks.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#E8E8E8]">
                              Pendentes ({pendingTasks.length})
                            </span>
                            <div className="flex-1 h-px bg-gradient-to-r from-[#C0C0C0]/35 to-transparent" />
                          </div>
                          <div className="space-y-2">
                            {pendingTasks.map((item) => renderDayModalCard(item, false))}
                          </div>
                        </div>
                      )}

                      {pendingTasks.length > 0 && completedTasks.length > 0 && (
                        <div className="h-px bg-gradient-to-r from-transparent via-[#C0C0C0]/35 to-transparent" />
                      )}

                      {completedTasks.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#858991]">
                              Concluídos ({completedTasks.length})
                            </span>
                            <div className="flex-1 h-px bg-gradient-to-r from-[#777B82]/30 to-transparent" />
                          </div>
                          <div className="space-y-2">
                            {completedTasks.map((item) => renderDayModalCard(item, true))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-5 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const d = selectedDayForModal
                        setReferenceDate(d)
                        setSelectedMobileDay(d)
                        setSelectedDayForModal(null)
                        setViewMode('week')
                      }}
                      className="chrome-btn-secondary inline-flex h-10 items-center justify-center rounded-full px-3 text-xs font-semibold cursor-pointer"
                    >
                      Ver dia completo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = selectedDayForModal
                        setSelectedDayForModal(null)
                        openQuickCreateForDate(d)
                      }}
                      className="chrome-pill-active inline-flex h-10 items-center justify-center rounded-full px-3 text-xs font-bold cursor-pointer"
                    >
                      + Adicionar evento
                    </button>
                  </div>
                </>
              )
            })()}
          </div>
        </div>
      )}

      {/* Toast discreto de confirmação (Listas -> Agenda) */}
      {listToast && (
        <div className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4">
          <div
            role="status"
            className={`chrome-panel rounded-full px-4 py-2 text-xs font-semibold shadow-2xl ${
              listToast.type === 'err' ? 'text-[#FF99AA]' : 'text-[#F4F4F4]'
            }`}
          >
            {listToast.text}
          </div>
        </div>
      )}

      {/* Modal Nova / Editar Tarefa da Aba Listas (Black Glass Chrome — sem data/horário) */}
      {showListModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3"
          onClick={() => setShowListModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="chrome-panel w-full max-w-md rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-[#F4F4F4]"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <h3 className="text-base font-extrabold tracking-tight bg-gradient-to-b from-[#FFFFFF] via-[#E8E8E8] to-[#9EA3AC] bg-clip-text text-transparent">
                {editingListItemId ? 'Editar Tarefa' : 'Nova Tarefa'}
              </h3>
              <button
                type="button"
                onClick={() => setShowListModal(false)}
                className="chrome-btn-secondary flex h-7 w-7 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
                aria-label="Fechar"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <form onSubmit={handleSaveListTask} className="mt-3.5 space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#B8BBC1]">
                    Título
                  </label>
                  {!editingListItemId && listVoiceState === 'listening' && (
                    <span className="text-[10px] font-semibold text-[#F5F6F7] animate-pulse">
                      Ouvindo... toque no microfone para parar
                    </span>
                  )}
                  {!editingListItemId && listVoiceState === 'processing' && (
                    <span className="text-[10px] font-semibold text-[#B8BBC1]">
                      Processando transcrição...
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    autoFocus
                    placeholder={
                      !editingListItemId && listVoiceState === 'listening'
                        ? 'Fale o título da tarefa...'
                        : 'Ex.: Comprar ração, ligar para o médico...'
                    }
                    value={listTitle}
                    onChange={(e) => setListTitle(e.target.value)}
                    className="chrome-input flex-1 min-w-0 h-10 rounded-xl px-3 text-sm placeholder:text-[#858991]"
                  />
                  {!editingListItemId && (
                    <button
                      type="button"
                      onClick={handleListVoiceInput}
                      title={listVoiceState === 'listening' ? 'Parar gravação' : 'Falar título da tarefa'}
                      aria-label={listVoiceState === 'listening' ? 'Parar gravação' : 'Falar título da tarefa'}
                      className={`chrome-btn-secondary inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl cursor-pointer transition-all ${
                        listVoiceState === 'listening'
                          ? 'ring-2 ring-[#F5F6F7] animate-pulse'
                          : ''
                      }`}
                    >
                      {listVoiceState === 'listening' ? (
                        <MicOff className="h-4 w-4 text-[#F5F6F7]" />
                      ) : (
                        <Mic className="h-4 w-4 text-[#E8E8E8]" />
                      )}
                    </button>
                  )}
                </div>
                {!editingListItemId && listVoiceError && (
                  <p className="mt-1.5 rounded-lg border border-white/15 bg-[#191B20] px-2.5 py-1.5 text-[11px] text-[#B8BBC1]">
                    {listVoiceError}
                  </p>
                )}
              </div>

              {/* MODO EDIÇÃO COMPLETO: somente quando editingListItemId estiver definido */}
              {editingListItemId && (
                <>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#B8BBC1] mb-1">
                      Descrição / Observações
                    </label>
                    <textarea
                      placeholder="Informações complementares (opcional)..."
                      value={listDescription}
                      onChange={(e) => setListDescription(e.target.value)}
                      rows={2}
                      className="chrome-input w-full rounded-xl px-3 py-2 text-xs sm:text-sm placeholder:text-[#858991]"
                    />
                  </div>

                  <div className="chrome-card rounded-xl p-2.5 space-y-1.5">
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#E8E8E8]">
                      Data e Horário
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="min-w-0">
                        <label className="block text-[10px] font-medium text-[#858991] mb-0.5">
                          Data (opcional)
                        </label>
                        <DatePicker
                          value={listDate}
                          onChange={(val) => {
                            setListDate(val)
                            if (val) setListFormError('')
                          }}
                          ariaLabel="Data da tarefa"
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="block text-[10px] font-medium text-[#858991] mb-0.5">
                          Horário (opcional)
                        </label>
                        <TimePicker
                          value={listTime}
                          onChange={(val) => {
                            setListTime(val)
                            if (!val) setListFormError('')
                          }}
                          ariaLabel="Horário da tarefa"
                        />
                      </div>
                    </div>
                    <p className="text-[10px] text-[#858991] leading-snug">
                      Sem data e horário, permanece em Listas. Com data, é enviada para a Agenda.
                    </p>
                    {listFormError && (
                      <p className="rounded-lg border border-[#FF334F]/55 bg-[#FF334F]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#F4F4F4]">
                        {listFormError}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#B8BBC1] mb-1.5">
                      Categoria
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {folders.map((f) => {
                        const selected = listFolderId === f.id
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setListFolderId(selected ? '' : f.id)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                              selected ? 'text-white' : 'text-[#B8BBC1] hover:text-white'
                            }`}
                            style={{
                              backgroundColor: selected ? `${f.color}28` : '#0D0E11',
                              border: `1.5px solid ${selected ? f.color : `${f.color}60`}`,
                              boxShadow: selected ? `0 0 12px ${f.color}65` : 'none',
                            }}
                          >
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: f.color }} />
                            <span>{f.name}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowListModal(false)}
                  className="chrome-btn-secondary h-10 rounded-full text-xs font-bold uppercase cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingListTask}
                  className="chrome-pill-active h-10 rounded-full text-xs font-extrabold uppercase disabled:opacity-60 cursor-pointer"
                >
                  {savingListTask ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Novo / Editar Compromisso ou Tarefa (Black Glass Chrome — Zero Scroll Desktop & Mobile) */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-2 sm:p-3"
          style={{
            paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom))',
            paddingTop: 'calc(0.5rem + env(safe-area-inset-top))',
          }}
          onClick={() => setShowModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="chrome-panel w-full max-w-[540px] rounded-2xl sm:rounded-3xl p-3 sm:p-4 text-[#F4F4F4] max-h-[96dvh] overflow-y-auto overflow-x-hidden"
            style={{
              boxShadow:
                '0 24px 60px -16px rgba(0,0,0,0.98), 0 0 32px -12px rgba(245,246,247,0.26), inset 0 1px 1px rgba(255,255,255,0.42)',
            }}
          >
            {/* Cabeçalho Compacto do Modal */}
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg border border-[#E8E8E8]/60 bg-gradient-to-b from-[#24262B] to-[#0D0E11]"
                  style={{ boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.4)' }}
                >
                  <CalendarPlus className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#F5F6F7]" strokeWidth={2} />
                </span>
                <h3 className="text-sm sm:text-base font-extrabold tracking-tight bg-gradient-to-b from-[#FFFFFF] via-[#E8E8E8] to-[#9EA3AC] bg-clip-text text-transparent truncate">
                  {editingItemId ? 'Editar Compromisso / Tarefa' : 'Novo Compromisso / Tarefa'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowModal(false)
                  setConvertingListTaskId(null)
                  setModalFormError('')
                }}
                className="chrome-btn-secondary flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
                aria-label="Fechar"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {editingSharedFrom && (
              <div className="mt-2 flex items-center gap-2 rounded-lg border border-[#C0C0C0]/40 bg-[#191B20] px-2.5 py-1 text-[11px] font-semibold text-[#E8E8E8]">
                <Users className="h-3.5 w-3.5 shrink-0 text-[#E8E8E8]" />
                <span>Evento enviado por {editingSharedFrom}</span>
              </div>
            )}

            <form onSubmit={handleCreateItem} className="mt-2.5 space-y-2 sm:space-y-2.5">
              {/* 1. DESCRIÇÃO INTELIGENTE COM IA + VOZ (Ação A: Microfone | Ação B: GERAR COM IA) */}
              <div className="chrome-card rounded-xl sm:rounded-2xl p-2 sm:p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#E8E8E8]">
                    Descrição Inteligente
                  </label>
                  <span className="text-[10px] font-medium text-[#858991] truncate">
                    Ex: &ldquo;Dermatologista sexta às 14h&rdquo;
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={quickAiText}
                    onChange={(e) => {
                      setQuickAiText(e.target.value)
                      if (quickAiSuccess) setQuickAiSuccess('')
                    }}
                    placeholder={
                      isListening
                        ? 'Ouvindo... fale sua tarefa ou compromisso'
                        : 'Descreva o que você quer agendar...'
                    }
                    className="chrome-input flex-1 min-w-0 h-8 sm:h-9 rounded-lg px-2.5 text-xs placeholder:text-[#858991]"
                  />
                  <button
                    type="button"
                    onClick={handleVoiceInput}
                    title="Transcrever por voz"
                    aria-label="Transcrever por voz"
                    className={`chrome-btn-secondary inline-flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg cursor-pointer ${
                      isListening ? 'ring-2 ring-[#F5F6F7] animate-pulse' : ''
                    }`}
                  >
                    {isListening ? (
                      <MicOff className="h-3.5 w-3.5 text-[#F5F6F7]" />
                    ) : (
                      <Mic className="h-3.5 w-3.5 text-[#E8E8E8]" />
                    )}
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleQuickAiFill()}
                    disabled={quickAiLoading || !quickAiText.trim()}
                    className="chrome-pill-active flex-1 h-8 rounded-lg inline-flex items-center justify-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{quickAiLoading ? 'INTERPRETANDO...' : 'GERAR COM IA'}</span>
                  </button>
                  <input
                    ref={aiImageInputRef}
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleAiImageSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => aiImageInputRef.current?.click()}
                    title="Criar a partir de imagem ou PDF"
                    className="chrome-btn-secondary h-8 shrink-0 rounded-lg px-2.5 inline-flex items-center gap-1.5 text-[11px] font-bold text-[#E8E8E8] cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>Imagem / PDF</span>
                  </button>
                </div>

                {aiImageFile && (
                  <div className="rounded-lg border border-white/15 bg-[#0D0E11] p-2 space-y-2">
                    <div className="flex items-center gap-2">
                      {aiImageFile.mimeType.startsWith('image/') ? (
                        <img
                          src={aiImageFile.dataUrl}
                          alt={aiImageFile.name}
                          className="h-12 w-12 rounded-md object-cover border border-white/20 shrink-0"
                        />
                      ) : (
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-white/20 bg-white/5 text-[10px] font-bold text-[#E8E8E8]">
                          PDF
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-[#F4F4F4] truncate">{aiImageFile.name}</p>
                        <p className="text-[10px] text-[#858991]">
                          Clique em extrair para preencher o formulário (nada é salvo automaticamente).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAiImageFile(null)
                          setAiImageWarning('')
                        }}
                        className="p-1 text-[#858991] hover:text-white cursor-pointer"
                        aria-label="Remover arquivo"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={aiImageLoading}
                      onClick={handleExtractFromImage}
                      className="chrome-pill-active w-full h-7 rounded-lg inline-flex items-center justify-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[#08090B] disabled:opacity-50 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{aiImageLoading ? 'ANALISANDO ARQUIVO...' : 'EXTRAIR DADOS DA IMAGEM COM IA'}</span>
                    </button>
                  </div>
                )}

                {aiImageWarning && (
                  <p className="rounded-md border border-[#FFE600]/45 bg-[#FFE600]/10 px-2 py-1 text-[10px] font-medium text-[#FFE600]">
                    Atenção para revisar: {aiImageWarning}
                  </p>
                )}
                {quickAiSuccess && (
                  <p className="rounded-md border border-[#E8E8E8]/35 bg-white/10 px-2 py-1 text-[10px] font-medium text-[#F5F6F7]">
                    {quickAiSuccess}
                  </p>
                )}
                {quickAiError && (
                  <p className="rounded-md border border-[#FF334F]/50 bg-[#FF334F]/15 px-2 py-1 text-[10px] text-[#F4F4F4]">
                    {quickAiError}
                  </p>
                )}
              </div>

              {/* 2. TÍTULO */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#B8BBC1] mb-1">
                  Título
                </label>
                <TitleAutocompleteInput
                  value={title}
                  items={items}
                  folders={folders}
                  placeholder="Nome do compromisso ou tarefa"
                  onChange={(nextValue) => {
                    setTitle(nextValue)
                    setMemoryDismissed(false)
                    setMemoryIndex(0)
                    setShowMemoryPicker(false)
                  }}
                  onSelectSuggestion={(suggestion) => {
                    setTitle(suggestion.title)
                    if (suggestion.folderId) {
                      setFolderId(suggestion.folderId)
                    }
                    setMemoryDismissed(false)
                    setMemoryIndex(0)
                    setShowMemoryPicker(false)
                  }}
                  className="chrome-input w-full h-8 sm:h-9 rounded-lg px-3 text-xs sm:text-sm placeholder:text-[#858991]"
                />
                {memoryMatches.length > 0 && (() => {
                  const activeMatch = memoryMatches[memoryIndex] || memoryMatches[0]
                  const matchFolder = folders.find((f) => f.id === activeMatch.folder_id)
                  return (
                    <div className="mt-2 rounded-xl border border-[#00E5FF]/55 bg-[#0D0E11] p-2.5 space-y-2 shadow-[0_0_14px_rgba(0,229,255,0.18)]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#00E5FF]">
                          Encontramos informações de um compromisso anterior
                        </span>
                        <span className="text-[10px] text-[#858991] tabular-nums">
                          Último: {new Date(activeMatch.start_at).toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#E8E8E8] space-y-0.5">
                        <p className="font-bold">{activeMatch.title}</p>
                        {activeMatch.location && (
                          <p className="text-[#B8BBC1] truncate">Local: {activeMatch.location}</p>
                        )}
                        {(activeMatch.contact_name || activeMatch.contact_phone) && (
                          <p className="text-[#B8BBC1] truncate">
                            Responsável: {activeMatch.contact_name || 'Contato'}
                            {activeMatch.contact_phone ? ` (${activeMatch.contact_phone})` : ''}
                          </p>
                        )}
                        {matchFolder && (
                          <p className="text-[#B8BBC1]">Categoria: {matchFolder.name}</p>
                        )}
                      </div>
                      {showMemoryPicker && memoryMatches.length > 1 && (
                        <div className="space-y-1 pt-1 border-t border-white/10">
                          {memoryMatches.map((m, idx) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setMemoryIndex(idx)
                                setShowMemoryPicker(false)
                              }}
                              className={`w-full text-left rounded-lg px-2 py-1 text-[11px] cursor-pointer transition-colors ${
                                idx === memoryIndex
                                  ? 'bg-[#00E5FF]/20 text-white font-semibold'
                                  : 'bg-white/5 text-[#B8BBC1] hover:bg-white/10'
                              }`}
                            >
                              {m.title}
                              {m.location ? ` — ${m.location}` : ''}
                              {m.contact_name ? ` (${m.contact_name})` : ''}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => applyMemoryMatch(activeMatch)}
                          className="chrome-pill-active h-7 rounded-full px-3 text-[10px] font-extrabold uppercase text-[#08090B] cursor-pointer"
                        >
                          Usar informações anteriores
                        </button>
                        {memoryMatches.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setShowMemoryPicker((v) => !v)}
                            className="chrome-btn-secondary h-7 rounded-full px-2.5 text-[10px] font-semibold text-[#E8E8E8] cursor-pointer"
                          >
                            Escolher outro ({memoryMatches.length})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setMemoryDismissed(true)}
                          className="chrome-btn-secondary h-7 rounded-full px-2.5 text-[10px] font-semibold text-[#858991] hover:text-white cursor-pointer"
                        >
                          Ignorar
                        </button>
                      </div>
                    </div>
                  )
                })()}
              </div>

              {/* 3. DATA, HORÁRIO E DIA INTEIRO (Sempre na mesma linha) */}
              <div className="grid grid-cols-[1fr_0.95fr_auto] gap-1.5 sm:gap-2 items-end">
                <div className="min-w-0">
                  <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#B8BBC1] mb-1">
                    Data
                  </label>
                  <DatePicker
                    required={!convertingListTaskId}
                    value={startAt.startsWith('T') ? '' : startAt.slice(0, 10)}
                    onChange={(val) => {
                      setModalFormError('')
                      if (!val) {
                        if (convertingListTaskId) {
                          const existingTime = startAt.includes('T') ? startAt.split('T')[1] : ''
                          setStartAt(existingTime ? `T${existingTime}` : '')
                        }
                        return
                      }
                      const existingTime = startAt.includes('T') ? startAt.split('T')[1]?.slice(0, 5) : ''
                      if (convertingListTaskId && !existingTime) {
                        setStartAt(val)
                        return
                      }
                      handleStartAtChange(`${val}T${existingTime || '09:00'}`)
                    }}
                    className="h-8 sm:h-9"
                    ariaLabel="Data do compromisso"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#B8BBC1] mb-1">
                    Horário
                  </label>
                  <TimePicker
                    disabled={allDay}
                    value={
                      startAt.includes('T')
                        ? startAt.split('T')[1]?.slice(0, 5) || ''
                        : convertingListTaskId
                        ? ''
                        : '09:00'
                    }
                    onChange={(val) => {
                      setModalFormError('')
                      const datePart = startAt.startsWith('T') ? '' : startAt.slice(0, 10)
                      if (!val) {
                        if (convertingListTaskId) setStartAt(datePart)
                        return
                      }
                      if (convertingListTaskId && !datePart) {
                        setStartAt(`T${val}`)
                        return
                      }
                      handleStartAtChange(`${datePart || getLocalDateString()}T${val}`)
                    }}
                    className="h-8 sm:h-9"
                    ariaLabel="Horário do compromisso"
                  />
                </div>
                <label className="chrome-btn-secondary inline-flex h-8 sm:h-9 items-center justify-center gap-1.5 rounded-lg px-2 sm:px-3 text-[11px] font-semibold cursor-pointer select-none whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={allDay}
                    onChange={(e) => setAllDay(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#E8E8E8] cursor-pointer"
                  />
                  <span>Dia inteiro</span>
                </label>
              </div>

              {/* 4. CATEGORIA (Todas as categorias visíveis com flex-wrap, borda neon sem bolinhas) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#B8BBC1]">
                    Categoria
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewGroup(true)}
                    className="text-[10px] font-semibold uppercase tracking-wide text-[#E8E8E8] hover:text-white cursor-pointer"
                  >
                    Gerenciar
                  </button>
                </div>

                {folders.length === 0 ? (
                  <p className="chrome-card rounded-lg px-2.5 py-1.5 text-[11px] text-[#858991]">
                    Nenhuma categoria cadastrada.
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {folders.map((f) => {
                      const defaultDotId = folders.find((cat) => cat.name.trim() === '.')?.id
                      const selected = (folderId || defaultDotId) === f.id
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setFolderId(f.id)}
                          className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold transition-all cursor-pointer ${
                            selected ? 'text-white scale-[1.02]' : 'text-[#E8E8E8] hover:text-white'
                          }`}
                          style={{
                            backgroundColor: selected ? `${f.color}38` : '#0D0E11',
                            border: `${selected ? '2px' : '1.5px'} solid ${selected ? f.color : `${f.color}B3`}`,
                            boxShadow: selected ? `0 0 14px ${f.color}85` : `0 0 6px ${f.color}30`,
                          }}
                        >
                          <span>{f.name}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* 5. LOCAL E NAVEGAÇÃO (Compacta + Waze com confirmação explícita) */}
              <div className="chrome-card rounded-xl sm:rounded-2xl p-2 sm:p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#E8E8E8]">
                    <MapPin className="h-3 w-3 text-[#E8E8E8]" />
                    <span>Local e Navegação</span>
                  </label>
                  {location.trim() && locationConfirmed && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#E8E8E8]/50 bg-white/10 px-2 py-0.2 text-[10px] font-semibold text-[#F5F6F7]">
                      <Check className="h-2.5 w-2.5" /> Confirmado
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    placeholder="Endereço ou link de localização..."
                    value={location}
                    disabled={locationConfirmed}
                    onChange={(e) => {
                      setLocation(e.target.value)
                      setLocationConfirmed(false)
                    }}
                    className="chrome-input flex-1 min-w-0 h-8 sm:h-9 rounded-lg px-2.5 text-xs placeholder:text-[#858991] disabled:opacity-75"
                  />
                  {location.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setLocation('')
                        setLocationConfirmed(false)
                      }}
                      title="Limpar endereço"
                      aria-label="Limpar endereço"
                      className="chrome-btn-secondary flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg text-[#C0C0C0] hover:text-white cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-1.5">
                  {location.trim() && !locationConfirmed ? (
                    <button
                      type="button"
                      onClick={() => setLocationConfirmed(true)}
                      className="chrome-pill-active inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[10px] font-bold cursor-pointer"
                    >
                      <Check className="h-3 w-3" />
                      <span>Confirmar endereço</span>
                    </button>
                  ) : location.trim() && locationConfirmed ? (
                    <button
                      type="button"
                      onClick={() => setLocationConfirmed(false)}
                      className="chrome-btn-secondary inline-flex h-6 items-center gap-1 rounded-full px-2 text-[10px] font-semibold cursor-pointer"
                    >
                      <Pencil className="h-2.5 w-2.5" />
                      <span>Editar</span>
                    </button>
                  ) : (
                    <span className="text-[10px] text-[#858991] truncate">
                      Confirme para habilitar o Waze
                    </span>
                  )}

                  <button
                    type="button"
                    disabled={!location.trim() || !locationConfirmed}
                    onClick={() => {
                      const raw = location.trim()
                      if (!raw) return
                      const url = /^https?:\/\//i.test(raw)
                        ? raw
                        : `https://waze.com/ul?q=${encodeURIComponent(raw)}&navigate=yes`
                      window.open(url, '_blank', 'noopener,noreferrer')
                    }}
                    className="chrome-btn-secondary inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-[10px] font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Navigation className="h-3 w-3 text-[#F5F6F7]" />
                    <span>Abrir no Waze</span>
                  </button>
                </div>
              </div>

              {/* 5A-2. PESSOA RESPONSÁVEL + WHATSAPP (Compacto) */}
              <div className="chrome-card rounded-xl px-2.5 py-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#B8BBC1]">
                    Pessoa Responsável
                  </label>
                  <div className="flex items-center gap-1.5">
                    {isDeviceContactPickerSupported() && (
                      <button
                        type="button"
                        onClick={async () => {
                          const picked = await pickDeviceContact()
                          if (picked) {
                            if (picked.name) setContactName(picked.name)
                            if (picked.phone) setContactPhone(picked.phone)
                          }
                        }}
                        className="chrome-btn-secondary inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[10px] font-semibold text-[#E8E8E8] cursor-pointer"
                      >
                        <Phone className="h-2.5 w-2.5" />
                        <span>Contatos do celular</span>
                      </button>
                    )}
                    {contactPhone.trim() && buildWhatsAppUrl(contactPhone) && (
                      <a
                        href={buildWhatsAppUrl(contactPhone) || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-6 items-center gap-1 rounded-full border border-[#00FF88]/60 bg-[#00FF88]/15 px-2.5 text-[10px] font-bold text-[#00FF88] hover:bg-[#00FF88]/25"
                      >
                        <MessageCircle className="h-2.5 w-2.5" />
                        <span>WhatsApp</span>
                      </a>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Nome do contato"
                    className="chrome-input h-8 rounded-lg px-2.5 text-xs placeholder:text-[#858991]"
                  />
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="Telefone com DDD"
                    className="chrome-input h-8 rounded-lg px-2.5 text-xs tabular-nums placeholder:text-[#858991]"
                  />
                </div>
              </div>

              {/* 5B. REPETIR (Compacto em linha única quando Não repetir) */}
              <div className="chrome-card rounded-xl px-2.5 py-1.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#B8BBC1]">
                    Repetir
                  </label>
                  <select
                    value={recurrenceRule}
                    onChange={(e) => setRecurrenceRule(e.target.value)}
                    aria-label="Frequência de repetição"
                    className="chrome-input h-7 rounded-lg px-2 text-xs font-semibold text-[#F4F4F4] bg-[#0D0E11] cursor-pointer"
                  >
                    <option value="none" className="bg-[#0D0E11]">Não repetir</option>
                    <option value="daily" className="bg-[#0D0E11]">Diariamente</option>
                    <option value="weekly" className="bg-[#0D0E11]">Semanalmente</option>
                    <option value="monthly" className="bg-[#0D0E11]">Mensalmente</option>
                    <option value="yearly" className="bg-[#0D0E11]">Anualmente</option>
                    <option value="custom" className="bg-[#0D0E11]">Personalizado</option>
                  </select>
                </div>

                {recurrenceRule === 'custom' && (
                  <div className="space-y-2 pt-1 border-t border-white/10">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-[11px] text-[#B8BBC1] shrink-0">A cada</span>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={recurrenceInterval}
                        onChange={(e) => setRecurrenceInterval(e.target.value)}
                        className="chrome-input w-14 h-7 rounded-lg px-2 text-xs text-center tabular-nums"
                      />
                      <select
                        value={recurrenceUnit}
                        onChange={(e) =>
                          setRecurrenceUnit(e.target.value as 'daily' | 'weekly' | 'monthly' | 'yearly')
                        }
                        className="chrome-input flex-1 h-7 rounded-lg px-2 text-xs text-[#F4F4F4] bg-[#0D0E11]"
                      >
                        <option value="daily" className="bg-[#0D0E11]">dia(s)</option>
                        <option value="weekly" className="bg-[#0D0E11]">semana(s)</option>
                        <option value="monthly" className="bg-[#0D0E11]">mês(es)</option>
                        <option value="yearly" className="bg-[#0D0E11]">ano(s)</option>
                      </select>
                    </div>

                    {recurrenceUnit === 'weekly' && (
                      <div className="flex items-center justify-between gap-1">
                        {[
                          { d: 1, l: 'S' },
                          { d: 2, l: 'T' },
                          { d: 3, l: 'Q' },
                          { d: 4, l: 'Q' },
                          { d: 5, l: 'S' },
                          { d: 6, l: 'S' },
                          { d: 0, l: 'D' },
                        ].map(({ d, l }) => {
                          const active = recurrenceWeekdays.includes(d)
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() =>
                                setRecurrenceWeekdays((prev) =>
                                  prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]
                                )
                              }
                              className={`h-7 w-7 rounded-full text-[10px] font-bold cursor-pointer transition-all ${
                                active
                                  ? 'chrome-pill-active text-[#08090B]'
                                  : 'chrome-btn-secondary text-[#B8BBC1]'
                              }`}
                            >
                              {l}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}

                {recurrenceRule !== 'none' && (
                  <div className="space-y-1.5 pt-1 border-t border-white/10">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase text-[#858991]">Termina:</span>
                      {(['never', 'date', 'count'] as const).map((et) => (
                        <button
                          key={et}
                          type="button"
                          onClick={() => setRecurrenceEndType(et)}
                          className={`h-6 rounded-full px-2.5 text-[10px] font-semibold cursor-pointer ${
                            recurrenceEndType === et
                              ? 'chrome-pill-active text-[#08090B]'
                              : 'chrome-btn-secondary text-[#B8BBC1]'
                          }`}
                        >
                          {et === 'never' ? 'Nunca' : et === 'date' ? 'Em uma data' : 'Após X vezes'}
                        </button>
                      ))}
                    </div>

                    {recurrenceEndType === 'date' && (
                      <DatePicker
                        value={recurrenceEndDate}
                        onChange={setRecurrenceEndDate}
                        placeholder="Data final"
                        className="h-8"
                        ariaLabel="Data final da recorrência"
                      />
                    )}
                    {recurrenceEndType === 'count' && (
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-[11px] text-[#B8BBC1]">Total de ocorrências:</span>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={recurrenceCount}
                          onChange={(e) => setRecurrenceCount(e.target.value)}
                          className="chrome-input w-20 h-7 rounded-lg px-2 text-xs text-center tabular-nums"
                        />
                      </div>
                    )}

                    <p className="text-[10px] text-[#00E5FF] font-medium">
                      {(() => {
                        const unitLabel =
                          recurrenceRule === 'daily' || (recurrenceRule === 'custom' && recurrenceUnit === 'daily')
                            ? Number(recurrenceInterval) > 1 && recurrenceRule === 'custom'
                              ? `a cada ${recurrenceInterval} dias`
                              : 'todos os dias'
                            : recurrenceRule === 'weekly' || (recurrenceRule === 'custom' && recurrenceUnit === 'weekly')
                            ? Number(recurrenceInterval) > 1 && recurrenceRule === 'custom'
                              ? `a cada ${recurrenceInterval} semanas`
                              : 'toda semana'
                            : recurrenceRule === 'monthly' || (recurrenceRule === 'custom' && recurrenceUnit === 'monthly')
                            ? Number(recurrenceInterval) > 1 && recurrenceRule === 'custom'
                              ? `a cada ${recurrenceInterval} meses`
                              : 'todo mês'
                            : Number(recurrenceInterval) > 1 && recurrenceRule === 'custom'
                            ? `a cada ${recurrenceInterval} anos`
                            : 'todo ano'
                        const endLabel =
                          recurrenceEndType === 'date' && recurrenceEndDate
                            ? ` até ${recurrenceEndDate.split('-').reverse().join('/')}`
                            : recurrenceEndType === 'count'
                            ? ` por ${recurrenceCount || 1} ocorrências`
                            : ', sem data final'
                        return `Repete ${unitLabel}${endLabel}.`
                      })()}
                    </p>
                  </div>
                )}
              </div>

              {/* 6. OBSERVAÇÕES (Área ampliada para leitura e edição confortável) */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#B8BBC1] mb-1">
                  Observações
                </label>
                <textarea
                  placeholder="Informações adicionais, instruções, links ou detalhes..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                  className="chrome-input w-full min-h-[96px] sm:min-h-[112px] rounded-lg px-3 py-2 text-xs sm:text-sm placeholder:text-[#858991] resize-y overflow-y-auto leading-relaxed"
                />
              </div>

              {modalFormError && (
                <p className="rounded-lg border border-[#FF334F]/50 bg-[#FF334F]/15 px-3 py-1.5 text-xs font-medium text-[#F4F4F4]">
                  {modalFormError}
                </p>
              )}

              {/* 7. BOTÕES INFERIORES: CANCELAR + SALVAR (Sempre visíveis) */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false)
                    setConvertingListTaskId(null)
                    setModalFormError('')
                  }}
                  className="chrome-btn-secondary h-9 sm:h-10 rounded-full text-xs font-bold tracking-wide uppercase cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="chrome-pill-active h-9 sm:h-10 rounded-full text-xs font-extrabold tracking-wide uppercase disabled:opacity-60 cursor-pointer"
                >
                  {savingItem ? 'Salvando...' : 'Salvar'}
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
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#B8BBC1] mb-1">Nova data</label>
                  <DatePicker
                    required
                    value={duplicateDateTime.slice(0, 10)}
                    onChange={(val) => {
                      const t = duplicateDateTime.slice(11, 16) || '09:00'
                      setDuplicateDateTime(val ? `${val}T${t}` : '')
                    }}
                    ariaLabel="Nova data"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#B8BBC1] mb-1">Horário</label>
                  <TimePicker
                    value={duplicateDateTime.slice(11, 16) || '09:00'}
                    onChange={(val) => {
                      const d = duplicateDateTime.slice(0, 10) || new Date().toISOString().slice(0, 10)
                      setDuplicateDateTime(`${d}T${val || '09:00'}`)
                    }}
                    ariaLabel="Novo horário"
                  />
                </div>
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
      {recurringDeleteTarget && (
        <div
          className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          onClick={() => setRecurringDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="chrome-panel w-full max-w-sm rounded-2xl p-4 sm:p-5 text-[#F4F4F4] space-y-4"
          >
            <div>
              <h3 className="text-base font-extrabold text-[#F4F4F4]">Excluir evento recorrente</h3>
              <p className="text-xs text-[#B8BBC1] mt-1 truncate">{recurringDeleteTarget.item.title}</p>
            </div>
            <div className="space-y-2">
              {([
                { id: 'single', label: 'Excluir somente esta ocorrência' },
                { id: 'following', label: 'Excluir esta e as próximas' },
                { id: 'all', label: 'Excluir toda a série' },
              ] as const).map((opt) => (
                <label
                  key={opt.id}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold cursor-pointer border transition-all ${
                    recurringDeleteTarget.scope === opt.id
                      ? 'border-[#FF334F] bg-[#FF334F]/15 text-white'
                      : 'border-white/10 bg-[#0D0E11] text-[#B8BBC1]'
                  }`}
                >
                  <input
                    type="radio"
                    name="recurringDeleteScope"
                    checked={recurringDeleteTarget.scope === opt.id}
                    onChange={() =>
                      setRecurringDeleteTarget((prev) => (prev ? { ...prev, scope: opt.id } : null))
                    }
                    className="accent-[#FF334F]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setRecurringDeleteTarget(null)}
                className="chrome-btn-secondary h-9 rounded-full text-xs font-bold uppercase cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={processingRecurrenceAction}
                onClick={handleConfirmRecurringDelete}
                className="h-9 rounded-full bg-[#FF334F] text-white text-xs font-extrabold uppercase disabled:opacity-50 cursor-pointer"
              >
                {processingRecurrenceAction ? 'Excluindo...' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {recurringEditPending && (
        <div
          className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          onClick={() => setRecurringEditPending(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="chrome-panel w-full max-w-sm rounded-2xl p-4 sm:p-5 text-[#F4F4F4] space-y-4"
          >
            <div>
              <h3 className="text-base font-extrabold text-[#F4F4F4]">Editar evento recorrente</h3>
              <p className="text-xs text-[#B8BBC1] mt-1 truncate">{recurringEditPending.item.title}</p>
            </div>
            <div className="space-y-2">
              {([
                { id: 'single', label: 'Somente esta ocorrência' },
                { id: 'following', label: 'Esta e as próximas' },
                { id: 'all', label: 'Toda a série' },
              ] as const).map((opt) => (
                <label
                  key={opt.id}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold cursor-pointer border transition-all ${
                    recurringEditPending.scope === opt.id
                      ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-white'
                      : 'border-white/10 bg-[#0D0E11] text-[#B8BBC1]'
                  }`}
                >
                  <input
                    type="radio"
                    name="recurringEditScope"
                    checked={recurringEditPending.scope === opt.id}
                    onChange={() =>
                      setRecurringEditPending((prev) => (prev ? { ...prev, scope: opt.id } : null))
                    }
                    className="accent-[#00E5FF]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setRecurringEditPending(null)}
                className="chrome-btn-secondary h-9 rounded-full text-xs font-bold uppercase cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={processingRecurrenceAction}
                onClick={handleConfirmRecurringEdit}
                className="chrome-pill-active h-9 rounded-full text-xs font-extrabold uppercase text-[#08090B] disabled:opacity-50 cursor-pointer"
              >
                {processingRecurrenceAction ? 'Salvando...' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {touchDragGhost && (
        <div
          className="fixed z-[9999] pointer-events-none rounded-full px-3 py-1.5 text-xs font-bold text-[#F4F4F4] shadow-2xl"
          style={{
            left: touchDragGhost.x,
            top: touchDragGhost.y - 28,
            transform: 'translate(-50%, -50%) scale(1.06)',
            backgroundColor: '#08090B',
            border: `1.5px solid ${touchDragGhost.color}`,
            boxShadow: `0 12px 28px rgba(0,0,0,0.9), 0 0 14px ${touchDragGhost.color}80`,
          }}
        >
          {touchDragGhost.item.title}
        </div>
      )}
      </div>
    </div>
  )
}
