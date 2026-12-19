import type { AgendaItem } from '../types/database'

export type AgendaItemWithContact = AgendaItem & {
  contact_name?: string | null
  contact_phone?: string | null
}

/**
 * Normaliza telefone brasileiro (ou internacional) e gera link oficial https://wa.me/
 * Nunca envia mensagens automaticamente.
 */
export function buildWhatsAppUrl(phone: string): string | null {
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 8) return null
  const normalized =
    digits.length === 10 || digits.length === 11
      ? `55${digits}`
      : digits
  return `https://wa.me/${normalized}`
}

/**
 * Tenta abrir o seletor nativo de contatos do dispositivo (Web Contact Picker API),
 * mediante autorização explícita do usuário. Retorna null se não suportado.
 */
export function isDeviceContactPickerSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'contacts' in navigator &&
    typeof (navigator as Navigator & { contacts?: { select?: unknown } }).contacts?.select === 'function'
  )
}

export async function pickDeviceContact(): Promise<{ name: string; phone: string } | null> {
  if (!isDeviceContactPickerSupported()) return null
  try {
    const nav = navigator as Navigator & {
      contacts: {
        select: (props: string[], opts?: { multiple?: boolean }) => Promise<Array<{ name?: string[]; tel?: string[] }>>
      }
    }
    const selected = await nav.contacts.select(['name', 'tel'], { multiple: false })
    const first = selected?.[0]
    if (!first) return null
    return {
      name: (first.name?.[0] || '').trim(),
      phone: (first.tel?.[0] || '').trim(),
    }
  } catch {
    return null
  }
}

function normalizeText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

/**
 * Busca compromissos semelhantes nos registros anteriores do próprio usuário.
 * Prioriza correspondência exata de título e retorna versões distintas (ex: endereços/contatos diferentes).
 */
export function findSimilarEvents(
  rawQuery: string,
  items: AgendaItemWithContact[]
): AgendaItemWithContact[] {
  const q = normalizeText(rawQuery)
  if (q.length < 2) return []

  const tokens = q.split(/\s+/).filter((t) => t.length >= 2)

  const scored: Array<{ item: AgendaItemWithContact; score: number }> = []

  for (const item of items) {
    if (item.source_type === 'list') continue
    const hasUsefulData = Boolean(
      item.location?.trim() ||
        item.contact_name?.trim() ||
        item.contact_phone?.trim() ||
        item.description?.trim() ||
        item.folder_id
    )
    if (!hasUsefulData) continue

    const titleNorm = normalizeText(item.title || '')
    const locNorm = normalizeText(item.location || '')
    const contactNorm = normalizeText(item.contact_name || '')
    const combined = `${titleNorm} ${locNorm} ${contactNorm}`

    let score = 0
    if (titleNorm === q) {
      score = 100
    } else if (titleNorm.startsWith(q)) {
      score = 80
    } else if (titleNorm.includes(q)) {
      score = 65
    } else if (contactNorm && contactNorm.includes(q)) {
      score = 55
    } else if (tokens.length > 0 && tokens.every((t) => combined.includes(t))) {
      score = 45
    }

    if (score > 0) {
      scored.push({ item, score })
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return new Date(b.item.start_at).getTime() - new Date(a.item.start_at).getTime()
  })

  // Deduplica combinações estáveis idênticas, preservando variações (ex: clínicas/endereços diferentes)
  const seen = new Set<string>()
  const unique: AgendaItemWithContact[] = []
  for (const { item } of scored) {
    const fp = [
      normalizeText(item.title || ''),
      normalizeText(item.location || ''),
      normalizeText(item.contact_name || ''),
      (item.contact_phone || '').replace(/\D/g, ''),
      item.folder_id || '',
    ].join('|')
    if (seen.has(fp)) continue
    seen.add(fp)
    unique.push(item)
    if (unique.length >= 5) break
  }

  return unique
}
