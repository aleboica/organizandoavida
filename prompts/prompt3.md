# Prompt 3 — Shell Principal, Filtros Globais e Aba Agenda

Agora vamos criar a estrutura principal do **Hub Familiar** (mobile-first e desktop) e a **Aba Agenda**, que é o núcleo central de tarefas e eventos do sistema.

## Layout e Navegação

- **3 Abas Principais** sempre acessíveis (barra inferior no mobile e menu lateral/superior no desktop):
  1. **Agenda**
  2. **Financeiro**
  3. **Saúde**
- **Filtros Globais no Topo:**
  - Seletor de **Membro da Família** ("Todos" ou membro específico da tabela `family_members`, com opção rápida de gerenciar membros)
  - Filtro rápido de **Pastas Coloridas** (exibir/ocultar pastas)
  - Botão de **Acessibilidade** (Fonte Ampliada / Alto Contraste) e botão de Sair

## Aba Agenda (Estilo Google Agenda + Tarefas)

- **Visualizações:** alternância entre **Dia**, **Semana** e **Mês**, com **linha indicadora do horário atual** nas visualizações de Dia e Semana
- **Comportamento de Tarefa:** todo compromisso (manual, financeiro ou saúde) entra no formato de tarefa com checkbox de **Concluir** (`is_completed`)
- **Regra Visual de Atraso:** se o horário agendado (`start_at`) já passou e o item ainda não foi concluído (`!is_completed`), o card deve ficar automaticamente **mais claro / esmaecido** (opacidade reduzida / tom suave, estilo Google Agenda para tarefas pendentes/atrasadas)
- **Pastas / Calendários Coloridos:**
  - Criação ilimitada de pastas com nome e cor personalizada (`folders`)
  - Cada card na Agenda exibe a cor da sua pasta
  - Filtros rápidos para exibir ou ocultar cada pasta
- **Criação e Edição de Compromisso/Tarefa:**
  - Título, descrição, data e horário (`start_at`, `end_at`, opção dia inteiro)
  - Vínculo opcional com **Membro da Família** e **Pasta Colorida**
  - **Recorrência personalizada:** nenhuma, diária, dias específicos da semana, mensal ou a cada X horas
  - **Alarmes/Notificações:** configurável (ex: na hora, 15 min antes, 1h antes) com suporte a notificação do navegador quando permitido
  - **Sincronização com Google Agenda:** botão/opção para exportar ou vincular evento ao Google Agenda (via link `calendar.google.com/calendar/render` ou integração configurável)

## Regras importantes

- Todos os dados devem ser carregados e salvos no Neon em tempo real, respeitando os filtros globais de Membro e Pasta
- Ao marcar/desmarcar **Concluir** na Agenda, atualizar `is_completed` e `completed_at` no Neon e sincronizar o status com o registro de origem se `source_type` for `'financial'` ou `'health_appointment'`
