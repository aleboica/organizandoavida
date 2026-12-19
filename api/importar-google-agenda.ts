export interface ParsedIcsEvent {
  uid: string
  title: string
  description: string | null
  start_at: string
  end_at: string | null
  all_day: boolean
}

function parseIcsDate(raw: string): { iso: string; allDay: boolean } | null {
  const clean = raw.trim()
  // YYYYMMDD (All day)
  if (/^\d{8}$/.test(clean)) {
    const y = clean.slice(0, 4)
    const m = clean.slice(4, 6)
    const d = clean.slice(6, 8)
    return { iso: new Date(`${y}-${m}-${d}T09:00:00`).toISOString(), allDay: true }
  }
  // YYYYMMDDTHHMMSSZ or YYYYMMDDTHHMMSS
  const match = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/)
  if (match) {
    const [, y, m, d, hh, mm, ss, z] = match
    const isoStr = `${y}-${m}-${d}T${hh}:${mm}:${ss}${z || ''}`
    const date = new Date(isoStr)
    if (!isNaN(date.getTime())) {
      return { iso: date.toISOString(), allDay: false }
    }
  }
  return null
}

export function parseIcsText(icsText: string): ParsedIcsEvent[] {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '')
  const blocks = unfolded.split('BEGIN:VEVENT').slice(1)
  const events: ParsedIcsEvent[] = []

  for (const block of blocks) {
    const endIdx = block.indexOf('END:VEVENT')
    const content = endIdx >= 0 ? block.slice(0, endIdx) : block
    const lines = content.split(/\r?\n/)

    let uid = ''
    let title = ''
    let description: string | null = null
    let startRaw = ''
    let endRaw = ''
    let status = ''

    for (const line of lines) {
      if (line.startsWith('UID:')) uid = line.slice(4).trim()
      else if (line.startsWith('SUMMARY:')) title = line.slice(8).trim()
      else if (line.startsWith('STATUS:')) status = line.slice(7).trim()
      else if (line.startsWith('DESCRIPTION:')) {
        description = line.slice(12).replace(/\\n/g, '\n').trim() || null
      } else if (line.startsWith('DTSTART')) {
        const idx = line.indexOf(':')
        if (idx >= 0) startRaw = line.slice(idx + 1).trim()
      } else if (line.startsWith('DTEND')) {
        const idx = line.indexOf(':')
        if (idx >= 0) endRaw = line.slice(idx + 1).trim()
      }
    }

    if (status === 'CANCELLED') continue
    const parsedStart = parseIcsDate(startRaw)
    if (!title || !parsedStart) continue
    // Somente eventos a partir da data vigente (America/Sao_Paulo)
    const nowBr = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }))
    const todayStart = new Date(nowBr.getFullYear(), nowBr.getMonth(), nowBr.getDate(), 0, 0, 0, 0)
    if (new Date(parsedStart.iso) < todayStart) continue
    const parsedEnd = endRaw ? parseIcsDate(endRaw) : null

    events.push({
      uid: uid || `${title}-${parsedStart.iso}`,
      title,
      description,
      start_at: parsedStart.iso,
      end_at: parsedEnd ? parsedEnd.iso : null,
      all_day: parsedStart.allDay,
    })
  }

  return events
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' })
  }

  try {
    const { icsUrl } = req.body || {}
    if (!icsUrl || typeof icsUrl !== 'string' || !icsUrl.startsWith('http')) {
      return res.status(400).json({ error: 'Informe uma URL iCal (.ics) válida.' })
    }

    const response = await fetch(icsUrl)
    if (!response.ok) {
      return res.status(400).json({ error: 'Não foi possível acessar o link do Google Agenda.' })
    }

    const text = await response.text()
    const events = parseIcsText(text)
    return res.status(200).json({ events })
  } catch (err) {
    console.error('Erro ao importar Google Agenda:', err)
    return res.status(500).json({ error: 'Erro interno ao importar Google Agenda.' })
  }
}
