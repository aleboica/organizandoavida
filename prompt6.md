# Prompt 6 — Inteligência Artificial: Conciliação de Boletos e E-mail para Consulta

Você é um desenvolvedor full-stack sênior especializado em React, Neon, Vercel Serverless Functions e integração de LLMs. Sua tarefa é implementar a extração inteligente via IA no **Hub Familiar** para:
1. **Conciliação de Boletos por E-mail / PDF** (Aba Financeiro)
2. **E-mail / Comprovante para Consulta** (Aba Saúde)

# STACK

- React (Vite) + TypeScript + Tailwind CSS
- Neon (PostgreSQL via `@neon/neon-js`)
- Vercel Serverless Function (`api/extrair-documento.ts`)
- Google Gen AI SDK (`@google/genai`) -> Modelo: `gemini-2.5-flash`

# SERVERLESS FUNCTION: `/api/extrair-documento`

Crie a função server-side em `api/extrair-documento.ts`:

1. **Segurança:** `GEMINI_API_KEY` consumida estritamente via `process.env.GEMINI_API_KEY` no backend (nunca usar prefixo `VITE_`). Documentar `GEMINI_API_KEY=""` no `.env.example`.
2. **Roteamento na Vercel e Dev Local:**
   - Garantir no `vercel.json` que `/api/*` não seja interceptado pelo rewrite da SPA (`"source": "/((?!api/).*)"` → `"destination": "/index.html"`).
   - Configurar middleware de dev no `vite.config.ts` (ou orientar `vercel dev`) para que `POST /api/extrair-documento` funcione no `npm run dev`.
3. **Structured Outputs (`responseMimeType: "application/json"` + `responseSchema`):**
   - A função recebe `{ tipo: 'boleto' | 'consulta', texto: string }` (ou texto extraído de PDF).
   - Para `tipo === 'boleto'`, retorna JSON estrito com: `title`, `beneficiary`, `amount` (number), `due_date` (`YYYY-MM-DD`), `barcode` (linha digitável).
   - Para `tipo === 'consulta'`, retorna JSON estrito com: `doctor_name`, `specialty`, `location`, `appointment_at` (ISO 8601), `preparation_notes`.

# FLUXO NO FRONTEND

1. **Na Aba Financeiro ("Importar / Conciliar Boleto"):**
   - Modal onde o usuário cola o texto do e-mail ou sobe um PDF de boleto.
   - Envia para `/api/extrair-documento` (`tipo: 'boleto'`).
   - Preenche automaticamente o formulário de `financial_entries` para revisão do usuário antes de salvar (e ao salvar, cria automaticamente a tarefa na `agenda_items` na data de vencimento).
2. **Na Aba Saúde ("Importar de E-mail"):**
   - Modal onde o usuário cola o texto do e-mail/comprovante de agendamento.
   - Envia para `/api/extrair-documento` (`tipo: 'consulta'`).
   - Preenche automaticamente o formulário de `health_appointments` para revisão antes de salvar (e ao salvar, envia automaticamente para a `agenda_items`).
3. **Resiliência:**
   - Loading claro durante a extração e fallback amigável com `Alert` caso a IA falhe, permitindo preenchimento manual imediato.
