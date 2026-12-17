# Prompt 4 — Aba Financeiro (Contas a Pagar/Receber + Integração com Agenda)

Agora vamos implementar a **Aba Financeiro** do **Hub Familiar**, focada em conciliação simples e fluxo de contas da família.

## Funcionalidades Principais

### 1. Resumo Rápido
- Cards no topo exibindo: **Total a Pagar (Pendente)**, **Total a Receber (Pendente)** e **Saldo Previsto**, respeitando o filtro global de **Membro da Família** (quando selecionado).

### 2. Contas a Pagar e Receber (`financial_entries`)
- Listagem clara com filtro por tipo (`Todas`, `A Pagar`, `A Receber`) e status (`Pendente`, `Pago/Recebido`)
- Cada item exibe: título, beneficiário, valor formatado em `R$`, data de vencimento, membro vinculado, badge de status e botão rápido de **Dar Baixa** (marcar como Pago/Recebido)
- **Formulário / Modal "Nova Conta":**
  - Tipo: Saída (`payable`) ou Entrada (`receivable`)
  - Título e Beneficiário
  - Valor (`R$`) e Data de vencimento
  - Membro da Família (opcional) e Pasta (padrão: pasta `Financeiro`)
  - Linha digitável / código de barras (opcional)
  - Recorrência mensal (checkbox)

### 3. Botão de Conciliação por E-mail / PDF
- Deixar visível o botão **"Importar / Conciliar Boleto"** (a extração inteligente via IA será implementada no Prompt 6; por enquanto pode abrir o modal com preenchimento manual ou placeholder).

## Integração Bidirecional com a Agenda (Obrigatória)

- **Ao criar ou editar uma conta** em `financial_entries`: criar ou atualizar automaticamente um registro correspondente em `agenda_items` na `due_date`, vinculado à pasta `Financeiro`, com `source_type = 'financial'`, `source_id = financial_entry.id` e alarme configurado.
- **Sincronização de status:**
  - Dar baixa na conta no **Financeiro** (`paid`/`received`) marca automaticamente o item correspondente na **Agenda** como concluído (`is_completed = true`).
  - Concluir o item na **Agenda** dá baixa automaticamente na conta no **Financeiro** (`paid` para `payable`, `received` para `receivable`).
