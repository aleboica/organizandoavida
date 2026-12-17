# Prompt 5 — Aba Saúde (Consultas, Medicações e Prontuário Histórico)

Agora vamos implementar a **Aba Saúde** do **Hub Familiar**, organizada por **Membro da Família** (respeitando o seletor global no topo).

## Estrutura da Aba Saúde (Sub-abas ou Seções Claras)

### 1. Consultas e Exames (`health_appointments`)
- Botão **"Nova Consulta / Exame"** e botão **"Importar de E-mail"** (a extração via IA será implementada no Prompt 6)
- Formulário com: Membro da Família, Médico, Especialidade, Local, Data e Hora (`appointment_at`), Preparo (`preparation_notes`), Pasta (padrão: pasta `Saúde`)
- **Integração Bidirecional com a Agenda:**
  - Ao cadastrar/editar uma consulta, criar/atualizar automaticamente um item em `agenda_items` (`source_type = 'health_appointment'`, `source_id = appointment.id`, com alarme).
  - Concluir na Agenda marca a consulta como `completed` e vice-versa.

### 2. Controle de Medicações (`health_medications`)
- Gestão de medicamentos por membro da família:
  - Nome do medicamento, Dosagem (ex: `50mg`, `1 comprimido`)
  - Horários (`schedule_times`, ex: `08:00`, `20:00`)
  - Tipo de uso: **Uso Contínuo** ou **Período Determinado / Desmame** (com data de início, data de término e instruções de desmame)
  - Status Ativo/Inativo
- **Integração com a Agenda:** ao salvar uma medicação ativa, gerar os horários correspondentes na `agenda_items` (`source_type = 'health_medication'`, `source_id = medication.id`) na pasta `Saúde`, com recorrência diária nos horários definidos.

### 3. Receitas, Prontuários e Histórico Completo (`health_records`)
- Armazenamento organizado por membro da família:
  - Tipo: Receita médica (`prescription`), Pedido de exame (`exam_request`), Resultado de exame (`exam_result`) ou Anotação clínica (`clinical_note`)
  - Título, Data, Descrição/Observações e anexo/link (`file_url`)
- Exibição em **linha do tempo cronológica decrescente** (mais recente primeiro), com filtro rápido por membro e por tipo de registro.

## Design e Acessibilidade

- Seguir o padrão visual limpo do **Hub Familiar**, com suporte total ao modo **Fonte Ampliada** e **Alto Contraste** para facilitar a leitura de horários de remédios e receitas por idosos.
