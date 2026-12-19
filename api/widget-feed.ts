import crypto from 'node:crypto'
import { neon } from '@neondatabase/serverless'

/**
 * GET /api/widget-feed — feed JSON somente-leitura para os widgets Android
 * do Hub Familiar (agenda mensal, agenda semanal e lista de tarefas).
 * Espelha a Agenda (src/pages/AgendaPage.tsx): `events` são os itens de
 * `agenda_items` não concluídos com data (sem `source_type = 'list'`),
 * com recorrências expandidas e a cor da categoria (`folders.color`,
 * fallback '#00E5FF', o mesmo da Agenda); `tasks` são as tarefas
 * pendentes da aba Listas (`source_type = 'list'`, sem data real).
 *
 * Segurança:
 * - Exige o token de `WIDGET_FEED_TOKEN` (somente servidor/Vercel) via
 *   header `Authorization: Bearer <token>` ou `X-Widget-Token: <token>`.
 *   Sem token configurado a rota responde 503 (fail-closed, sem fallback).
 * - O usuário servido vem de `WIDGET_FEED_USER_ID` (ou, na falta dele, de
 *   `GOOGLE_SYNC_USER_ID`, já usado pelo sync/ICS) — nunca da requisição,
 *   para o chamador não poder pedir os dados de outra pessoa.
 * - `DATABASE_URL` é usada só aqui no servidor; nada disso vai ao cliente.
 *
 * Query opcional: `?month=YYYY-MM` (padrão: mês atual em
 * America/Sao_Paulo). A resposta cobre o mês anterior, o mês pedido e o
 * seguinte, para o widget navegar sem nova chamada a cada virada de mês.
 *
 * Resposta:
 * { "month": "YYYY-MM", "from": "YYYY-MM-DD", "to": "YYYY-MM-DD",
 *   "events": [{ "id", "date": "YYYY-MM-DD", "title", "color": "#RRGGBB",
 *                "category", "type": "evento" | "tarefa",
 *                "allDay": boolean, "time": "HH:MM" | null,
 *                "endTime": "HH:MM" | null,
 *                "description": string | null }],
 *   "tasks": [{ "id", "title", "color": "#RRGGBB", "category",
 *               "description": string | null }] }
 * `type` é "tarefa" para itens da categoria TO DO e "evento" nos demais
 * casos (compromissos e tarefas com data vivem na mesma tabela). `tasks`
 * é aditivo/retrocompatível: clientes antigos ignoram o campo, e o widget
 * de tarefas trata a ausência dele (feed antigo) como "aguardando
 * atualização". A ordem de `tasks` espelha a aba Listas: pendentes na
 * ordem de `start_at` (criação), como `items` chega da API do Hub.
 * `endTime`/`description` de `events` também são aditivos: vêm de
 * `end_at`/`description` reais de `agenda_items` (com overrides de
 * recorrência), sem duração inventada; clientes antigos os ignoram.
 */

const TIME_ZONE = 'America/Sao_Paulo'
const FALLBACK_COLOR = '#00E5FF' // mesmo fallback da grade mensal da Agenda
const MAX_OCCURRENCES_PER_ITEM = 400
const MAX_EVENTS = 3000
const MAX_TASKS = 500

export interface WidgetFeedEvent {
  id: string
  date: string
  title: string
  color: string
  category: string
  type: 'evento' | 'tarefa'
  allDay: boolean
  time: string | null
  endTime: string | null
  description: string | null
}

interface AgendaRow {
  id: string
  folder_id: string | null
  title: string
  description: string | null
  start_at: string
  end_at: string | null
  all_day: boolean
  recurrence_rule: string | null
  recurrence_interval: number | null
  recurrence_end_type: string | null
  recurrence_end_date: string | null
  recurrence_count: number | null
  recurrence_exceptions: {
    deleted?: string[]
    overrides?: Record<string, Record<string, unknown>>
  } | null
}

export interface WidgetFeedTask {
  id: string
  title: string
  color: string
  category: string
  description: string | null
}

interface ListTaskRow {
  id: string
  folder_id: string | null
  title: string
  description: string | null
}

interface FolderRow {
  id: string
  name: string
  color: string
}

