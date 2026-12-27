import crypto from 'node:crypto'
import { neon } from '@neondatabase/serverless'

function deterministicUuid(email: string): string {
  const hash = crypto.createHash('sha256').update(email.toLowerCase().trim()).digest('hex')
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(
    17,
    20
  )}-${hash.slice(20, 32)}`
}

/**
 * Valor em reais com centavos, aceitando vírgula ou ponto
 * ("1.234,56", "1234.56", 1234.56). Devolve o número já
 * arredondado para centavos, ou null se não for um valor.
 * Mesma regra do campo de valor na tela (src/lib/money.ts).
 */
function parseMoneyValue(value: unknown): number | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.round((value + Number.EPSILON) * 100) / 100 : null
  }
  const cleaned = String(value).replace(/R\$/gi, '').replace(/\s+/g, '').trim()
  if (!cleaned || !/^-?[\d.,]+$/.test(cleaned)) return null
  const negative = cleaned.startsWith('-')
  const digits = negative ? cleaned.slice(1) : cleaned
  if (!/\d/.test(digits)) return null
  const lastComma = digits.lastIndexOf(',')
  const lastDot = digits.lastIndexOf('.')
  let normalized: string
  if (lastComma >= 0 && lastDot >= 0) {
    normalized =
      lastComma > lastDot
        ? digits.replace(/\./g, '').replace(',', '.')
        : digits.replace(/,/g, '')
  } else if (lastComma >= 0) {
    normalized = digits.replace(/,/g, (match, offset: number) =>
      offset === lastComma ? '.' : ''
    )
  } else if (lastDot >= 0 && digits.split('.').length > 2) {
    normalized = digits.replace(/\./g, '')
  } else {
    normalized = digits
  }
  const parsed = Number(normalized)
  if (!Number.isFinite(parsed)) return null
  const rounded = Math.round(((negative ? -parsed : parsed) + Number.EPSILON) * 100) / 100
  return Object.is(rounded, -0) ? 0 : rounded
}

function cleanText(value: unknown): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text || null
}

/**
 * Garante a tabela de médicos e as colunas novas (condições, clínica,
 * endereço, telefone) sem quebrar registros existentes.
 */
async function ensureHealthDoctorsTable(sql: any) {
  await sql`
    CREATE TABLE IF NOT EXISTS public.health_doctors (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      specialty TEXT,
      phone_or_location TEXT,
      insurance_info TEXT,
      notes TEXT,
      conditions TEXT,
      clinic TEXT,
      address TEXT,
      phone TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`
    ALTER TABLE public.health_doctors
    ADD COLUMN IF NOT EXISTS conditions TEXT,
    ADD COLUMN IF NOT EXISTS clinic TEXT,
    ADD COLUMN IF NOT EXISTS address TEXT,
    ADD COLUMN IF NOT EXISTS phone TEXT
  `
}

const SUPPORTED_SHARE_DESTINATIONS: Record<string, string[]> = {
  agenda: ['event'],
  listas: ['task'],
  saude: ['appointment', 'exam', 'medication', 'record'],
  financeiro: ['financial_entry'],
}

