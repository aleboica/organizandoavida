import crypto from 'node:crypto'
import { neon } from '@neondatabase/serverless'

/**
 * /api/assistente-tarefas — conexão do assistente (Muse) com a aba
 * Listas do Hub Familiar, para a Alessandra mandar tarefas pelo chat e
 * elas caírem na lista de tarefas do app.
 *
 * - GET: lista as tarefas pendentes de Listas (source_type='list',
 *   is_completed=false), na ordem da aba.
 * - POST { title, description?, category?, date? }: sem `date`, cria
 *   tarefa pendente em Listas, sem data inventada (start_at = agora,
 *   como o app faz ao criar tarefa só com título). Com `date`
 *   (YYYY-MM-DD), cria compromisso de dia inteiro na Agenda
 *   (source_type='manual'), sem duplicar título na mesma data.
 *   `category` é o nome de uma pasta/
 *   categoria existente dela; nome desconhecido retorna 400 sem criar
 *   nada. Sem categoria, usa a pasta '.' (mesmo padrão de /api/db).
 * - DELETE ?id=<id>: apaga uma tarefa de Listas dela (usado para
 *   remover tarefa de teste). Só apaga source_type='list' do usuário
 *   configurado.
 *
 * Segurança (mesmo padrão de api/widget-feed.ts):
 * - Exige o token de `ASSISTENTE_TAREFAS_TOKEN` (somente servidor/
 *   Vercel) via `Authorization: Bearer <token>` ou
 *   `X-Assistente-Token: <token>`. Sem token configurado, 503
 *   (fail-closed, sem fallback hardcoded).
 * - O usuário vem de `ASSISTENTE_TAREFAS_USER_ID` (ou
 *   `WIDGET_FEED_USER_ID`, ou `GOOGLE_SYNC_USER_ID`) — nunca da
 *   requisição, para o chamador não escrever na conta de outra pessoa.
 * - Não usa /api/db, que confia no userId do corpo.
 */

const MAX_TASKS = 200
const MAX_TITLE = 200
const MAX_DESCRIPTION = 2000
const MAX_CATEGORY = 80

function tokenMatches(provided: string, expected: string): boolean {
  if (!provided || !expected) return false
  const a = crypto.createHash('sha256').update(provided).digest()
  const b = crypto.createHash('sha256').update(expected).digest()
  return crypto.timingSafeEqual(a, b)
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > max) return null
  return trimmed
}