const spParts = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Data/hora de parede em America/Sao_Paulo para um instante ISO. */
function spDateTime(iso: string): { date: string; time: string } | null {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return null
  const parts: Record<string, string> = {}
  for (const p of spParts.formatToParts(d)) parts[p.type] = p.value
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  }
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** Soma meses a um "YYYY-MM" devolvendo "YYYY-MM". */
function addMonths(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  const total = y * 12 + (m - 1) + delta
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`
}

/** Janela [from, to) cobrindo mês anterior, mês pedido e seguinte. */
export function widgetWindow(month: string): { from: string; to: string } {
  return { from: `${addMonths(month, -1)}-01`, to: `${addMonths(month, 2)}-01` }
}

function currentMonthSp(): string {
  const now = spDateTime(new Date().toISOString())
  return (now ? now.date : new Date().toISOString()).slice(0, 7)
}

/** Avança uma data "YYYY-MM-DD" conforme a regra de recorrência do app. */
function stepDate(date: string, rule: string, step: number, i: number): string {
  const [y, m, d] = date.split('-').map(Number)
  if (rule === 'monthly' || rule === 'yearly') {
    const months = rule === 'monthly' ? i * step : i * step * 12
    const total = y * 12 + (m - 1) + months
    const ny = Math.floor(total / 12)
    const nm = (total % 12) + 1
    const lastDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate()
    return `${ny}-${pad(nm)}-${pad(Math.min(d, lastDay))}`
  }
  const days = rule === 'weekly' ? i * 7 * step : i * step // daily
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`
}

function validColor(color: unknown): string {
  return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color)
    ? color.toUpperCase()
    : FALLBACK_COLOR
}

function cleanDescription(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/**
 * Expande as linhas de `agenda_items` na janela [from, to), espelhando a
 * expansão de recorrência da Agenda (regra/intervalo/fim por data ou
 * contagem, exceções `deleted`/`overrides`). Diferença intencional: a
 * Agenda limita a expansão a 12 ocorrências (30 com contagem); aqui a
 * expansão cobre toda a janela pedida, senão um item diário sumiria do
 * widget depois de ~12 dias.
 */
export function buildWidgetEvents(
  rows: AgendaRow[],
  folders: FolderRow[],
  from: string,
  to: string
): WidgetFeedEvent[] {
  const folderById = new Map(folders.map((f) => [f.id, f]))
  const events: WidgetFeedEvent[] = []

  for (const row of rows) {
    const start = spDateTime(String(row.start_at))
    if (!start) continue
    const rule = row.recurrence_rule || 'none'
    const recurring = ['daily', 'weekly', 'monthly', 'yearly'].includes(rule)
    const step = Math.max(1, Number(row.recurrence_interval) || 1)
    const deleted = new Set(row.recurrence_exceptions?.deleted || [])
    const overrides = row.recurrence_exceptions?.overrides || {}
    const endDate =
      row.recurrence_end_type === 'date' && row.recurrence_end_date
        ? String(row.recurrence_end_date).slice(0, 10)
        : null
    const maxIndex =
      row.recurrence_end_type === 'count' && row.recurrence_count
        ? Math.max(0, Number(row.recurrence_count) - 1)
        : MAX_OCCURRENCES_PER_ITEM

    for (let i = 0; i <= (recurring ? maxIndex : 0); i++) {
      if (i > MAX_OCCURRENCES_PER_ITEM) break
      const occDate = i === 0 ? start.date : stepDate(start.date, rule, step, i)
      if (endDate && occDate > endDate) break
      if (occDate >= to) break
      if (deleted.has(occDate)) continue

      const override = overrides[occDate] || {}
      let date = occDate
      let time: string | null = row.all_day ? null : start.time
      let allDay = Boolean(row.all_day)
      if (typeof override.all_day === 'boolean') allDay = override.all_day

      // Fim real (end_at), deslocado junto com a ocorrência recorrente
      // como na Agenda: mesmo deslocamento de dias entre o início
      // original e a data da ocorrência. Sem end_at, endTime é null —
      // nenhuma duração é inventada.
      let endTime: string | null = null
      if (row.end_at) {
        const end = spDateTime(String(row.end_at))
        if (end) endTime = end.time
      }
      let description = cleanDescription(row.description)
      if ('description' in override) {
        description = cleanDescription(override.description)
      }
      if (typeof override.end_at === 'string' || override.end_at === null) {
        const o = override.end_at ? spDateTime(String(override.end_at)) : null
        endTime = o ? o.time : null
      }
      if (typeof override.start_at === 'string') {
        const o = spDateTime(override.start_at)
        if (o) {
          date = o.date
          time = allDay ? null : o.time
        }
      }
      if (allDay) {
        time = null
        endTime = null
      }
      if (date < from || date >= to) continue

      const folderId =
        typeof override.folder_id === 'string' || override.folder_id === null
          ? (override.folder_id as string | null)
          : row.folder_id
      const folder = folderId ? folderById.get(folderId) : undefined
      const category = folder?.name || ''

      events.push({
        id: i === 0 ? String(row.id) : `${row.id}__occ_${i}`,
        date,
        title:
          typeof override.title === 'string' && override.title
            ? override.title
            : String(row.title || 'Compromisso'),
        color: validColor(folder?.color),
        category,
        type: category.trim().toUpperCase() === 'TO DO' ? 'tarefa' : 'evento',
        allDay,
        time,
        endTime,
        description,
      })
      if (events.length >= MAX_EVENTS) break
    }
    if (events.length >= MAX_EVENTS) break
  }

  // Mesma ordenação da célula do dia na grade mensal: dia inteiro primeiro,
  // depois por horário.
  events.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      Number(b.allDay) - Number(a.allDay) ||
      String(a.time || '').localeCompare(String(b.time || '')) ||
      a.title.localeCompare(b.title)
  )
  return events
}

