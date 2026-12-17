# Prompt 7 — Revisão de Segurança, Acessibilidade e Deploy (Hub Familiar)

Você é um engenheiro de cibersegurança responsável por revisar e preparar o projeto **"Hub Familiar"** para produção.

# OBJETIVO

Garantir que o projeto está correto, seguro, acessível e pronto para deploy na Vercel, validando código, banco de dados Neon, variáveis de ambiente, Git e build antes de publicar.

# VERIFICAÇÃO DO PROJETO

## 1. Estrutura geral e build

- Todos os arquivos essenciais existem (`package.json`, `vite.config.ts`, `index.html`, `src/App.tsx`, `vercel.json`, `.gitignore`, `.env.example`)
- O arquivo `vercel.json` contém o rewrite de SPA sem interceptar `/api/*` (`"source": "/((?!api/).*)"` → `"destination": "/index.html"`)
- Executar `npm run lint` e `npm run build` (`tsc -b && vite build`) sem erros

## 2. Integração com Neon e Segurança

- Conexão via `VITE_NEON_AUTH_URL` e `VITE_NEON_DATA_API_URL`
- **RLS (Row Level Security)** habilitado e validado em todas as 7 tabelas (`family_members`, `folders`, `agenda_items`, `financial_entries`, `health_appointments`, `health_medications`, `health_records`) com políticas `auth.uid() = user_id`
- `GEMINI_API_KEY` usada **apenas** no backend (`api/extrair-documento.ts`), nunca exposta com `VITE_*`
- Nenhuma chave privada ou `DATABASE_URL` hardcoded ou versionada
- `.env` listado no `.gitignore` e não rastreado (`git ls-files .env`)
- Domínio de produção cadastrado nos **Trusted Domains** do Neon Auth na branch `production`

## 3. Validação Funcional e Acessibilidade

- Sincronização bidirecional funcionando entre **Agenda ↔ Financeiro** e **Agenda ↔ Saúde**
- Regra visual de atraso na Agenda (card esmaecido quando `start_at` passou e `!is_completed`)
- Modo **Fonte Ampliada** e **Alto Contraste** funcionando em todas as 3 abas (mobile e desktop)

# DEPLOY — PASSO A PASSO

Se tudo estiver correto, verificar `git status`, gerar mensagem de commit no padrão Conventional Commits (`feat: ...` ou `chore: ...`) e orientar o usuário a enviar para o GitHub e configurar `VITE_NEON_AUTH_URL`, `VITE_NEON_DATA_API_URL` e `GEMINI_API_KEY` nas variáveis de ambiente da Vercel.
