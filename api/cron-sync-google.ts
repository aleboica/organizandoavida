import { neon } from '@neondatabase/serverless'
import { parseIcsText } from './importar-google-agenda'

export default async function handler(req: any, res: any) {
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
    const parsed = parseIcsText(text)

    // Somente eventos a partir de hoje (America/Sao_Paulo)
    const nowBr = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }))
    const todayStart = new Date(nowBr.getFullYear(), nowBr.getMonth(), nowBr.getDate(), 0, 0, 0, 0)
    const futureEvents = parsed.filter((ev) => new Date(ev.start_at) >= todayStart)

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
