# Prompt 1 — Base do projeto + Neon completo (Hub Familiar)

Você vai criar o banco de dados para o **Hub Familiar**, uma aplicação web responsiva de gestão familiar centralizada (Agenda, Financeiro e Saúde), voltada para uso conjunto da família (incluindo perfil idoso). Você tem acesso ao Neon via MCP, então pode e deve criar toda a estrutura diretamente via MCP, sem necessidade de copiar SQL manualmente.

A arquitetura central gira em torno da tabela `agenda_items`, que atua como núcleo de tarefas e eventos, integrada de forma bidirecional com os módulos **Financeiro** e **Saúde**.

Crie as seguintes tabelas com todos os campos abaixo:

## Tabela `family_members`

- id (uuid, primary key, gerado automaticamente)
- user_id (uuid, not null — referência ao usuário autenticado no Neon Auth)
- name (text, not null)
- relationship (text — ex: Pai, Mãe, Filho, Avô, Avó)
- birth_date (date)
- avatar_color (text, default `'#3B82F6'`)
- is_elderly (boolean, default `false` — indica perfil com necessidade de acessibilidade/fonte ampliada)
- created_at (timestamp, gerado automaticamente)

## Tabela `folders` (Pastas / Calendários Coloridos)

- id (uuid, primary key, gerado automaticamente)
- user_id (uuid, not null)
- name (text, not null — ex: Casa, Financeiro, Saúde, Trabalho)
- color (text, not null, default `'#10B981'`)
- icon (text)
- is_default (boolean, default `false`)
- created_at (timestamp, gerado automaticamente)

## Tabela `agenda_items` (Núcleo Central de Tarefas e Eventos)

- id (uuid, primary key, gerado automaticamente)
- user_id (uuid, not null)
- folder_id (uuid, foreign key → `folders.id` on delete set null)
- family_member_id (uuid, foreign key → `family_members.id` on delete set null)
- title (text, not null)
- description (text)
- start_at (timestamptz, not null)
- end_at (timestamptz)
- all_day (boolean, default `false`)
- is_completed (boolean, default `false`)
- completed_at (timestamptz)
- recurrence_rule (text — ex: `'none'`, `'daily'`, `'weekly'`, `'monthly'`, `'interval_hours'`)
- recurrence_interval (integer — ex: a cada X horas ou dias)
- recurrence_days (text array — dias da semana para recorrência semanal)
- alarm_minutes_before (integer — ex: `15`, `30`, `60`)
- google_event_id (text — para sincronização opcional com Google Agenda)
- source_type (text, not null, default `'manual'` — valores: `'manual'`, `'financial'`, `'health_appointment'`, `'health_medication'`)
- source_id (uuid — ID do registro de origem no Financeiro ou Saúde)
- created_at (timestamp, gerado automaticamente)

## Tabela `financial_entries` (Contas a Pagar e Receber)

- id (uuid, primary key, gerado automaticamente)
- user_id (uuid, not null)
- family_member_id (uuid, foreign key → `family_members.id` on delete set null)
- folder_id (uuid, foreign key → `folders.id` on delete set null)
- agenda_item_id (uuid, foreign key → `agenda_items.id` on delete set null)
- type (text, not null — `'payable'` para saída/conta a pagar ou `'receivable'` para entrada/a receber)
- title (text, not null)
- beneficiary (text)
- amount (numeric(12,2), not null)
- due_date (date, not null)
- status (text, not null, default `'pending'` — `'pending'`, `'paid'`, `'received'`)
- barcode (text — linha digitável do boleto)
- recurrence_monthly (boolean, default `false`)
- source_email_raw (text — texto original do e-mail conciliado, se houver)
- created_at (timestamp, gerado automaticamente)

## Tabela `health_appointments` (Consultas e Exames)

- id (uuid, primary key, gerado automaticamente)
- user_id (uuid, not null)
- family_member_id (uuid, foreign key → `family_members.id` on delete cascade)
- folder_id (uuid, foreign key → `folders.id` on delete set null)
- agenda_item_id (uuid, foreign key → `agenda_items.id` on delete set null)
- doctor_name (text, not null)
- specialty (text)
- location (text)
- appointment_at (timestamptz, not null)
- preparation_notes (text — ex: jejum, levar exames anteriores)
- status (text, not null, default `'scheduled'` — `'scheduled'`, `'completed'`, `'cancelled'`)
- source_email_raw (text — texto original do e-mail/comprovante, se houver)
- created_at (timestamp, gerado automaticamente)

## Tabela `health_medications` (Controle de Medicações)

- id (uuid, primary key, gerado automaticamente)
- user_id (uuid, not null)
- family_member_id (uuid, foreign key → `family_members.id` on delete cascade)
- folder_id (uuid, foreign key → `folders.id` on delete set null)
- name (text, not null)
- dosage (text, not null — ex: `50mg`, `1 comprimido`)
- schedule_times (text array, not null — ex: `['08:00', '20:00']`)
- is_continuous (boolean, default `true`)
- start_date (date, not null)
- end_date (date)
- tapering_notes (text — instruções de desmame ou período determinado)
- active (boolean, default `true`)
- created_at (timestamp, gerado automaticamente)

## Tabela `health_records` (Receitas, Prontuários e Histórico)

- id (uuid, primary key, gerado automaticamente)
- user_id (uuid, not null)
- family_member_id (uuid, foreign key → `family_members.id` on delete cascade)
- record_type (text, not null — `'prescription'`, `'exam_request'`, `'exam_result'`, `'clinical_note'`)
- title (text, not null)
- description (text)
- file_url (text)
- record_date (date, not null)
- created_at (timestamp, gerado automaticamente)

Após criar todas as tabelas e relacionamentos, ative o **Row Level Security (RLS)** em todas as tabelas para garantir que cada usuário/família acesse apenas os seus próprios dados (`auth.uid() = user_id`). Configure as policies necessárias (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) para isso. Neon Auth está habilitado no banco.

Por fim, confirme que tudo foi criado corretamente listando as tabelas e seus campos.