export async function handleDbRequest(body: any) {
  const dbUrl = process.env.DATABASE_URL
  if (!dbUrl) {
    return { status: 500, data: { error: 'DATABASE_URL não configurada no servidor.' } }
  }

  const sql = neon(dbUrl)
  const { action, userId, payload } = body || {}
  if (!userId) {
    return { status: 401, data: { error: 'Usuário não autenticado.' } }
  }

  try {
    if (action === 'load_credit_cards') {
      await sql`
        CREATE TABLE IF NOT EXISTS public.credit_cards (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id TEXT NOT NULL,
          name TEXT NOT NULL,
          bank TEXT,
          limit_total NUMERIC NOT NULL DEFAULT 0,
          closing_day INTEGER NOT NULL DEFAULT 5,
          due_day INTEGER NOT NULL DEFAULT 16,
          spent_closed NUMERIC NOT NULL DEFAULT 0,
          spent_open NUMERIC NOT NULL DEFAULT 0,
          paid_amount NUMERIC NOT NULL DEFAULT 0,
          is_active BOOLEAN NOT NULL DEFAULT true,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `
      const rows = await sql`
        SELECT * FROM public.credit_cards
        WHERE user_id = ${userId}
        ORDER BY created_at ASC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'create_credit_card') {
      const [row] = await sql`
        INSERT INTO public.credit_cards (
          user_id, name, bank, limit_total, closing_day, due_day, spent_closed, spent_open, paid_amount, is_active
        ) VALUES (
          ${userId},
          ${payload.name},
          ${payload.bank || null},
          ${parseMoneyValue(payload.limit_total) ?? 0},
          ${Math.max(1, Math.min(31, Number(payload.closing_day) || 5))},
          ${Math.max(1, Math.min(31, Number(payload.due_day) || 16))},
          ${parseMoneyValue(payload.spent_closed) ?? 0},
          ${parseMoneyValue(payload.spent_open) ?? 0},
          ${parseMoneyValue(payload.paid_amount) ?? 0},
          true
        )
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'update_credit_card') {
      const [row] = await sql`
        UPDATE public.credit_cards
        SET
          name = COALESCE(${payload.name ?? null}, name),
          bank = ${payload.bank !== undefined ? payload.bank || null : null},
          limit_total = COALESCE(${payload.limit_total !== undefined ? parseMoneyValue(payload.limit_total) : null}, limit_total),
          closing_day = COALESCE(${payload.closing_day !== undefined ? Math.max(1, Math.min(31, Number(payload.closing_day))) : null}, closing_day),
          due_day = COALESCE(${payload.due_day !== undefined ? Math.max(1, Math.min(31, Number(payload.due_day))) : null}, due_day),
          spent_closed = COALESCE(${payload.spent_closed !== undefined ? parseMoneyValue(payload.spent_closed) : null}, spent_closed),
          spent_open = COALESCE(${payload.spent_open !== undefined ? parseMoneyValue(payload.spent_open) : null}, spent_open),
          paid_amount = COALESCE(${payload.paid_amount !== undefined ? parseMoneyValue(payload.paid_amount) : null}, paid_amount),
          is_active = COALESCE(${payload.is_active !== undefined ? Boolean(payload.is_active) : null}, is_active)
        WHERE id = ${payload.id} AND user_id = ${userId}
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'load_folders') {
      let rows = await sql`SELECT * FROM public.folders WHERE user_id = ${userId} ORDER BY created_at ASC`
      if (rows.length === 0) {
        await sql`
          INSERT INTO public.folders (user_id, name, color, is_default)
          VALUES
            (${userId}, 'Casa', '#16A34A', true),
            (${userId}, 'Financeiro', '#CA8A04', true),
            (${userId}, 'Saúde', '#DC2626', true)
        `
        rows = await sql`SELECT * FROM public.folders WHERE user_id = ${userId} ORDER BY created_at ASC`
      }
      return { status: 200, data: { rows } }
    }

    if (action === 'create_folder') {
      const [row] = await sql`
        INSERT INTO public.folders (user_id, name, color, is_default)
        VALUES (${userId}, ${payload.name}, ${payload.color}, false)
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'update_folder') {
      const [row] = await sql`
        UPDATE public.folders
        SET name = ${payload.name}, color = ${payload.color}
        WHERE id = ${payload.id} AND user_id = ${userId}
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'delete_folder') {
      await sql`
        UPDATE public.agenda_items
        SET folder_id = NULL
        WHERE folder_id = ${payload.id} AND user_id = ${userId}
      `
      await sql`
        DELETE FROM public.folders
        WHERE id = ${payload.id} AND user_id = ${userId}
      `
      return { status: 200, data: { ok: true } }
    }

    if (action === 'load_agenda') {
      await sql`
        ALTER TABLE public.agenda_items
        ADD COLUMN IF NOT EXISTS recurrence_exceptions JSONB DEFAULT NULL,
        ADD COLUMN IF NOT EXISTS contact_name TEXT DEFAULT NULL,
        ADD COLUMN IF NOT EXISTS contact_phone TEXT DEFAULT NULL
      `
      // 1. Regra prioritária: itens de dia inteiro não recorrentes com data final ultrapassada são concluídos automaticamente (idempotente)
      await sql`
        UPDATE public.agenda_items
        SET is_completed = true
        WHERE user_id = ${userId}
          AND COALESCE(source_type, 'manual') <> 'list'
          AND all_day = true
          AND is_completed = false
          AND COALESCE(recurrence_rule, 'none') = 'none'
          AND end_at IS NOT NULL
          AND (end_at AT TIME ZONE 'America/Sao_Paulo')::date < (NOW() AT TIME ZONE 'America/Sao_Paulo')::date
      `

      // 2. Regra de transferência automática: itens de dia inteiro não recorrentes e não concluídos de dias anteriores avançam para hoje sem duplicar (idempotente)
      await sql`
        UPDATE public.agenda_items
        SET start_at = (date_trunc('day', NOW() AT TIME ZONE 'America/Sao_Paulo') + interval '9 hours') AT TIME ZONE 'America/Sao_Paulo'
        WHERE user_id = ${userId}
          AND COALESCE(source_type, 'manual') <> 'list'
          AND all_day = true
          AND is_completed = false
          AND COALESCE(recurrence_rule, 'none') = 'none'
          AND (end_at IS NULL OR (end_at AT TIME ZONE 'America/Sao_Paulo')::date >= (NOW() AT TIME ZONE 'America/Sao_Paulo')::date)
          AND (start_at AT TIME ZONE 'America/Sao_Paulo')::date < (NOW() AT TIME ZONE 'America/Sao_Paulo')::date
      `

      const rows = await sql`
        SELECT * FROM public.agenda_items
        WHERE user_id = ${userId}
        ORDER BY start_at ASC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'transfer_list_to_agenda') {
      // Operação atômica e idempotente: transfere a mesma linha de Listas para a Agenda (sem duplicar)
      const [row] = await sql`
        UPDATE public.agenda_items
        SET source_type = 'manual',
            all_day = ${payload.all_day !== undefined ? Boolean(payload.all_day) : true},
            start_at = ${payload.start_at},
            end_at = ${payload.end_at || null}
        WHERE id = ${payload.id}
          AND user_id = ${userId}
          AND source_type = 'list'
          AND is_completed = false
        RETURNING *
      `
      if (!row) {
        return { status: 409, data: { error: 'Tarefa já transferida ou indisponível.' } }
      }
      return { status: 200, data: { row } }
    }

    if (action === 'create_agenda') {
      let resolvedFolderId = payload.folder_id || null
      if (!resolvedFolderId) {
        const [dotFolder] = await sql`
          SELECT id FROM public.folders
          WHERE user_id = ${userId} AND TRIM(name) = '.'
          LIMIT 1
        `
        resolvedFolderId = dotFolder?.id || null
      }
      const [row] = await sql`
        INSERT INTO public.agenda_items (
          user_id, folder_id, title, description, location, contact_name, contact_phone, start_at, end_at, all_day,
          recurrence_rule, recurrence_interval, recurrence_end_type, recurrence_end_date,
          recurrence_count, alarm_minutes_before, source_type
        ) VALUES (
          ${userId}, ${resolvedFolderId}, ${payload.title}, ${payload.description || null},
          ${payload.location || null}, ${payload.contact_name || null}, ${payload.contact_phone || null}, ${payload.start_at}, ${payload.end_at || null}, ${Boolean(payload.all_day)},
          ${payload.recurrence_rule || 'none'}, ${payload.recurrence_interval || null},
          ${payload.recurrence_end_type || 'never'}, ${payload.recurrence_end_date || null},
          ${payload.recurrence_count || null}, ${payload.alarm_minutes_before ?? null},
          ${payload.source_type || 'manual'}
        )
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'update_agenda') {
      const [row] = await sql`
        UPDATE public.agenda_items
        SET
          title = COALESCE(${payload.title ?? null}, title),
          description = COALESCE(${payload.description ?? null}, description),
          location = COALESCE(${payload.location ?? null}, location),
          contact_name = CASE WHEN ${payload.contact_name !== undefined} THEN ${payload.contact_name || null} ELSE contact_name END,
          contact_phone = CASE WHEN ${payload.contact_phone !== undefined} THEN ${payload.contact_phone || null} ELSE contact_phone END,
          start_at = COALESCE(${payload.start_at ?? null}, start_at),
          end_at = COALESCE(${payload.end_at ?? null}, end_at),
          all_day = COALESCE(${payload.all_day ?? null}, all_day),
          folder_id = COALESCE(${payload.folder_id ?? null}, folder_id),
          source_type = COALESCE(${payload.source_type ?? null}, source_type),
          recurrence_rule = COALESCE(${payload.recurrence_rule ?? null}, recurrence_rule),
          recurrence_interval = ${payload.recurrence_interval !== undefined ? payload.recurrence_interval : null},
          recurrence_end_type = COALESCE(${payload.recurrence_end_type ?? null}, recurrence_end_type),
          recurrence_end_date = ${payload.recurrence_end_date !== undefined ? payload.recurrence_end_date : null},
          recurrence_count = ${payload.recurrence_count !== undefined ? payload.recurrence_count : null},
          recurrence_exceptions = CASE
            WHEN ${payload.recurrence_exceptions !== undefined} THEN ${payload.recurrence_exceptions ? JSON.stringify(payload.recurrence_exceptions) : null}::jsonb
            ELSE recurrence_exceptions
          END,
          is_completed = COALESCE(${payload.is_completed ?? null}, is_completed),
          completed_at = ${payload.completed_at ?? null}
        WHERE id = ${payload.id} AND user_id = ${userId}
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'delete_agenda') {
      await sql`DELETE FROM public.agenda_items WHERE id = ${payload.id} AND user_id = ${userId}`
      return { status: 200, data: { ok: true } }
    }

    if (action === 'load_medications') {
      const rows = await sql`
        SELECT * FROM public.health_medications
        WHERE user_id = ${userId}
        ORDER BY created_at DESC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'create_medication') {
      const [row] = await sql`
        INSERT INTO public.health_medications (
          user_id, family_member_id, folder_id, name, dosage, schedule_times,
          is_continuous, start_date, end_date, tapering_notes, file_url, active
        ) VALUES (
          ${userId}, ${payload.family_member_id || null}, ${payload.folder_id || null},
          ${payload.name}, ${payload.dosage || '-'}, ${payload.schedule_times || ['Manhã']},
          ${Boolean(payload.is_continuous)}, ${payload.start_date}, ${payload.end_date || null},
          ${payload.tapering_notes || null}, ${payload.file_url || null}, true
        )
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'update_medication') {
      const [row] = await sql`
        UPDATE public.health_medications
        SET active = ${Boolean(payload.active)}
        WHERE id = ${payload.id} AND user_id = ${userId}
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'delete_medication') {
      await sql`DELETE FROM public.health_medications WHERE id = ${payload.id} AND user_id = ${userId}`
      return { status: 200, data: { ok: true } }
    }

    if (action === 'load_records') {
      const rows = await sql`
        SELECT * FROM public.health_records
        WHERE user_id = ${userId}
        ORDER BY record_date DESC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'create_record') {
      const [row] = await sql`
        INSERT INTO public.health_records (
          user_id, family_member_id, record_type, title, description, file_url, record_date
        ) VALUES (
          ${userId}, ${payload.family_member_id || null}, ${payload.record_type},
          ${payload.title}, ${payload.description || null}, ${payload.file_url || null},
          ${payload.record_date}
        )
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'delete_record') {
      await sql`DELETE FROM public.health_records WHERE id = ${payload.id} AND user_id = ${userId}`
      return { status: 200, data: { ok: true } }
    }

    if (action === 'load_connections') {
      const rows = await sql`
        SELECT * FROM public.family_connections
        WHERE user_id = ${userId} OR connected_user_id = ${userId}
        ORDER BY created_at ASC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'add_connection') {
      const normalizedEmail = String(payload.connected_email || '').trim().toLowerCase()
      const connectedUserId = normalizedEmail ? deterministicUuid(normalizedEmail) : null
      const [row] = await sql`
        INSERT INTO public.family_connections (user_id, connected_user_id, connected_email, nickname, status)
        VALUES (${userId}, ${connectedUserId}, ${normalizedEmail}, ${payload.nickname}, 'accepted')
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'revoke_connection') {
      await sql`
        DELETE FROM public.family_connections
        WHERE id = ${payload.id} AND (user_id = ${userId} OR connected_user_id = ${userId})
      `
      return { status: 200, data: { ok: true } }
    }

    if (action === 'load_share_requests') {
      const rows = await sql`
        SELECT * FROM public.event_share_requests
        WHERE recipient_user_id = ${userId} AND status = 'pending'
        ORDER BY created_at DESC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'respond_share_request') {
      const [reqRow] = await sql`
        UPDATE public.event_share_requests
        SET status = ${payload.decision}, responded_at = now()
        WHERE id = ${payload.id} AND recipient_user_id = ${userId}
        RETURNING *
      `
      if (payload.decision === 'accepted' && reqRow) {
        await sql`
          INSERT INTO public.agenda_items (
            user_id, folder_id, title, description, start_at, end_at, all_day,
            source_type, shared_from_user_id, shared_from_label, origin_event_id
          ) VALUES (
            ${userId}, ${payload.folder_id || null}, ${reqRow.title}, ${reqRow.description},
            ${reqRow.start_at}, ${reqRow.end_at}, ${reqRow.all_day},
            'manual', ${reqRow.sender_user_id}, ${reqRow.sender_name}, ${reqRow.source_agenda_item_id}
          )
        `
      }
      return { status: 200, data: { row: reqRow } }
    }

    if (action === 'load_financial') {
      const rows = await sql`
        SELECT * FROM public.financial_entries
        WHERE user_id = ${userId}
        ORDER BY due_date ASC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'create_financial') {
      const [row] = await sql`
        INSERT INTO public.financial_entries (
          user_id, folder_id, agenda_item_id, type, title, beneficiary, amount,
          due_date, status, barcode, payment_method, portal_url, portal_login,
          portal_password, recurrence_monthly
        ) VALUES (
          ${userId}, ${payload.folder_id || null}, ${payload.agenda_item_id || null},
          ${payload.type}, ${payload.title}, ${payload.beneficiary || null},
          ${parseMoneyValue(payload.amount) ?? 0}, ${payload.due_date}, 'pending', ${payload.barcode || null},
          ${payload.payment_method || 'Boleto'}, ${payload.portal_url || null},
          ${payload.portal_login || null}, ${payload.portal_password || null},
          ${Boolean(payload.recurrence_monthly)}
        )
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'settle_financial') {
      const [row] = await sql`
        UPDATE public.financial_entries
        SET status = ${payload.status}, paid_at = ${payload.paid_at || null}, receipt_url = ${payload.receipt_url || null}
        WHERE id = ${payload.id} AND user_id = ${userId}
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'delete_financial') {
      await sql`DELETE FROM public.financial_entries WHERE id = ${payload.id} AND user_id = ${userId}`
      return { status: 200, data: { ok: true } }
    }

    if (action === 'load_budget') {
      const rows = await sql`
        SELECT * FROM public.budget_transactions
        WHERE user_id = ${userId}
        ORDER BY date DESC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'save_budget') {
      const inserted = []
      for (const it of payload.items || []) {
        const [row] = await sql`
          INSERT INTO public.budget_transactions (
            user_id, date, description, amount, account_type, category, subcategory
          ) VALUES (
            ${userId}, ${it.date}, ${it.description}, ${parseMoneyValue(it.amount) ?? 0},
            ${it.account_type || 'credit'}, ${it.category || 'Outros'}, ${it.subcategory || 'Geral'}
          )
          RETURNING *
        `
        inserted.push(row)
      }
      return { status: 200, data: { rows: inserted } }
    }

    if (action === 'load_properties') {
      const rows = await sql`
        SELECT * FROM public.properties
        WHERE user_id = ${userId}
        ORDER BY created_at DESC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'create_property') {
      const [row] = await sql`
        INSERT INTO public.properties (
          user_id, name, address, tenant_name, rent_amount, due_day,
          condo_amount, iptu_amount, contract_url, notes
        ) VALUES (
          ${userId}, ${payload.name}, ${payload.address || null}, ${payload.tenant_name || null},
          ${parseMoneyValue(payload.rent_amount) ?? 0}, ${payload.due_day || 5}, ${parseMoneyValue(payload.condo_amount) ?? 0},
          ${parseMoneyValue(payload.iptu_amount) ?? 0}, ${payload.contract_url || null}, ${payload.notes || null}
        )
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'delete_property') {
      await sql`DELETE FROM public.properties WHERE id = ${payload.id} AND user_id = ${userId}`
      return { status: 200, data: { ok: true } }
    }

    if (action === 'load_budget') {
      const rows = await sql`
        SELECT * FROM public.budget_transactions
        WHERE user_id = ${userId}
        ORDER BY date DESC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'save_budget') {
      const inserted = []
      for (const it of payload.items || []) {
        const [row] = await sql`
          INSERT INTO public.budget_transactions (
            user_id, date, description, amount, account_type, category, subcategory
          ) VALUES (
            ${userId}, ${it.date}, ${it.description}, ${parseMoneyValue(it.amount) ?? 0},
            ${it.account_type || 'credit'}, ${it.category || 'Outros'}, ${it.subcategory || 'Geral'}
          )
          RETURNING *
        `
        inserted.push(row)
      }
      return { status: 200, data: { rows: inserted } }
    }

    if (action === 'load_properties') {
      const rows = await sql`
        SELECT * FROM public.properties
        WHERE user_id = ${userId}
        ORDER BY created_at DESC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'create_property') {
      const [row] = await sql`
        INSERT INTO public.properties (
          user_id, name, address, tenant_name, rent_amount, due_day,
          condo_amount, iptu_amount, contract_url, notes
        ) VALUES (
          ${userId}, ${payload.name}, ${payload.address || null}, ${payload.tenant_name || null},
          ${parseMoneyValue(payload.rent_amount) ?? 0}, ${payload.due_day || 5}, ${parseMoneyValue(payload.condo_amount) ?? 0},
          ${parseMoneyValue(payload.iptu_amount) ?? 0}, ${payload.contract_url || null}, ${payload.notes || null}
        )
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'delete_property') {
      await sql`DELETE FROM public.properties WHERE id = ${payload.id} AND user_id = ${userId}`
      return { status: 200, data: { ok: true } }
    }

    if (action === 'load_appointments') {
      const rows = await sql`
        SELECT * FROM public.health_appointments
        WHERE user_id = ${userId}
        ORDER BY appointment_at ASC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'create_appointment') {
      const [row] = await sql`
        INSERT INTO public.health_appointments (
          user_id, family_member_id, folder_id, doctor_name, specialty, location,
          appointment_at, preparation_notes, status, reimbursement_eligible,
          reimbursement_amount, reimbursement_status, reimbursement_receipt_url, source_email_raw
        ) VALUES (
          ${userId}, ${payload.family_member_id || null}, ${payload.folder_id || null},
          ${payload.doctor_name}, ${payload.specialty || null}, ${payload.location || null},
          ${payload.appointment_at}, ${payload.preparation_notes || null}, 'scheduled',
          ${Boolean(payload.reimbursement_eligible)}, ${parseMoneyValue(payload.reimbursement_amount)},
          ${payload.reimbursement_status || 'pending'}, ${payload.reimbursement_receipt_url || null},
          ${payload.source_email_raw || null}
        )
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'toggle_appointment') {
      const [row] = await sql`
        UPDATE public.health_appointments
        SET status = ${payload.status}
        WHERE id = ${payload.id} AND user_id = ${userId}
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'load_doctors') {
      await ensureHealthDoctorsTable(sql)
      const rows = await sql`
        SELECT * FROM public.health_doctors
        WHERE user_id = ${userId}
        ORDER BY name ASC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'create_doctor') {
      await ensureHealthDoctorsTable(sql)
      const name = cleanText(payload?.name)
      if (!name) {
        return { status: 400, data: { error: 'Informe o nome do médico.' } }
      }
      const phone = cleanText(payload.phone)
      const clinic = cleanText(payload.clinic)
      const address = cleanText(payload.address)
      const [row] = await sql`
        INSERT INTO public.health_doctors (
          user_id, name, specialty, phone_or_location, insurance_info, notes,
          conditions, clinic, address, phone
        ) VALUES (
          ${userId}, ${name}, ${cleanText(payload.specialty)},
          ${cleanText(payload.phone_or_location) || phone || address || clinic},
          ${cleanText(payload.insurance_info)}, ${cleanText(payload.notes)},
          ${cleanText(payload.conditions)}, ${clinic}, ${address}, ${phone}
        )
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'update_doctor') {
      await ensureHealthDoctorsTable(sql)
      const name = cleanText(payload?.name)
      if (!payload?.id) {
        return { status: 400, data: { error: 'Médico não identificado para edição.' } }
      }
      if (!name) {
        return { status: 400, data: { error: 'Informe o nome do médico.' } }
      }
      const phone = cleanText(payload.phone)
      const clinic = cleanText(payload.clinic)
      const address = cleanText(payload.address)
      const [row] = await sql`
        UPDATE public.health_doctors
        SET
          name = ${name},
          specialty = ${cleanText(payload.specialty)},
          phone_or_location = ${cleanText(payload.phone_or_location) || phone || address || clinic},
          insurance_info = ${cleanText(payload.insurance_info)},
          notes = ${cleanText(payload.notes)},
          conditions = ${cleanText(payload.conditions)},
          clinic = ${clinic},
          address = ${address},
          phone = ${phone}
        WHERE id = ${payload.id} AND user_id = ${userId}
        RETURNING *
      `
      if (!row) {
        return { status: 404, data: { error: 'Médico não encontrado.' } }
      }
      return { status: 200, data: { row } }
    }

    if (action === 'delete_doctor') {
      await ensureHealthDoctorsTable(sql)
      if (!payload?.id) {
        return { status: 400, data: { error: 'Médico não identificado para exclusão.' } }
      }
      const rows = await sql`
        DELETE FROM public.health_doctors
        WHERE id = ${payload.id} AND user_id = ${userId}
        RETURNING id
      `
      if (!rows.length) {
        return { status: 404, data: { error: 'Médico não encontrado.' } }
      }
      return { status: 200, data: { ok: true } }
    }

    if (action === 'load_documents') {
      const rows = await sql`
        SELECT * FROM public.documents_vault
        WHERE user_id = ${userId}
        ORDER BY created_at DESC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'create_document') {
      const [row] = await sql`
        INSERT INTO public.documents_vault (
          user_id, category, title, doc_number, issuer, issue_date, expiry_date, file_url, notes
        ) VALUES (
          ${userId}, ${payload.category || 'Pessoais'}, ${payload.title},
          ${payload.doc_number || null}, ${payload.issuer || null},
          ${payload.issue_date || null}, ${payload.expiry_date || null},
          ${payload.file_url || null}, ${payload.notes || null}
        )
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'delete_document') {
      await sql`DELETE FROM public.documents_vault WHERE id = ${payload.id} AND user_id = ${userId}`
      return { status: 200, data: { ok: true } }
    }

    if (action === 'load_appointments') {
      const rows = await sql`
        SELECT * FROM public.health_appointments
        WHERE user_id = ${userId}
        ORDER BY appointment_at ASC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'create_appointment') {
      const [row] = await sql`
        INSERT INTO public.health_appointments (
          user_id, family_member_id, folder_id, doctor_name, specialty, location,
          appointment_at, preparation_notes, status, reimbursement_eligible,
          reimbursement_amount, reimbursement_status, reimbursement_receipt_url, source_email_raw
        ) VALUES (
          ${userId}, ${payload.family_member_id || null}, ${payload.folder_id || null},
          ${payload.doctor_name}, ${payload.specialty || null}, ${payload.location || null},
          ${payload.appointment_at}, ${payload.preparation_notes || null}, 'scheduled',
          ${Boolean(payload.reimbursement_eligible)}, ${parseMoneyValue(payload.reimbursement_amount)},
          ${payload.reimbursement_status || 'pending'}, ${payload.reimbursement_receipt_url || null},
          ${payload.source_email_raw || null}
        )
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'toggle_appointment') {
      const [row] = await sql`
        UPDATE public.health_appointments
        SET status = ${payload.status}
        WHERE id = ${payload.id} AND user_id = ${userId}
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'load_doctors') {
      const rows = await sql`
        SELECT * FROM public.health_doctors
        WHERE user_id = ${userId}
        ORDER BY name ASC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'load_documents') {
      const rows = await sql`
        SELECT * FROM public.documents_vault
        WHERE user_id = ${userId}
        ORDER BY created_at DESC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'create_document') {
      const [row] = await sql`
        INSERT INTO public.documents_vault (
          user_id, category, title, doc_number, issuer, issue_date, expiry_date, file_url, notes
        ) VALUES (
          ${userId}, ${payload.category || 'Pessoais'}, ${payload.title},
          ${payload.doc_number || null}, ${payload.issuer || null},
          ${payload.issue_date || null}, ${payload.expiry_date || null},
          ${payload.file_url || null}, ${payload.notes || null}
        )
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'delete_document') {
      await sql`DELETE FROM public.documents_vault WHERE id = ${payload.id} AND user_id = ${userId}`
      return { status: 200, data: { ok: true } }
    }

    if (action === 'load_crohn') {
      const rows = await sql`
        SELECT * FROM public.crohn_daily_logs
        WHERE user_id = ${userId}
        ORDER BY log_date DESC, created_at DESC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'create_crohn') {
      const [row] = await sql`
        INSERT INTO public.crohn_daily_logs (
          user_id, log_date, bathroom_count, meals_text, notes
        ) VALUES (
          ${userId}, ${payload.log_date}, ${payload.bathroom_count || 0},
          ${payload.meals_text}, ${payload.notes || null}
        )
        RETURNING *
      `
      return { status: 200, data: { row } }
    }

    if (action === 'delete_crohn') {
      await sql`DELETE FROM public.crohn_daily_logs WHERE id = ${payload.id} AND user_id = ${userId}`
      return { status: 200, data: { ok: true } }
    }

    if (action === 'create_family_shares') {
      const sourceModule = String(payload?.source_module || '')
      const recordType = String(payload?.record_type || '')
      const allowedTypes = SUPPORTED_SHARE_DESTINATIONS[sourceModule]
      if (!allowedTypes || !allowedTypes.includes(recordType)) {
        return {
          status: 400,
          data: { error: 'Tipo de registro ou módulo de destino não suportado para compartilhamento.' },
        }
      }

      const sourceRecordId = String(payload?.source_record_id || '').trim()
      const title = String(payload?.title || '').trim()
      const recipients: Array<{ connectionId?: string; email?: string; nickname?: string }> = Array.isArray(payload?.recipients)
        ? payload.recipients
        : []

      if (!sourceRecordId || !title || recipients.length === 0) {
        return {
          status: 400,
          data: { error: 'Informe o registro e pelo menos um familiar conectado.' },
        }
      }

      // Validar conexões familiares ativas no servidor
      const activeConnections = await sql`
        SELECT id, user_id, connected_user_id, connected_email, nickname, status
        FROM public.family_connections
        WHERE (user_id = ${userId} OR connected_user_id = ${userId})
          AND status = 'accepted'
      `

      const senderName = String(payload?.sender_name || 'Familiar').trim()
      const senderEmail = payload?.sender_email ? String(payload.sender_email).trim().toLowerCase() : null
      const summary = payload?.summary ? String(payload.summary) : null
      const eventDate = payload?.event_date ? String(payload.event_date) : null
      const recordPayload = payload?.record_payload && typeof payload.record_payload === 'object'
        ? payload.record_payload
        : {}

      const created: any[] = []
      const skippedDuplicates: string[] = []
      const unauthorized: string[] = []

      for (const rec of recipients) {
        const recEmail = String(rec.email || '').trim().toLowerCase()
        const matchedConn = activeConnections.find((c: any) => {
          if (rec.connectionId && c.id === rec.connectionId) return true
          if (recEmail && String(c.connected_email || '').toLowerCase() === recEmail) return true
          return false
        })

        if (!matchedConn) {
          unauthorized.push(rec.nickname || recEmail || 'desconhecido')
          continue
        }

        const resolvedEmail = String(matchedConn.connected_email || recEmail).trim().toLowerCase()
        let recipientUserId: string
        if (matchedConn.user_id === userId) {
          recipientUserId = matchedConn.connected_user_id || deterministicUuid(resolvedEmail)
        } else {
          recipientUserId = matchedConn.user_id
        }

        if (!recipientUserId || recipientUserId === userId) {
          continue
        }

        const recipientName = String(rec.nickname || matchedConn.nickname || resolvedEmail.split('@')[0]).trim()

        // Evitar convite pendente duplicado
        const existingPending = await sql`
          SELECT id FROM public.family_shares
          WHERE sender_user_id = ${userId}
            AND recipient_user_id = ${recipientUserId}
            AND source_module = ${sourceModule}
            AND record_type = ${recordType}
            AND source_record_id = ${sourceRecordId}
            AND status = 'pending'
          LIMIT 1
        `
        if (existingPending.length > 0) {
          skippedDuplicates.push(recipientName)
          continue
        }

        const [inserted] = await sql`
          INSERT INTO public.family_shares (
            sender_user_id, sender_name, sender_email,
            recipient_user_id, recipient_email, recipient_name,
            source_module, record_type, source_record_id,
            title, summary, event_date, payload, status
          ) VALUES (
            ${userId}, ${senderName}, ${senderEmail},
            ${recipientUserId}, ${resolvedEmail}, ${recipientName},
            ${sourceModule}, ${recordType}, ${sourceRecordId},
            ${title}, ${summary}, ${eventDate}, ${JSON.stringify(recordPayload)}::jsonb, 'pending'
          )
          RETURNING *
        `
        if (inserted) created.push(inserted)
      }

      if (created.length === 0 && unauthorized.length > 0 && skippedDuplicates.length === 0) {
        return {
          status: 403,
          data: { error: 'Compartilhamento permitido apenas entre contas familiares conectadas.' },
        }
      }

      return { status: 200, data: { created, skippedDuplicates } }
    }

    if (action === 'load_received_family_shares') {
      const rows = await sql`
        SELECT * FROM public.family_shares
        WHERE recipient_user_id = ${userId} AND status = 'pending'
        ORDER BY created_at DESC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'load_sent_family_shares') {
      const sourceModule = payload?.source_module ? String(payload.source_module) : null
      const sourceRecordId = payload?.source_record_id ? String(payload.source_record_id) : null
      const rows = sourceModule && sourceRecordId
        ? await sql`
            SELECT * FROM public.family_shares
            WHERE sender_user_id = ${userId}
              AND source_module = ${sourceModule}
              AND source_record_id = ${sourceRecordId}
            ORDER BY created_at DESC
          `
        : await sql`
            SELECT * FROM public.family_shares
            WHERE sender_user_id = ${userId}
            ORDER BY created_at DESC
            LIMIT 200
          `
      return { status: 200, data: { rows } }
    }

    if (action === 'cancel_family_share') {
      const [row] = await sql`
        UPDATE public.family_shares
        SET status = 'cancelled', responded_at = NOW()
        WHERE id = ${payload?.id} AND sender_user_id = ${userId} AND status = 'pending'
        RETURNING *
      `
      if (!row) {
        return {
          status: 409,
          data: { error: 'Não foi possível cancelar: convite já respondido ou não encontrado.' },
        }
      }
      return { status: 200, data: { row } }
    }

    if (action === 'respond_family_share') {
      const shareId = payload?.id
      const decision = payload?.decision
      if (!shareId || (decision !== 'accepted' && decision !== 'rejected')) {
        return { status: 400, data: { error: 'Decisão inválida.' } }
      }

      const [share] = await sql`
        SELECT * FROM public.family_shares
        WHERE id = ${shareId} AND recipient_user_id = ${userId}
        LIMIT 1
      `
      if (!share) {
        return { status: 404, data: { error: 'Convite de compartilhamento não encontrado.' } }
      }

      // Idempotência: se já foi aceito antes e já criou cópia, retornar sem duplicar
      if (decision === 'accepted' && share.status === 'accepted' && share.created_record_id) {
        return { status: 200, data: { row: share, alreadyAccepted: true } }
      }

      if (share.status !== 'pending') {
        return {
          status: 409,
          data: {
            error:
              share.status === 'cancelled'
                ? 'Este convite foi cancelado pelo remetente.'
                : 'Este convite já foi respondido anteriormente.',
          },
        }
      }

      if (decision === 'rejected') {
        const [updated] = await sql`
          UPDATE public.family_shares
          SET status = 'rejected', responded_at = NOW()
          WHERE id = ${shareId} AND recipient_user_id = ${userId} AND status = 'pending'
          RETURNING *
        `
        return { status: 200, data: { row: updated } }
      }

      // Decisão === 'accepted': criar cópia independente no módulo correto do destinatário
      const p = (share.payload && typeof share.payload === 'object' ? share.payload : {}) as Record<string, any>
      let createdRecordId: string | null = null

      if (share.source_module === 'agenda' && share.record_type === 'event') {
        const defaultFolders = await sql`
          SELECT id FROM public.folders WHERE user_id = ${userId} AND TRIM(name) = '.' LIMIT 1
        `
        const defaultFolderId = defaultFolders[0]?.id || null
        const startAt = p.start_at || share.event_date || new Date().toISOString()
        const [inserted] = await sql`
          INSERT INTO public.agenda_items (
            user_id, folder_id, title, description, start_at, end_at, all_day,
            location, status, is_unscheduled, source_type,
            shared_from_user_id, shared_from_label, origin_event_id
          ) VALUES (
            ${userId}, ${defaultFolderId}, ${p.title || share.title}, ${p.description || null},
            ${startAt}, ${p.end_at || null}, ${Boolean(p.all_day)},
            ${p.location || null}, 'pending', false, 'manual',
            ${share.sender_user_id}, ${share.sender_name}, ${share.source_record_id}
          )
          RETURNING id
        `
        createdRecordId = inserted?.id || null
      } else if (share.source_module === 'listas' && share.record_type === 'task') {
        const defaultFolders = await sql`
          SELECT id FROM public.folders WHERE user_id = ${userId} AND TRIM(name) = '.' LIMIT 1
        `
        const defaultFolderId = defaultFolders[0]?.id || null
        const [inserted] = await sql`
          INSERT INTO public.agenda_items (
            user_id, folder_id, title, description, start_at, end_at, all_day,
            status, is_unscheduled, source_type,
            shared_from_user_id, shared_from_label, origin_event_id
          ) VALUES (
            ${userId}, ${defaultFolderId}, ${p.title || share.title}, ${p.description || null},
            ${p.start_at || new Date().toISOString()}, NULL, true,
            'pending', true, 'manual',
            ${share.sender_user_id}, ${share.sender_name}, ${share.source_record_id}
          )
          RETURNING id
        `
        createdRecordId = inserted?.id || null
      } else if (
        share.source_module === 'saude' &&
        (share.record_type === 'appointment' || share.record_type === 'exam')
      ) {
        const appointmentAt = p.appointment_at || share.event_date || new Date().toISOString()
        const [inserted] = await sql`
          INSERT INTO public.health_appointments (
            user_id, doctor_name, specialty, location, appointment_at,
            preparation_notes, status, reimbursement_eligible
          ) VALUES (
            ${userId},
            ${p.doctor_name || share.title},
            ${p.specialty || (share.record_type === 'exam' ? 'Exame' : null)},
            ${p.location || null},
            ${appointmentAt},
            ${p.preparation_notes || null},
            'scheduled',
            ${Boolean(p.reimbursement_eligible)}
          )
          RETURNING id
        `
        createdRecordId = inserted?.id || null
      } else if (share.source_module === 'saude' && share.record_type === 'medication') {
        const scheduleTimes = Array.isArray(p.schedule_times) && p.schedule_times.length > 0
          ? p.schedule_times
          : ['Manhã']
        const startDate = p.start_date || new Date().toISOString().slice(0, 10)
        const [inserted] = await sql`
          INSERT INTO public.health_medications (
            user_id, name, dosage, schedule_times, is_continuous,
            start_date, end_date, tapering_notes, active
          ) VALUES (
            ${userId},
            ${p.name || share.title},
            ${p.dosage || '-'},
            ${scheduleTimes},
            ${Boolean(p.is_continuous)},
            ${startDate},
            ${p.end_date || null},
            ${p.tapering_notes || null},
            true
          )
          RETURNING id
        `
        createdRecordId = inserted?.id || null
      } else if (share.source_module === 'saude' && share.record_type === 'record') {
        const recordDate = p.record_date || new Date().toISOString().slice(0, 10)
        const [inserted] = await sql`
          INSERT INTO public.health_records (
            user_id, record_type, title, description, file_url, record_date
          ) VALUES (
            ${userId},
            ${p.record_type || 'receita'},
            ${p.title || share.title},
            ${p.description || null},
            ${p.file_url || null},
            ${recordDate}
          )
          RETURNING id
        `
        createdRecordId = inserted?.id || null
      } else if (share.source_module === 'financeiro' && share.record_type === 'financial_entry') {
        const dueDate = p.due_date || new Date().toISOString().slice(0, 10)
        const [inserted] = await sql`
          INSERT INTO public.financial_entries (
            user_id, type, title, beneficiary, amount, due_date, status, payment_method, recurrence_monthly
          ) VALUES (
            ${userId},
            ${p.type === 'receivable' ? 'receivable' : 'payable'},
            ${p.title || share.title},
            ${p.beneficiary || null},
            ${parseMoneyValue(p.amount) ?? 0},
            ${dueDate},
            'pending',
            ${p.payment_method || 'Boleto'},
            false
          )
          RETURNING id
        `
        createdRecordId = inserted?.id || null
      } else {
        return {
          status: 400,
          data: { error: 'Destino de compartilhamento não suportado.' },
        }
      }

      const [updated] = await sql`
        UPDATE public.family_shares
        SET status = 'accepted', created_record_id = ${createdRecordId}, responded_at = NOW()
        WHERE id = ${shareId} AND recipient_user_id = ${userId} AND status = 'pending'
        RETURNING *
      `
      return { status: 200, data: { row: updated, createdRecordId } }
    }

    if (action === 'load_workout_metrics') {
      const rows = await sql`
        SELECT id, owner_id, event_id, external_id, date::text AS date, activity_name,
               duration_minutes, calories_kcal, avg_heart_rate, source, created_at, updated_at
        FROM public.workout_metrics
        WHERE owner_id = ${userId}
        ORDER BY date DESC, created_at DESC
      `
      return { status: 200, data: { rows } }
    }

    if (action === 'create_workout_metric') {
      const date = String(payload?.date || '').trim()
      const activityName = String(payload?.activity_name || '').trim()
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !activityName) {
        return { status: 400, data: { error: 'Data e modalidade são obrigatórias.' } }
      }
      const durationMinutes = Math.max(0, Math.round(Number(payload?.duration_minutes) || 0))
      const caloriesKcal = Math.max(0, Math.round(Number(payload?.calories_kcal) || 0))
      const avgHeartRate =
        payload?.avg_heart_rate !== undefined &&
        payload?.avg_heart_rate !== null &&
        payload?.avg_heart_rate !== '' &&
        Number(payload.avg_heart_rate) > 0
          ? Math.round(Number(payload.avg_heart_rate))
          : null
      const externalId = payload?.external_id ? String(payload.external_id).trim() : null
      const source = String(payload?.source || 'manual')
      const eventId = payload?.event_id || null

      if (externalId) {
        const existing = await sql`
          SELECT id FROM public.workout_metrics
          WHERE owner_id = ${userId} AND external_id = ${externalId}
          LIMIT 1
        `
        if (existing.length > 0) {
          const [row] = await sql`
            UPDATE public.workout_metrics
            SET
              event_id = COALESCE(${eventId}, event_id),
              date = ${date}::date,
              activity_name = ${activityName},
              duration_minutes = ${durationMinutes},
              calories_kcal = ${caloriesKcal},
              avg_heart_rate = ${avgHeartRate},
              source = ${source},
              updated_at = NOW()
            WHERE id = ${existing[0].id} AND owner_id = ${userId}
            RETURNING id, owner_id, event_id, external_id, date::text AS date, activity_name,
              duration_minutes, calories_kcal, avg_heart_rate, source, created_at, updated_at
          `
          return { status: 200, data: { row } }
        }
      }

      const [row] = await sql`
        INSERT INTO public.workout_metrics (
          owner_id, event_id, external_id, date, activity_name,
          duration_minutes, calories_kcal, avg_heart_rate, source
        ) VALUES (
          ${userId}, ${eventId}, ${externalId}, ${date}::date, ${activityName},
          ${durationMinutes}, ${caloriesKcal}, ${avgHeartRate}, ${source}
        )
        RETURNING id, owner_id, event_id, external_id, date::text AS date, activity_name,
          duration_minutes, calories_kcal, avg_heart_rate, source, created_at, updated_at
      `
      return { status: 200, data: { row } }
    }

    if (action === 'delete_workout_metric') {
      await sql`
        DELETE FROM public.workout_metrics
        WHERE id = ${payload?.id} AND owner_id = ${userId}
      `
      return { status: 200, data: { ok: true } }
    }

    return { status: 400, data: { error: 'Ação desconhecida.' } }
  } catch (err) {
    console.error('Erro em /api/db:', err)
    return { status: 500, data: { error: 'Erro ao acessar o banco de dados Neon.' } }
  }
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' })
  }
  const result = await handleDbRequest(req.body)
  return res.status(result.status).json(result.data)
}
