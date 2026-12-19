import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Clock, X } from 'lucide-react'

interface TimePickerProps {
  value: string // HH:MM or ''
  onChange: (value: string) => void
  required?: boolean
  disabled?: boolean
  placeholder?: string
  className?: string
  ariaLabel?: string
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'))

function isValidTime(val: string): boolean {
  const m = val.match(/^(\d{2}):(\d{2})$/)
  if (!m) return false
  const hh = Number(m[1])
  const mm = Number(m[2])
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59
}

export function TimePicker({
  value,
  onChange,
  required,
  disabled,
  placeholder = 'HH:MM',
  className = '',
  ariaLabel = 'Selecionar horário',
}: TimePickerProps) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(value || '')
  const triggerRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number; isMobile: boolean }>({
    top: 0,
    left: 0,
    isMobile: false,
  })

  const [selHour, setSelHour] = useState(() => (value && isValidTime(value) ? value.slice(0, 2) : '09'))
  const [selMin, setSelMin] = useState(() => (value && isValidTime(value) ? value.slice(3, 5) : '00'))

  useEffect(() => {
    setText(value || '')
    if (value && isValidTime(value)) {
      setSelHour(value.slice(0, 2))
      setSelMin(value.slice(3, 5))
    }
  }, [value])

  function openPopover() {
    if (disabled) return
    const isMobile = window.innerWidth < 640
    if (!isMobile && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      const popW = 240
      const popH = 290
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
    const digits = raw.replace(/\D/g, '').slice(0, 4)
    const formatted = digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits
    setText(formatted)
    if (formatted === '') {
      onChange('')
      return
    }
    if (isValidTime(formatted)) {
      onChange(formatted)
    }
  }

  function applySelection(h: string, m: string) {
    setSelHour(h)
    setSelMin(m)
    onChange(`${h}:${m}`)
  }

  const timeContent = (
    <div
      ref={popoverRef}
      style={
        pos.isMobile
          ? undefined
          : { position: 'fixed', top: pos.top, left: pos.left, zIndex: 9999 }
      }
      className={`chrome-panel w-[240px] max-w-[calc(100vw-24px)] rounded-2xl p-3.5 text-[#F4F4F4] shadow-2xl ${
        pos.isMobile ? 'relative z-10' : ''
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between mb-2.5">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#B8BBC1]">
          Horário (24h)
        </span>
        <span className="text-sm font-extrabold tabular-nums text-[#F4F4F4]">
          {selHour}:{selMin}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase text-[#858991] mb-1 text-center">Hora</p>
          <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
            {HOURS.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => applySelection(h, selMin)}
                className={`w-full h-7 rounded-lg text-xs font-semibold tabular-nums cursor-pointer transition-all ${
                  selHour === h
                    ? 'chrome-pill-active text-[#08090B] font-extrabold'
                    : 'text-[#E8E8E8] hover:bg-white/10'
                }`}
              >
                {h}h
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase text-[#858991] mb-1 text-center">Minuto</p>
          <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
            {MINUTES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => applySelection(selHour, m)}
                className={`w-full h-7 rounded-lg text-xs font-semibold tabular-nums cursor-pointer transition-all ${
                  selMin === m
                    ? 'chrome-pill-active text-[#08090B] font-extrabold'
                    : 'text-[#E8E8E8] hover:bg-white/10'
                }`}
              >
                :{m}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
        {!required && value ? (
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
        ) : (
          <span />
        )}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="chrome-pill-active h-7 rounded-lg px-3 text-[11px] font-bold text-[#08090B] cursor-pointer"
          >
            Confirmar
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="chrome-btn-secondary flex h-7 w-7 items-center justify-center rounded-lg text-[#B8BBC1] cursor-pointer"
            aria-label="Fechar relógio"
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
          if (text && !isValidTime(text)) {
            setText(value || '')
          }
        }}
        className={`chrome-input w-full h-9 rounded-lg pl-2.5 pr-8 text-xs tabular-nums text-[#F4F4F4] placeholder:text-[#858991] disabled:opacity-40 disabled:cursor-not-allowed ${className}`}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={openPopover}
        title="Abrir relógio"
        aria-label="Abrir relógio"
        className="absolute right-1.5 flex h-6 w-6 items-center justify-center rounded text-[#E8E8E8] hover:text-white disabled:opacity-35 cursor-pointer"
      >
        <Clock className="h-3.5 w-3.5" />
      </button>

      {open &&
        createPortal(
          pos.isMobile ? (
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
              onClick={() => setOpen(false)}
            >
              {timeContent}
            </div>
          ) : (
            timeContent
          ),
          document.body
        )}
    </div>
  )
}
