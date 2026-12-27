import crypto from 'node:crypto'
import { neon } from '@neondatabase/serverless'

const ALLOWED_SOURCES = new Set([
  'manual',
  'samsung_health_auto',
  'samsung_health_print',
  'samsung_health_csv',
])

function safeTokenEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido. Use POST.' })
  }

  const expectedToken = (process.env.WORKOUT_SYNC_TOKEN || '').trim()
  if (!expectedToken) {
    return res.status(503).json({
      error: 'WORKOUT_SYNC_TOKEN não configurado no servidor.',
    })
  }

  const authHeader = String(req.headers?.authorization || req.headers?.Authorization || '')
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i)
  const providedToken = bearerMatch ? bearerMatch[1].trim() : ''

  if (!providedToken || !safeTokenEquals(providedToken, expectedToken)) {
    return res.status(401).json({ error: 'Token de autorização inválido ou ausente.' })
  }

  const dbUrl = process.env.DATABASE_URL
  if (!dbUrl) {
    return res.status(500).json({ error: 'DATABASE_URL não configurada no servidor.' })
  }

  const ownerId = (
    process.env.WORKOUT_SYNC_USER_ID ||
    process.env.WIDGET_FEED_USER_ID ||
    process.env.GOOGLE_SYNC_USER_ID ||
    ''
  ).trim()

  if (!ownerId) {
    return res.status(503).json({
      error: 'WORKOUT_SYNC_USER_ID não configurado no servidor.',
    })
  }

  const body = req.body || {}
  const date = String(body.date || '').trim()
  const activityName = String(body.activity_name || '').trim()
  const durationMinutes = Math.max(0, Math.round(Number(body.duration_minutes) || 0))
  const caloriesKcal = Math.max(0, Math.round(Number(body.calories_kcal) || 0))
  const rawHr = body.avg_heart_rate
  const avgHeartRate =
    rawHr !== undefined && rawHr !== null && rawHr !== '' && Number(rawHr) > 0
      ? Math.round(Number(rawHr))
      : null
  const externalId = body.external_id ? String(body.external_id).trim() : null
  const timeStr = /^\d{2}:\d{2}$/.test(String(body.time || '').trim())
    ? String(body.time).trim()
    : '09:00'
  const requestedSource = String(body.source || 'samsung_health_auto').trim()
  const source = ALLOWED_SOURCES.has(requestedSource) ? requestedSource : 'samsung_health_auto'

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'Campo "date" obrigatório no formato YYYY-MM-DD.' })
  }
  if (!activityName) {
    return res.status(400).json({ error: 'Campo "activity_name" obrigatório.' })
  }

  try {
    const sql = neon(dbUrl)

    // Idempotência por (owner_id, external_id)
    if (externalId) {
      const existing = await sql`
        SELECT * FROM public.workout_metrics
        WHERE owner_id = ${ownerId} AND external_id = ${externalId}
        LIMIT 1
      `
      if (existing.length > 0) {
        const [updated] = await sql`
          UPDATE public.workout_metrics
          SET
            date = ${date}::date,
            activity_name = ${activityName},
            duration_minutes = ${durationMinutes},
            calories_kcal = ${caloriesKcal},
            avg_heart_rate = ${avgHeartRate},
            source = ${source},
            updated_at = NOW()
          WHERE id = ${existing[0].id} AND owner_id = ${ownerId}
          RETURNING id, owner_id, event_id, external_id, date::text AS date, activity_name,
            duration_minutes, calories_kcal, avg_heart_rate, source, created_at, updated_at
        `
        return res.status(200).json({ ok: true, deduplicated: true, workout: updated })
      }
    }

    // Localizar categoria "Atividade Física" do usuário
    const folders = await sql`
      SELECT id, name FROM public.folders
      WHERE user_id = ${ownerId}
    `
    const activityFolder = folders.find((f: any) => {
      const n = normalizeText(String(f.name || ''))
      return n === 'atividade fisica' || n.includes('atividade fisica')
    })
    const dotFolder = folders.find((f: any) => String(f.name || '').trim() === '.')
    const folderId = activityFolder?.id || dotFolder?.id || null

    const startD = new Date(`${date}T${timeStr}:00-03:00`)
    const endD = new Date(startD.getTime() + Math.max(durationMinutes, 15) * 60000)

    const descParts = [
      'Origem: Samsung Health (Auto)',
      durationMinutes > 0 ? `Duração: ${durationMinutes} min` : '',
      caloriesKcal > 0 ? `Calorias: ${caloriesKcal} kcal` : '',
      avgHeartRate ? `FC média: ${avgHeartRate} bpm` : '',
    ].filter(Boolean)

    const [agendaRow] = await sql`
      INSERT INTO public.agenda_items (
        user_id, folder_id, title, description, start_at, end_at, all_day,
        recurrence_rule, source_type, is_completed, completed_at
      ) VALUES (
        ${ownerId}, ${folderId}, ${activityName}, ${descParts.join(' • ') || null},
        ${startD.toISOString()}, ${endD.toISOString()}, false,
        'none', 'manual', true, ${startD.toISOString()}
      )
      RETURNING id
    `

    const [workoutRow] = await sql`
      INSERT INTO public.workout_metrics (
        owner_id, event_id, external_id, date, activity_name,
        duration_minutes, calories_kcal, avg_heart_rate, source
      ) VALUES (
        ${ownerId}, ${agendaRow?.id || null}, ${externalId}, ${date}::date, ${activityName},
        ${durationMinutes}, ${caloriesKcal}, ${avgHeartRate}, ${source}
      )
      RETURNING id, owner_id, event_id, external_id, date::text AS date, activity_name,
        duration_minutes, calories_kcal, avg_heart_rate, source, created_at, updated_at
    `

    return res.status(200).json({ ok: true, deduplicated: false, workout: workoutRow })
  } catch (err) {
    console.error('Erro em /api/webhooks/workout-sync:', err)
    return res.status(500).json({ error: 'Erro interno ao sincronizar treino.' })
  }
}
