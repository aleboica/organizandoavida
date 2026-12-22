import { useEffect, useMemo, useRef, useState } from 'react'
import { History } from 'lucide-react'
import type { AgendaItem, Folder } from '../types/database'

export interface TitleSuggestion {
  key: string
  title: string
  folderId: string | null
  folderName: string | null
  folderColor: string | null
  count: number
  lastUsedAt: number
}

function normalizeForMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
}

export function buildTitleSuggestions(items: AgendaItem[], folders: Folder[]): TitleSuggestion[] {
  const folderMap = new Map(folders.map((f) => [f.id, f]))
  const buckets = new Map<
    string,
    {
      variants: Map<string, number>
      folderId: string | null
      count: number
      lastUsedAt: number
    }
  >()

  for (const item of items) {
    const rawTitle = (item.title || '').trim().replace(/\s+/g, ' ')
    if (!rawTitle) continue
    const normTitle = normalizeForMatch(rawTitle)
    const folderId = item.folder_id && folderMap.has(item.folder_id) ? item.folder_id : null
    const bucketKey = `${normTitle}::${folderId || 'none'}`
    const ts = item.start_at ? new Date(item.start_at).getTime() : 0
    const safeTs = Number.isNaN(ts) ? 0 : ts

    const existing = buckets.get(bucketKey)
    if (existing) {
      existing.count += 1
      if (safeTs > existing.lastUsedAt) existing.lastUsedAt = safeTs
      existing.variants.set(rawTitle, (existing.variants.get(rawTitle) || 0) + 1)
    } else {
      const variants = new Map<string, number>()
      variants.set(rawTitle, 1)
      buckets.set(bucketKey, {
        variants,
        folderId,
        count: 1,
        lastUsedAt: safeTs,
      })
    }
  }

  const list: TitleSuggestion[] = []
  for (const [key, b] of buckets.entries()) {
    let bestTitle = ''
    let bestCount = -1
    for (const [variant, vCount] of b.variants.entries()) {
      if (vCount > bestCount) {
        bestCount = vCount
        bestTitle = variant
      }
    }
    const folder = b.folderId ? folderMap.get(b.folderId) : undefined
    list.push({
      key,
      title: bestTitle,
      folderId: b.folderId,
      folderName: folder?.name || null,
      folderColor: folder?.color || null,
      count: b.count,
      lastUsedAt: b.lastUsedAt,
    })
  }

  return list.sort((a, b) => b.count - a.count || b.lastUsedAt - a.lastUsedAt)
}

export function TitleAutocompleteInput({
  value,
  onChange,
  onSelectSuggestion,
  items,
  folders,
  placeholder = 'Nome do compromisso ou tarefa',
  required = true,
  className = '',
}: {
  value: string
  onChange: (nextValue: string) => void
  onSelectSuggestion: (suggestion: TitleSuggestion) => void
  items: AgendaItem[]
  folders: Folder[]
  placeholder?: string
  required?: boolean
  className?: string
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const allSuggestions = useMemo(() => buildTitleSuggestions(items, folders), [items, folders])

  const filteredSuggestions = useMemo(() => {
    const query = normalizeForMatch(value)
    if (query.length < 1) return []
    const matched = allSuggestions.filter((s) => {
      const norm = normalizeForMatch(s.title)
      return norm.includes(query)
    })
    return matched.slice(0, 6)
  }, [allSuggestions, value])

  useEffect(() => {
    setHighlightedIndex(0)
  }, [value])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  function pickSuggestion(suggestion: TitleSuggestion) {
    onSelectSuggestion(suggestion)
    setIsOpen(false)
    inputRef.current?.focus()
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!isOpen || filteredSuggestions.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedIndex((prev) => (prev + 1) % filteredSuggestions.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedIndex((prev) =>
        prev === 0 ? filteredSuggestions.length - 1 : prev - 1
      )
    } else if (e.key === 'Enter') {
      const selected = filteredSuggestions[highlightedIndex]
      if (selected) {
        e.preventDefault()
        pickSuggestion(selected)
      }
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setIsOpen(false)
    }
  }

  const showDropdown = isOpen && filteredSuggestions.length > 0

  return (
    <div ref={containerRef} className="relative">
      <input
        ref={inputRef}
        type="text"
        required={required}
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onFocus={() => {
          if (value.trim().length >= 1) setIsOpen(true)
        }}
        onChange={(e) => {
          onChange(e.target.value)
          setIsOpen(e.target.value.trim().length >= 1)
        }}
        onKeyDown={handleKeyDown}
        className={className}
      />

      {showDropdown && (
        <div
          role="listbox"
          aria-label="Sugestões de títulos"
          className="absolute left-0 right-0 top-full mt-1.5 z-50 overflow-hidden rounded-xl bg-[#0D0E11]/95 backdrop-blur-md border border-[#D4D8DF]/35 shadow-[0_18px_40px_-8px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,255,255,0.16)] max-h-60 overflow-y-auto"
        >
          {filteredSuggestions.map((s, idx) => {
            const isHighlighted = idx === highlightedIndex
            const chipColor = s.folderColor || '#C0C0C0'
            return (
              <button
                key={s.key}
                type="button"
                role="option"
                aria-selected={isHighlighted}
                onMouseDown={(e) => {
                  e.preventDefault()
                  pickSuggestion(s)
                }}
                onMouseEnter={() => setHighlightedIndex(idx)}
                className={`w-full min-h-[44px] flex items-center justify-between gap-2.5 px-3 py-2 text-left transition-colors cursor-pointer border-b border-white/[0.06] last:border-b-0 ${
                  isHighlighted ? 'bg-white/[0.11]' : 'hover:bg-white/[0.06]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <History className="h-3.5 w-3.5 text-[#8E95A3] shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold text-[#F5F6F7] truncate">
                    {s.title}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {s.folderName && (
                    <span
                      className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor: `${chipColor}22`,
                        color: chipColor,
                        border: `1px solid ${chipColor}66`,
                      }}
                    >
                      {s.folderName}
                    </span>
                  )}
                  <span className="text-[10px] font-bold text-[#8E95A3] tabular-nums">
                    {s.count}x
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
