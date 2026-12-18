# HUB_ARCHITECTURE.md — Arquitetura do Hub Familiar

## 1. Visão Geral e Stack
- **Frontend:** React 18 + Vite 6 + TypeScript + Tailwind CSS v4 + Lucide Icons + React Router v7.
- **Backend / Serverless (Vercel):** `api/auth-acesso.ts`, `api/db.ts`, `api/extrair-documento.ts`, `api/importar-google-agenda.ts` (com espelhamento local em `vite.config.ts`).
- **Banco de Dados:** Neon Postgres (`@neondatabase/serverless` no backend + `@neondatabase/neon-js`).
- **IA:** Google Gemini (`@google/genai`, modelo `gemini-2.5-flash`) com `GEMINI_API_KEY` exclusiva no backend.

---

## 2. Estrutura de Pastas e Rotas
- `src/components/ui/`:
  - `Button.tsx`, `Card.tsx`, `Badge.tsx`, `EmptyState.tsx` (Design System padronizado).
- `src/contexts/`:
  - `AuthContext.tsx` (sessão persistente por `hub_familiar_session_user`, UUID determinístico por e-mail).
  - `FamilyContext.tsx` (categorias `folders` via `/api/db`, conexões familiares).
  - `AccessibilityContext.tsx` (`Fonte A+` e `Alto Contraste` em `localStorage`).
- `src/pages/`:
  - `/login` → `LoginPage.tsx` (Primeiro acesso com senha mestra / convite).
  - `/apresentacao` → `LandingPage.tsx` (página cinematográfica com 60 frames WebP em `public/frames/`).
  - `/agenda` → `AgendaPage.tsx` (protegida).
  - `/financeiro` → `FinanceiroPage.tsx` + `BudgetModule.tsx` (protegida).
  - `/saude` → `SaudePage.tsx` (protegida).
  - `/documentos` → `DocumentosPage.tsx` (protegida).
  - `/assistente` → `AssistentePage.tsx` (protegida).
  - `/simples` → `ModoSimplificadoPage.tsx`.
- **PWA:** `public/manifest.webmanifest`, `public/icon.svg`, `public/sw.js`.

---

## 3. Banco de Dados (Neon Postgres)
Tabelas existentes no schema `public` (todas com RLS habilitado):
1. `app_users`
2. `family_invites`
3. `family_members`
4. `family_connections`
5. `folders`
6. `agenda_items` (núcleo central: `source_type`, `source_id`, `location`, `recurrence_end_type`, `recurrence_end_date`, `recurrence_count`, `shared_from_user_id`, `shared_from_label`, `origin_event_id`)
7. `agenda_item_participants`
8. `event_share_requests`
9. `financial_entries` (`payment_method`, `paid_at`, `receipt_url`, `portal_url`, `portal_login`, `portal_password`, `is_shared_house`)
10. `budget_transactions`
11. `health_appointments` (`reimbursement_eligible`, `reimbursement_amount`, `reimbursement_status`, `reimbursement_receipt_url`)
12. `health_medications`
13. `health_records`
14. `health_doctors`

---

## 4. Segurança e Variáveis de Ambiente
- **Variáveis públicas (`VITE_*`):** `VITE_NEON_AUTH_URL`, `VITE_NEON_DATA_API_URL`.
- **Variáveis privadas (somente backend):** `DATABASE_URL`, `GEMINI_API_KEY`, `ADMIN_BOOTSTRAP_PASSWORD`.
- `.env` está listado no `.gitignore` e não é versionado.
