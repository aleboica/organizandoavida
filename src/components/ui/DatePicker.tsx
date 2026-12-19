import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react'

interface DatePickerProps {
  value: string // YYYY-MM-DD or ''
  onChange: (value: string) => void
  required?: boolean
  disabled?: boolean
  placeholder?: string
  className?: string
  ariaLabel?: string
}

const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
const MONTHS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

function isoToDisplay(iso: string): string {
  if (!iso || iso.length < 10) return ''
  const [y, m, d] = iso.slice(0, 10).split('-')
  if (!y || !m || !d) return ''
  return `${d}/${m}/${y}`
}

function displayToIso(display: string): string | null {
  const clean = display.trim()
  if (!clean) return ''
  const match = clean.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!match) return null
  const [, dd, mm, yyyy] = match
  const d = Number(dd)
  const m = Number(mm)
  const y = Number(yyyy)
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return null
  const test = new Date(y, m - 1, d)
  if (test.getFullYear() !== y || test.getMonth() !== m - 1 || test.getDate() !== d) return null
  return `${yyyy}-${mm}-${dd}`
}

function todayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function DatePicker({
  value,
  onChange,
  required,
  disabled,
  placeholder = 'DD/MM/AAAA',
  className = '',
  ariaLabel = 'Selecionar data',
}: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(() => isoToDisplay(value))
  const triggerRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number; isMobile: boolean }>({
    top: 0,
    left: 0,
    isMobile: false,
  })

  const initialDate = value && value.length >= 10 ? new Date(value.slice(0, 10) + 'T12:00:00') : new Date()
  const [viewYear, setViewYear] = useState(initialDate.getFullYear())
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth())

  useEffect(() => {
    setText(isoToDisplay(value))
    if (value && value.length >= 10) {
      const d = new Date(value.slice(0, 10) + 'T12:00:00')
      if (!isNaN(d.getTime())) {
        setViewYear(d.getFullYear())
        setViewMonth(d.getMonth())
      }
    }
  }, [value])

  function openPopover() {
    if (disabled) return
    const isMobile = window.innerWidth < 640
    if (!isMobile && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      const popW = 296
      const popH = 340
      let left = rect.left
      if (left + popW > window.innerWidth - 12) left = window.innerWidth - popW - 12
      if (left < 12) left = 12
      let top = rect.bottom + 6
      if (top + popH > window.innerHeight - 12) {
        top = Math.max(12, rect.top - popH - 6)
      }
      setPos({ top, left, isMobile: false })
    } else {
      setPos({ top: 0, left: 0, isMobile: true })
    }
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('keydown', handleKey)
    document.addEventListener('mousedown', handleOutside)
    return () => {
      document.removeEventListener('keydown', handleKey)
      document.removeEventListener('mousedown', handleOutside)
    }
  }, [open])

  function handleTextChange(raw: string) {
    // Allow digits and slashes, auto-insert slashes
    const digits = raw.replace(/\D/g, '').slice(0, 8)
    let formatted = digits
    if (digits.length > 4) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
    } else if (digits.length > 2) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`
    }
    setText(formatted)
    if (formatted === '') {
      onChange('')
      return
    }
    const iso = displayToIso(formatted)
    if (iso !== null) {
      onChange(iso)
    }
  }

  function handleSelectDay(day: number) {
    const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    onChange(iso)
    setOpen(false)
  }

  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay()
  const leadingBlanks = (firstDayOfMonth + 6) % 7 // Monday = 0
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const today = todayIso()
  const selectedIso = value ? value.slice(0, 10) : ''

  const years: number[] = []
  for (let y = viewYear - 10; y <= viewYear + 10; y++) years.push(y)

  const calendarContent = (
    <div
      ref={popoverRef}
      style={
        pos.isMobile
          ? undefined
          : { position: 'fixed', top: pos.top, left: pos.left, zIndex: 9999 }
      }
      className={`chrome-panel w-[296px] max-w-[calc(100vw-24px)] rounded-2xl p-3.5 text-[#F4F4F4] shadow-2xl ${
        pos.isMobile ? 'relative z-10' : ''
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-1 mb-3">
        <button
          type="button"
          onClick={prevMonth}
          aria-label="Mês anterior"
          className="chrome-btn-secondary flex h-8 w-8 items-center justify-center rounded-lg text-[#E8E8E8] cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-1.5">
          <select
            value={viewMonth}
            onChange={(e) => setViewMonth(Number(e.target.value))}
            aria-label="Mês"
            className="chrome-input h-8 rounded-lg px-2 text-xs font-bold text-[#F4F4F4] bg-[#0D0E11] cursor-pointer"
          >
            {MONTHS.map((m, i) => (
              <option key={m} value={i} className="bg-[#0D0E11] text-[#F4F4F4]">
                {m}
              </option>
            ))}
          </select>
          <select
            value={viewYear}
            onChange={(e) => setViewYear(Number(e.target.value))}
            aria-label="Ano"
            className="chrome-input h-8 rounded-lg px-2 text-xs font-bold tabular-nums text-[#F4F4F4] bg-[#0D0E11] cursor-pointer"
          >
            {years.map((y) => (
              <option key={y} value={y} className="bg-[#0D0E11] text-[#F4F4F4]">
                {y}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={nextMonth}
          aria-label="Próximo mês"
          className="chrome-btn-secondary flex h-8 w-8 items-center justify-center rounded-lg text-[#E8E8E8] cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 mb-1.5 text-center">
        {WEEKDAYS.map((w) => (
          <span key={w} className="text-[10px] font-bold uppercase tracking-wider text-[#858991]">
            {w}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: leadingBlanks }).map((_, idx) => (
          <span key={`blank-${idx}`} className="h-8 w-8" />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
          const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
          const isSelected = iso === selectedIso
          const isToday = iso === today
          return (
            <button
              key={day}
              type="button"
              onClick={() => handleSelectDay(day)}
              className={`flex h-8 w-full items-center justify-center rounded-lg text-xs font-semibold tabular-nums transition-all cursor-pointer ${
                isSelected
                  ? 'chrome-pill-active text-[#08090B] font-extrabold'
                  : isToday
                  ? 'border border-[#00E5FF] bg-[#00E5FF]/15 text-[#F4F4F4] font-bold'
                  : 'text-[#E8E8E8] hover:bg-white/10'
              }`}
            >
              {day}
            </button>
          )
        })}
      </div>

      <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            onChange(today)
            setOpen(false)
          }}
          className="chrome-btn-secondary h-7 rounded-lg px-2.5 text-[11px] font-semibold text-[#00E5FF] cursor-pointer"
        >
          Hoje
        </button>
        <div className="flex items-center gap-1.5">
          {!required && value && (
            <button
              type="button"
              onClick={() => {
                onChange('')
                setOpen(false)
              }}
              className="chrome-btn-secondary h-7 rounded-lg px-2.5 text-[11px] font-medium text-[#B8BBC1] cursor-pointer"
            >
              Limpar
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="chrome-btn-secondary flex h-7 w-7 items-center justify-center rounded-lg text-[#B8BBC1] cursor-pointer"
            aria-label="Fechar calendário"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div ref={triggerRef} className="relative flex items-center w-full">
      <input
        type="text"
        inputMode="numeric"
        required={required}
        disabled={disabled}
        value={text}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onChange={(e) => handleTextChange(e.target.value)}
        onBlur={() => {
          if (text && displayToIso(text) === null) {
            setText(isoToDisplay(value))
          }
        }}
        className={`chrome-input w-full h-9 rounded-lg pl-2.5 pr-8 text-xs tabular-nums text-[#F4F4F4] placeholder:text-[#858991] disabled:opacity-40 disabled:cursor-not-allowed ${className}`}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={openPopover}
        title="Abrir calendário"
        aria-label="Abrir calendário"
        className="absolute right-1.5 flex h-6 w-6 items-center justify-center rounded text-[#E8E8E8] hover:text-white disabled:opacity-35 cursor-pointer"
      >
        <Calendar className="h-3.5 w-3.5" />
      </button>

      {open &&
        createPortal(
          pos.isMobile ? (
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
              onClick={() => setOpen(false)}
            >
              {calendarContent}
            </div>
          ) : (
            calendarContent
          ),
          document.body
        )}
    </div>
  )
}
