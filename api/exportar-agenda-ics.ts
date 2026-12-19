import { neon } from '@neondatabase/serverless'

function formatIcsDateUtc(iso: string, allDay: boolean): string {
  const d = new Date(iso)
  if (allDay) {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}${m}${day}`
  }
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    return res.status(405).send('Method Not Allowed')
  }

  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    return res.status(500).send('DATABASE_URL not configured')
  }

  const expectedToken = process.env.HUB_ICS_TOKEN || 'hub-familiar-sync-2026'
  const token = String(req.query?.token || '')
  const userId = String(req.query?.userId || process.env.GOOGLE_SYNC_USER_ID || '')

  if (!token || token !== expectedToken || !userId) {
    return res.status(401).send('Unauthorized')
  }

  try {
    const sql = neon(databaseUrl)
    const rows = await sql`
      SELECT id, title, description, location, start_at, end_at, all_day, recurrence_rule, google_event_id
      FROM public.agenda_items
      WHERE user_id = ${userId}
        AND COALESCE(source_type, 'manual') <> 'list'
        AND is_completed = false
        AND google_event_id IS NULL
      ORDER BY start_at ASC
    `

    const lines: string[] = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Hub Familiar//Agenda//PT-BR',
      'CALSCALE:GREGORIAN',
      'X-WR-CALNAME:Hub Familiar',
      'X-WR-TIMEZONE:America/Sao_Paulo',
    ]

    for (const r of rows) {
      const uid = `${r.id}@hub-familiar.app`
      const allDay = Boolean(r.all_day)
      const dtStart = formatIcsDateUtc(r.start_at, allDay)
      const dtEnd = r.end_at
        ? formatIcsDateUtc(r.end_at, allDay)
        : formatIcsDateUtc(new Date(new Date(r.start_at).getTime() + 3600000).toISOString(), allDay)

      lines.push('BEGIN:VEVENT')
      lines.push(`UID:${uid}`)
      lines.push(`DTSTAMP:${formatIcsDateUtc(new Date().toISOString(), false)}`)
      if (allDay) {
        lines.push(`DTSTART;VALUE=DATE:${dtStart}`)
      } else {
        lines.push(`DTSTART:${dtStart}`)
        lines.push(`DTEND:${dtEnd}`)
      }
      lines.push(`SUMMARY:${escapeIcsText(String(r.title || 'Compromisso'))}`)
      if (r.description) lines.push(`DESCRIPTION:${escapeIcsText(String(r.description))}`)
      if (r.location) lines.push(`LOCATION:${escapeIcsText(String(r.location))}`)
      if (r.recurrence_rule && r.recurrence_rule !== 'none') {
        const map: Record<string, string> = {
          daily: 'DAILY',
          weekly: 'WEEKLY',
          monthly: 'MONTHLY',
          yearly: 'YEARLY',
        }
        const freq = map[String(r.recurrence_rule)]
        if (freq) lines.push(`RRULE:FREQ=${freq}`)
      }
      lines.push('END:VEVENT')
    }

    lines.push('END:VCALENDAR')

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
    res.setHeader('Content-Disposition', 'inline; filename="hub-familiar.ics"')
    res.setHeader('Cache-Control', 'no-cache, max-age=300')
    return res.status(200).send(lines.join('\r\n'))
  } catch (err) {
    console.error('exportar-agenda-ics error:', err)
    return res.status(500).send('Internal Server Error')
  }
}