export async function handleAssistenteTarefas(input: {
  method?: string
  headers?: Record<string, string | string[] | undefined>
  query?: Record<string, string | string[] | undefined>
  body?: unknown
}): Promise<{ status: number; data: unknown }> {
  const expectedToken = process.env.ASSISTENTE_TAREFAS_TOKEN || ''
  const userId =
    process.env.ASSISTENTE_TAREFAS_USER_ID ||
    process.env.WIDGET_FEED_USER_ID ||
    process.env.GOOGLE_SYNC_USER_ID ||
    ''
  const databaseUrl = process.env.DATABASE_URL || ''
  if (!expectedToken || !userId || !databaseUrl) {
    return { status: 503, data: { error: 'Conexão de tarefas não configurada.' } }
  }

  const headers = input.headers || {}
  const auth = String(headers['authorization'] || '')
  const bearer = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : ''
  const provided = bearer || String(headers['x-assistente-token'] || '')
  if (!tokenMatches(provided, expectedToken)) {
    return { status: 401, data: { error: 'Não autorizado.' } }
  }

  const sql = neon(databaseUrl)
  try {
    if (input.method === 'GET' && String(input.query?.agenda || '') === '1') {
      const from = String(input.query?.from || '')
      const to = String(input.query?.to || '')
      const dateRe = /^\d{4}-\d{2}-\d{2}$/
      if (!dateRe.test(from) || !dateRe.test(to)) {
        return { status: 400, data: { error: 'from e to são obrigatórios (YYYY-MM-DD).' } }
      }
      const rows = await sql`
        SELECT a.id, a.title, a.description, a.start_at, a.all_day, f.name AS category
        FROM public.agenda_items a
        LEFT JOIN public.folders f ON f.id = a.folder_id AND f.user_id = ${userId}
        WHERE a.user_id = ${userId}
          AND COALESCE(a.source_type, 'manual') <> 'list'
          AND a.start_at >= ${from + 'T00:00:00-03:00'}::timestamptz
          AND a.start_at < ${to + 'T00:00:00-03:00'}::timestamptz
        ORDER BY a.start_at ASC, a.id ASC
        LIMIT ${MAX_TASKS}
      `
      return {
        status: 200,
        data: {
          count: rows.length,
          items: rows.map((r: any) => ({
            id: String(r.id),
            title: String(r.title || ''),
            description: r.description ? String(r.description) : null,
            start_at: String(r.start_at),
            all_day: Boolean(r.all_day),
            category: r.category ? String(r.category) : '',
          })),
        },
      }
    }

    if (input.method === 'GET') {
      const rows = await sql`
        SELECT a.id, a.title, a.description, f.name AS category
        FROM public.agenda_items a
        LEFT JOIN public.folders f ON f.id = a.folder_id AND f.user_id = ${userId}
        WHERE a.user_id = ${userId}
          AND a.source_type = 'list'
          AND a.is_completed = false
        ORDER BY a.start_at ASC, a.id ASC
        LIMIT ${MAX_TASKS}
      `
      return {
        status: 200,
        data: {
          count: rows.length,
          tasks: rows.map((r: any) => ({
            id: String(r.id),
            title: String(r.title || ''),
            description: r.description ? String(r.description) : null,
            category: r.category ? String(r.category) : '',
          })),
        },
      }
    }

    if (input.method === 'POST') {
      let body: any = input.body
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body)
        } catch {
          return { status: 400, data: { error: 'Corpo JSON inválido.' } }
        }
      }
      if (!body || typeof body !== 'object') {
        return { status: 400, data: { error: 'Corpo JSON inválido.' } }
      }
      const title = cleanText(body.title, MAX_TITLE)
      if (!title) {
        return {
          status: 400,
          data: { error: `title é obrigatório (1 a ${MAX_TITLE} caracteres).` },
        }
      }
      let description: string | null = null
      if (body.description !== undefined && body.description !== null && body.description !== '') {
        description = cleanText(body.description, MAX_DESCRIPTION)
        if (!description) {
          return {
            status: 400,
            data: { error: `description inválida (máximo ${MAX_DESCRIPTION} caracteres).` },
          }
        }
      }
      let agendaDate: string | null = null
      if (body.date !== undefined && body.date !== null && body.date !== '') {
        const raw = cleanText(body.date, 10)
        if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw) || isNaN(Date.parse(raw + 'T09:00:00-03:00'))) {
          return { status: 400, data: { error: 'date inválida (use YYYY-MM-DD).' } }
        }
        agendaDate = raw
      }
      let folderId: string | null = null
      let categoryName = ''
      if (body.category !== undefined && body.category !== null && body.category !== '') {
        const category = cleanText(body.category, MAX_CATEGORY)
        if (!category) {
          return { status: 400, data: { error: 'category inválida.' } }
        }
        const folders = await sql`
          SELECT id, name FROM public.folders WHERE user_id = ${userId}
        `
        const match = (folders as any[]).find(
          (f) => String(f.name).trim().toLowerCase() === category.toLowerCase()
        )
        if (!match) {
          return {
            status: 400,
            data: {
              error: `Categoria "${category}" não existe no Hub.`,
              categories: (folders as any[]).map((f) => String(f.name)),
            },
          }
        }
        folderId = String(match.id)
        categoryName = String(match.name)
      } else {
        const [dot] = await sql`
          SELECT id, name FROM public.folders
          WHERE user_id = ${userId} AND TRIM(name) = '.'
          LIMIT 1
        `
        if (dot) {
          folderId = String((dot as any).id)
          categoryName = String((dot as any).name)
        }
      }

      if (agendaDate) {
        const startAt = agendaDate + 'T09:00:00-03:00'
        const endDate = new Date(Date.parse(startAt) + 24 * 60 * 60 * 1000).toISOString()
        const existing = await sql`
          SELECT id, title, description FROM public.agenda_items
          WHERE user_id = ${userId}
            AND COALESCE(source_type, 'manual') <> 'list'
            AND LOWER(TRIM(title)) = LOWER(TRIM(${title}))
            AND start_at >= ${agendaDate + 'T00:00:00-03:00'}::timestamptz
            AND start_at < ${agendaDate + 'T00:00:00-03:00'}::timestamptz + INTERVAL '1 day'
          LIMIT 1
        `
        if (existing.length) {
          const row: any = existing[0]
          return {
            status: 200,
            data: {
              existed: true,
              task: {
                id: String(row.id),
                title: String(row.title),
                description: row.description ? String(row.description) : null,
                category: categoryName,
                date: agendaDate,
              },
            },
          }
        }
        const [row] = await sql`
          INSERT INTO public.agenda_items (
            user_id, folder_id, title, description, location, start_at, end_at,
            all_day, recurrence_rule, recurrence_interval, recurrence_end_type,
            recurrence_end_date, recurrence_count, alarm_minutes_before,
            source_type, is_completed
          ) VALUES (
            ${userId}, ${folderId}, ${title}, ${description}, NULL,
            ${startAt}::timestamptz, ${endDate}::timestamptz,
            true, 'none', NULL, 'never', NULL, NULL, NULL, 'manual', false
          )
          RETURNING id, title, description
        `
        return {
          status: 201,
          data: {
            existed: false,
            task: {
              id: String((row as any).id),
              title: String((row as any).title),
              description: (row as any).description
                ? String((row as any).description)
                : null,
              category: categoryName,
              date: agendaDate,
            },
          },
        }
      }

      const [row] = await sql`
        INSERT INTO public.agenda_items (
          user_id, folder_id, title, description, location, start_at, end_at,
          all_day, recurrence_rule, recurrence_interval, recurrence_end_type,
          recurrence_end_date, recurrence_count, alarm_minutes_before,
          source_type, is_completed
        ) VALUES (
          ${userId}, ${folderId}, ${title}, ${description}, NULL, NOW(), NULL,
          true, 'none', NULL, 'never', NULL, NULL, NULL, 'list', false
        )
        RETURNING id, title, description
      `
      return {
        status: 201,
        data: {
          task: {
            id: String((row as any).id),
            title: String((row as any).title),
            description: (row as any).description
              ? String((row as any).description)
              : null,
            category: categoryName,
          },
        },
      }
    }

    if (input.method === 'DELETE') {
      const id = String(input.query?.id || '').trim()
      if (!id || id.length > 100) {
        return { status: 400, data: { error: 'Parâmetro id é obrigatório.' } }
      }
      const deleted = await sql`
        DELETE FROM public.agenda_items
        WHERE id = ${id} AND user_id = ${userId} AND source_type = 'list'
        RETURNING id, title
      `
      if (!deleted.length) {
        return { status: 404, data: { error: 'Tarefa de Listas não encontrada.' } }
      }
      return {
        status: 200,
        data: { deleted: { id: String((deleted[0] as any).id), title: String((deleted[0] as any).title) } },
      }
    }

    return { status: 405, data: { error: 'Método não permitido' } }
  } catch (err) {
    console.error('assistente-tarefas error:', err)
    return { status: 500, data: { error: 'Erro interno na conexão de tarefas.' } }
  }
}

export default async function handler(req: any, res: any) {
  const result = await handleAssistenteTarefas({
    method: req.method,
    headers: req.headers || {},
    query: req.query || {},
    body: req.body,
  })
  res.setHeader('Cache-Control', 'private, no-store')
  return res.status(result.status).json(result.data)
}
