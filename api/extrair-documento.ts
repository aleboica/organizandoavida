import { GoogleGenAI, Type } from '@google/genai'

const GEMINI_MODEL = 'gemini-3.5-flash-lite'

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' })
  }

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY não configurada no servidor.' })
  }

  try {
    const { tipo, texto, imageBase64, mimeType } = req.body || {}
    const validTypes = ['boleto', 'consulta', 'receita', 'agenda', 'agenda_imagem', 'fatura', 'saude_inteligente', 'atividade_fisica_imagem']
    if ((!texto && !imageBase64) || !validTypes.includes(tipo)) {
      return res.status(400).json({ error: 'Parâmetros inválidos.' })
    }

    const ai = new GoogleGenAI({ apiKey })
    const parts: any[] = []

    if (imageBase64 && mimeType) {
      parts.push({
        inlineData: {
          data: imageBase64,
          mimeType,
        },
      })
    }

    if (tipo === 'atividade_fisica_imagem') {
      parts.push({
        text: `Analise esta captura de tela, foto ou PDF de histórico de atividades físicas ou check-ins (ex.: Samsung Health, Wellhub/Gympass, TotalPass, Strava ou extrato mensal de treinos).

REGRAS RIGOROSAS:
1. Extraia TODOS os treinos, aulas ou check-ins individuais claramente visíveis no arquivo dentro do array "workouts".
2. NUNCA invente datas, horários, durações, calorias ou nomes ausentes. Se um campo não estiver visível, retorne "" (para texto) ou 0 (para números).
3. Converta datas brasileiras (DD/MM/AAAA ou "27 dez") para YYYY-MM-DD (use o ano visível no print; se não houver ano visível, use o ano atual ${new Date().getFullYear()}). Horários em HH:MM (24h).
4. Padronize o nome da modalidade em português claro (ex.: "Musculação", "Pilates", "Beach Tennis", "Tênis", "Corrida", "Caminhada", "Pole Dance", "Natação", "Ciclismo", "Yoga"). Se o print for de check-in do Wellhub/Gympass ou TotalPass e mostrar apenas o nome do estúdio/academia, use o tipo de aula se visível ou o nome da atividade/estúdio e coloque o estúdio em "location".
5. Identifique a origem em "source" usando EXATAMENTE um destes valores: "Samsung Health", "Wellhub (GP)", "TotalPass (TP)" ou "Outro".
6. Se houver observações como distância (km), frequência cardíaca média ou status do check-in, inclua em "notes".
7. Se algum item estiver cortado, borrado ou com data incerta, explique brevemente em "uncertain_notes".${
          texto ? `\n\nDica/contexto adicional informado pelo usuário:\n${texto}` : ''
        }`,
      })
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detected_source: { type: Type.STRING },
              uncertain_notes: { type: Type.STRING },
              workouts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    date: { type: Type.STRING },
                    time: { type: Type.STRING },
                    duration_minutes: { type: Type.INTEGER },
                    calories: { type: Type.INTEGER },
                    location: { type: Type.STRING },
                    source: { type: Type.STRING },
                    notes: { type: Type.STRING },
                  },
                  required: ['title', 'date'],
                },
              },
            },
            required: ['workouts'],
          },
        },
      })
      const jsonText = (response.text || '{}').replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim()
      return res.status(200).json({ data: JSON.parse(jsonText) })
    }

    if (tipo === 'agenda_imagem') {
      parts.push({
        text: `Analise esta imagem, captura de tela, cartaz, convite, comunicado ou PDF para preencher um formulário de compromisso na Agenda.

REGRAS RIGOROSAS:
1. Extraia APENAS informações explicitamente visíveis no arquivo. NUNCA invente datas, horários, endereços ou nomes ausentes.
2. Se uma informação não existir ou estiver ilegível, retorne string vazia "".
3. NÃO confunda prazo de inscrição, data de pagamento ou validade de promoção com a data do evento/aula/consulta.
4. Identifique datas brasileiras (DD/MM/AAAA) e converta para YYYY-MM-DD. Horários em HH:MM (24h).
5. Só marque is_recurring = true se o documento indicar claramente encontros repetidos (ex: "todos os sábados de 08/05/2027 a 14/08/2027"). Nesse caso, informe recurrence_frequency ("weekly", "daily", "monthly" ou "yearly"), recurrence_weekdays (0=Dom, 1=Seg, 2=Ter, 3=Qua, 4=Qui, 5=Sex, 6=Sáb) e end_date como data final da série.
6. Coloque em observations TODAS as informações complementares úteis (instituição, professor/médico, links, prazos de inscrição, instruções, valores, requisitos) sem descartar nada.
7. Se houver dúvida entre duas datas ou campos ausentes/ilegíveis, explique brevemente em uncertain_notes.`,
      })
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              start_date: { type: Type.STRING },
              end_date: { type: Type.STRING },
              start_time: { type: Type.STRING },
              end_time: { type: Type.STRING },
              all_day: { type: Type.BOOLEAN },
              is_recurring: { type: Type.BOOLEAN },
              recurrence_frequency: { type: Type.STRING },
              recurrence_weekdays: { type: Type.ARRAY, items: { type: Type.INTEGER } },
              location: { type: Type.STRING },
              suggested_category: { type: Type.STRING },
              observations: { type: Type.STRING },
              uncertain_notes: { type: Type.STRING },
            },
            required: ['title', 'start_date', 'start_time', 'all_day', 'is_recurring', 'observations'],
          },
        },
      })
      const jsonText = (response.text || '{}').replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim()
      return res.status(200).json({ data: JSON.parse(jsonText) })
    }

    if (tipo === 'saude_inteligente') {
      parts.push({
        text: `Analise este documento, foto, PDF, receita, exame, atestado, prontuário ou e-mail de saúde.
Classifique-o EXATAMENTE em uma destas 10 categorias:
CONSULTA, EXAME, MEDICAMENTO, RECEITA_MEDICA, PEDIDO_EXAME, RESULTADO_EXAME, PRONTUARIO, ATESTADO, PLANO_REEMBOLSO, OUTROS.

Regras rigorosas:
- Extraia apenas informações explicitamente presentes no documento.
- NUNCA invente datas, dosagens, diagnósticos ou orientações ausentes.
- Liste em uncertain_fields os nomes dos campos importantes que estavam ausentes ou ilegíveis (ex: ["data", "dosagem"]).
- Retorne date em YYYY-MM-DD (ou string vazia se ausente) e time em HH:MM (ou string vazia se ausente).${
          texto ? `\n\nConteúdo textual:\n${texto}` : ''
        }`,
      })
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              classification: { type: Type.STRING },
              title: { type: Type.STRING },
              doctor_name: { type: Type.STRING },
              specialty: { type: Type.STRING },
              location: { type: Type.STRING },
              date: { type: Type.STRING },
              time: { type: Type.STRING },
              medication_name: { type: Type.STRING },
              dosage: { type: Type.STRING },
              frequency: { type: Type.STRING },
              prep_notes: { type: Type.STRING },
              summary: { type: Type.STRING },
              uncertain_fields: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['classification', 'title'],
          },
        },
      })
      return res.status(200).json(JSON.parse(response.text || '{}'))
    }

    if (tipo === 'boleto') {
      parts.push({
        text: `Extraia os dados deste boleto ou conta (beneficiário/título, valor numérico COM CENTAVOS, sem arredondar para inteiro (ex: R$ 1.234,56 vira 1234.56), data de vencimento YYYY-MM-DD e linha digitável):${
          texto ? `\n\n${texto}` : ''
        }`,
      })
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              beneficiary: { type: Type.STRING },
              amount: { type: Type.NUMBER },
              due_date: { type: Type.STRING },
              barcode: { type: Type.STRING },
            },
            required: ['title', 'amount', 'due_date'],
          },
        },
      })
      return res.status(200).json(JSON.parse(response.text || '{}'))
    }

    if (tipo === 'consulta') {
      parts.push({
        text: `Extraia os dados desta consulta ou exame médico (médico/profissional, especialidade, local/endereço, data/hora ISO 8601 e preparo/observações):${
          texto ? `\n\n${texto}` : ''
        }`,
      })
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              doctor_name: { type: Type.STRING },
              specialty: { type: Type.STRING },
              location: { type: Type.STRING },
              appointment_at: { type: Type.STRING },
              preparation_notes: { type: Type.STRING },
            },
            required: ['doctor_name', 'appointment_at'],
          },
        },
      })
      return res.status(200).json(JSON.parse(response.text || '{}'))
    }

    if (tipo === 'receita') {
      parts.push({
        text: `Extraia os dados desta receita médica (nome do medicamento, dosagem, horários sugeridos separados por vírgula ex: "08:00, 20:00", se é uso contínuo boolean, e observações/duração):${
          texto ? `\n\n${texto}` : ''
        }`,
      })
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              dosage: { type: Type.STRING },
              schedule_times: { type: Type.STRING },
              is_continuous: { type: Type.BOOLEAN },
              tapering_notes: { type: Type.STRING },
            },
            required: ['name', 'dosage'],
          },
        },
      })
      return res.status(200).json(JSON.parse(response.text || '{}'))
    }

    if (tipo === 'fatura') {
      parts.push({
        text: `Extraia todos os lançamentos desta fatura de cartão de crédito ou extrato bancário (ignorar pagamento de fatura anterior). Retorne um objeto JSON com o array "items", onde cada item tem: date (YYYY-MM-DD), description, amount (number positivo COM CENTAVOS, sem arredondar para inteiro; ex: R$ 45,90 vira 45.9), account_type ("credit" ou "debit"), category (ex: Alimentação, Saúde, Transporte, Casa, Lazer, Outros) e subcategory:${
          texto ? `\n\n${texto}` : ''
        }`,
      })
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    date: { type: Type.STRING },
                    description: { type: Type.STRING },
                    amount: { type: Type.NUMBER },
                    account_type: { type: Type.STRING },
                    category: { type: Type.STRING },
                    subcategory: { type: Type.STRING },
                  },
                  required: ['date', 'description', 'amount'],
                },
              },
            },
            required: ['items'],
          },
        },
      })
      return res.status(200).json(JSON.parse(response.text || '{"items":[]}'))
    }

    // tipo === 'agenda'
    parts.push({
      text: `Data/hora atual de referência: ${new Date().toISOString()}. Converta esta frase em um compromisso de agenda.
Regra importante: considere o compromisso principal como "title". Se mencionar hora, preencha start_at e end_at (1h padrão). Se mencionar local/endereço, preencha "location". Se for apenas uma tarefa simples sem horário específico (ex: "ligar mae", "comprar pão"), defina all_day: true, is_todo: true e start_at para hoje:\n\n${texto}`,
    })
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [{ role: 'user', parts }],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            location: { type: Type.STRING },
            start_at: { type: Type.STRING },
            end_at: { type: Type.STRING },
            all_day: { type: Type.BOOLEAN },
            is_todo: { type: Type.BOOLEAN },
          },
          required: ['title', 'start_at'],
        },
      },
    })
    return res.status(200).json(JSON.parse(response.text || '{}'))
  } catch (err: any) {
    console.error('Erro na extração com Gemini:', err?.status, err?.message || err)
    return res.status(500).json({
      error: 'Não foi possível analisar este arquivo. Tente novamente ou envie outra imagem.',
    })
  }
}