/** Tarefas pendentes de Listas, na ordem da aba (start_at/criação). */
export function buildWidgetTasks(
  rows: ListTaskRow[],
  folders: FolderRow[]
): WidgetFeedTask[] {
  const folderById = new Map(folders.map((f) => [f.id, f]))
  return rows.slice(0, MAX_TASKS).map((row) => {
    const folder = row.folder_id ? folderById.get(row.folder_id) : undefined
    const description = cleanDescription(row.description)
    return {
      id: String(row.id),
      title: String(row.title || 'Tarefa'),
      color: validColor(folder?.color),
      category: folder?.name || '',
      description,
    }
  })
}

function tokenMatches(provided: string, expected: string): boolean {
  if (!provided || !expected) return false
  const a = crypto.createHash('sha256').update(provided).digest()
  const b = crypto.createHash('sha256').update(expected).digest()
  return crypto.timingSafeEqual(a, b)
}

export async function handleWidgetFeed(input: {
  method?: string
  headers?: Record<string, string | string[] | undefined>
  query?: Record<string, string | string[] | undefined>
}): Promise<{ status: number; data: unknown }> {
  if (input.method && input.method !== 'GET') {
    return { status: 405, data: { error: 'Método não permitido' } }
  }

  const expectedToken = process.env.WIDGET_FEED_TOKEN || ''
  const userId = process.env.WIDGET_FEED_USER_ID || process.env.GOOGLE_SYNC_USER_ID || ''
  const databaseUrl = process.env.DATABASE_URL || ''
  if (!expectedToken || !userId || !databaseUrl) {
    // Fail-closed: sem configuração no servidor, nada é servido.
    return { status: 503, data: { error: 'Feed do widget não configurado.' } }
  }

  const headers = input.headers || {}
  const auth = String(headers['authorization'] || '')
  const bearer = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : ''
  const provided = bearer || String(headers['x-widget-token'] || '')
  if (!tokenMatches(provided, expectedToken)) {
    return { status: 401, data: { error: 'Não autorizado.' } }
  }

  const monthParam = String(input.query?.month || '')
  if (monthParam && !/^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam)) {
    return { status: 400, data: { error: 'Parâmetro month inválido (use YYYY-MM).' } }
  }
  const month = monthParam || currentMonthSp()
  const { from, to } = widgetWindow(month)

  try {
    const sql = neon(databaseUrl)
    const [rows, taskRows, folders] = await Promise.all([
      sql`
        SELECT id, folder_id, title, description, start_at, end_at, all_day,
               recurrence_rule,
               recurrence_interval, recurrence_end_type, recurrence_end_date,
               recurrence_count,
               (to_jsonb(agenda_items) -> 'recurrence_exceptions') AS recurrence_exceptions
        FROM public.agenda_items
        WHERE user_id = ${userId}
          AND COALESCE(source_type, 'manual') <> 'list'
          AND is_completed = false
          AND start_at < (${to}::date)::timestamp AT TIME ZONE ${TIME_ZONE}
          AND (
            start_at >= (${from}::date)::timestamp AT TIME ZONE ${TIME_ZONE}
            OR COALESCE(recurrence_rule, 'none') IN ('daily', 'weekly', 'monthly', 'yearly')
          )
        ORDER BY start_at ASC
      `,
      sql`
        SELECT id, folder_id, title, description
        FROM public.agenda_items
        WHERE user_id = ${userId}
          AND source_type = 'list'
          AND is_completed = false
        ORDER BY start_at ASC, id ASC
        LIMIT ${MAX_TASKS}
      `,
      sql`SELECT id, name, color FROM public.folders WHERE user_id = ${userId}`,
    ])

    const events = buildWidgetEvents(
      rows as unknown as AgendaRow[],
      folders as unknown as FolderRow[],
      from,
      to
    )
    const tasks = buildWidgetTasks(
      taskRows as unknown as ListTaskRow[],
      folders as unknown as FolderRow[]
    )
    return { status: 200, data: { month, from, to, events, tasks } }
  } catch (err) {
    console.error('widget-feed error:', err)
    return { status: 500, data: { error: 'Erro interno ao gerar o feed.' } }
  }
}

export default async function handler(req: any, res: any) {
  const result = await handleWidgetFeed({
    method: req.method,
    headers: req.headers || {},
    query: req.query || {},
  })
  res.setHeader('Cache-Control', 'private, no-store')
  return res.status(result.status).json(result.data)
}
