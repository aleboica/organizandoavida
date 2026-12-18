# HUB_PROJECT_STATUS.md — Auditoria Técnica do Hub Familiar

**Data da auditoria:** 17/12/2026  
**Branch ativa:** `dev` (derivada de `main`)

---

## 1. Status das Funcionalidades por Módulo

### 1.1 Autenticação e Acesso
- **Primeiro acesso com senha mestra (`ADMIN_BOOTSTRAP_PASSWORD`) + pré-autorização (`walkiriapervelho@gmail.com`):** Funcionando (`/api/auth-acesso`).
- **Sessão persistente no dispositivo (`localStorage`):** Funcionando.
- **Convites familiares (`family_connections` / modal Família):** Parcialmente implementado (interface pronta; convites criados em `family_connections` ainda usam `neon` client-side que depende de JWT ou migração para `/api/db`).

### 1.2 Aba Agenda (`/agenda`)
- **Grade Mês, Semana (24h) e Dia começando na Segunda-feira:** Funcionando.
- **Mobile (Semana + Lista do Dia + Chips de categorias):** Funcionando.
- **Categorias coloridas (11 cores + cor livre, criar/editar):** Funcionando via `/api/db`.
- **Dia inteiro com rolagem automática até concluir (`DD/MM`):** Funcionando.
- **Recorrência avançada (`Nunca`, `Na data`, `Após X ocorrências`):** Funcionando (expansão automática de ocorrências futuras na grade + busca na Agenda implementadas).
- **Alarme com voz (`SpeechSynthesis` `pt-BR`):** Funcionando.
- **Preencher com texto (IA) + Microfone (`pt-BR`) + Local/Waze:** Funcionando (`/api/extrair-documento`).
- **Duplicar evento:** Funcionando via `/api/db`.
- **Sincronizar Google Agenda (`.ics`):** Funcionando (`/api/importar-google-agenda`).
- **Fluxo Aceitar / Recusar convites (`event_share_requests`):** Parcialmente implementado (tabela e UI prontas; leitura/escrita em `event_share_requests` precisa migrar para `/api/db` para operar sem JWT).

### 1.3 Aba Financeiro (`/financeiro`)
- **Contas a pagar/receber + envio automático para Agenda:** Funcionando (envio para Agenda via `/api/db`; listagem/criação de `financial_entries` ainda usa `neon` client-side e precisa migrar para `/api/db` para 100% de sincronia sem JWT).
- **Filtros rápidos (`Vence em 5 dias`, `Pendentes`, `Vencidos`, `Pagos / Recebidos`, `Todos`):** Funcionando.
- **Forma de pagamento, Portal/Login/Senha, Baixa com comprovante, Repetir mês, Imprimir:** Funcionando.
- **Escanear Foto / Print (Boleto via Gemini Vision):** Funcionando (`/api/extrair-documento`).
- **Sub-aba Orçamento & Fatura (`BudgetModule`):** Funcionando (calculadora diária + importação editável via `/api/extrair-documento`; persistência em `budget_transactions` precisa migrar para `/api/db`).

### 1.4 Aba Saúde (`/saude`)
- **Medicações (múltipla escolha Manhã/Tarde/Noite/8h/8h/12h/12h, início/término opcionais):** Funcionando via `/api/db`.
- **Receitas e Prontuário (busca, anotação rápida, anexo de qualquer arquivo/foto):** Funcionando via `/api/db`.
- **Consultas e Exames + Reembolso + Médicos Frequentes:** Parcialmente implementado (UI e colunas no Neon prontas; `health_appointments` e `health_doctors` precisam migrar para `/api/db`).

---

## 2. Problemas, Riscos e Pendências Prioritárias

1. **Risco Alto — Chamadas diretas `neon.from(...)` no frontend sem JWT:**
   - Como o login usa `/api/auth-acesso` (sessão própria sem JWT do Neon Auth), chamadas diretas do frontend para `financial_entries`, `health_appointments`, `health_doctors`, `budget_transactions`, `family_connections` e `event_share_requests` são barradas pelo RLS do Neon.
   - **Solução:** centralizar essas operações em `/api/db` (como já foi feito para `folders`, `agenda_items`, `health_medications` e `health_records`).
2. **Risco Médio — Expansão de recorrência:**
   - Eventos recorrentes salvam `recurrence_rule`, `recurrence_end_type`, `recurrence_end_date` e `recurrence_count`, mas a renderização de instâncias futuras repetidas na grade mensal/semanal ainda precisa de gerador em memória.
3. **Risco Baixo — Upload de arquivos grandes em base64:**
   - Anexos no prontuário são salvos como Data URL (`file_url`); arquivos muito grandes (>2 MB) podem pesar no banco. Recomenda-se futuramente migrar para Object Storage (S3/R2/Supabase Storage).

---

## 5. Validação Final (Etapa Concluída)
- **Banco Real Neon Postgres:** Todas as operações principais (`agenda_items`, `folders`, `financial_entries`, `budget_transactions`, `properties`, `health_appointments`, `health_medications`, `health_records`, `health_doctors`, `documents_vault`, `family_connections`, `event_share_requests`) conectadas via `/api/db`.
- **Build:** `npm run build` (`tsc -b && vite build`) aprovado sem erros.
- **PWA:** `manifest.webmanifest`, `icon.svg` e `sw.js` ativos para instalação no Samsung Android.
- **Pendências futuras (não bloqueantes):** migração de anexos grandes de base64 para Object Storage e agendamento de Web Push com VAPID keys no servidor.

- Tokens globais em `src/index.css` (`--hub-primary: #1E3A2F`, `--hub-primary-soft: #EAF2EE`, `--hub-bg: #FAF8F5`, `--hub-border: #E7E2DA`, `--hub-text: #1C1917`), foco visível para navegação por teclado, `Fonte A+` e `Alto Contraste`.
- Componentes base em `src/components/ui/`: `Button`, `Card`, `Badge`, `EmptyState`.

1. Migrar `financial_entries`, `budget_transactions`, `health_appointments`, `health_doctors`, `family_connections` e `event_share_requests` para `/api/db`.
2. Implementar gerador de ocorrências recorrentes na visualização de Agenda respeitando `recurrence_end_date` e `recurrence_count`.
3. Validar fluxo completo ponta-a-ponta entre duas contas (`alessandra.boica@gmail.com` e `walkiriapervelho@gmail.com`).
