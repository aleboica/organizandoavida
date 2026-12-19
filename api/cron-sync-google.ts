import { neon } from '@neondatabase/serverless'

interface ParsedIcsEvent {
  uid: string
  title: string
  description: string | null
  start_at: string
  end_at: string | null
  all_day: boolean
}

function parseIcsDate(raw: string): { iso: string; allDay: boolean } | null {
  const clean = raw.trim()
  if (/^\d{8}$/.test(clean)) {
    const y = clean.slice(0, 4)
    const m = clean.slice(4, 6)
    const d = clean.slice(6, 8)
    return { iso: new Date(`${y}-${m}-${d}T09:00:00-03:00`).toISOString(), allDay: true }
  }
  const match = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/)
  if (match) {
    const [, y, m, d, hh, mm, ss, z] = match
    const date = new Date(`${y}-${m}-${d}T${hh}:${mm}:${ss}${z || '-03:00'}`)
    if (!isNaN(date.getTime())) return { iso: date.toISOString(), allDay: false }
  }
  return null
}

function parseIcsFutureEvents(icsText: string): ParsedIcsEvent[] {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '')
  const blocks = unfolded.split('BEGIN:VEVENT').slice(1)
  const events: ParsedIcsEvent[] = []
  const nowBr = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }))
  const todayStart = new Date(nowBr.getFullYear(), nowBr.getMonth(), nowBr.getDate(), 0, 0, 0, 0)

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

export default async function handler(_req: any, res: any) {
  const databaseUrl = process.env.DATABASE_URL
  const icsUrl = process.env.GOOGLE_ICAL_URL
  const userId = process.env.GOOGLE_SYNC_USER_ID || '24748b5e-2260-4086-a61d-3a4b934ee824'

  if (!databaseUrl || !icsUrl) {
    return res.status(200).json({
      ok: false,
      message: 'Configure GOOGLE_ICAL_URL na Vercel para ativar o sync diário automático.',
    })
  }

  try {
    const response = await fetch(icsUrl)
    if (!response.ok) {
      return res.status(502).json({ ok: false, error: 'Falha ao buscar feed iCal do Google.' })
    }
    const text = await response.text()
    const futureEvents = parseIcsFutureEvents(text)

    const sql = neon(databaseUrl)
    const existingRows = await sql`
      SELECT google_event_id, title, start_at FROM public.agenda_items WHERE user_id = ${userId}
    `
    const existingGoogleIds = new Set(existingRows.map((r) => r.google_event_id).filter(Boolean))
    const existingTitleDates = new Set(
      existingRows.map((r) => `${String(r.title).trim().toLowerCase()}|${String(r.start_at).slice(0, 10)}`)
    )

    const [diaADiaFolder] = await sql`
      SELECT id FROM public.folders
      WHERE user_id = ${userId} AND LOWER(TRIM(name)) = 'dia a dia'
      LIMIT 1
    `
    const defaultFolderId = diaADiaFolder?.id || null

    let inserted = 0
    for (const ev of futureEvents) {
      const key = `${ev.title.trim().toLowerCase()}|${ev.start_at.slice(0, 10)}`
      if (existingGoogleIds.has(ev.uid) || existingTitleDates.has(key)) continue
      await sql`
        INSERT INTO public.agenda_items (
          user_id, folder_id, title, description, start_at, end_at, all_day, google_event_id, source_type
        ) VALUES (
          ${userId}, ${defaultFolderId}, ${ev.title}, ${ev.description}, ${ev.start_at}, ${ev.end_at},
          ${ev.all_day}, ${ev.uid}, 'manual'
        )
      `
      existingGoogleIds.add(ev.uid)
      existingTitleDates.add(key)
      inserted++
    }

    return res.status(200).json({ ok: true, checked: futureEvents.length, inserted })
  } catch (err) {
    console.error('cron-sync-google error:', err)
    return res.status(500).json({ ok: false, error: 'Erro interno ao sincronizar.' })
  }
}
