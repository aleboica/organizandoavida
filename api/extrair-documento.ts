import { GoogleGenAI, Type } from '@google/genai'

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
    const validTypes = ['boleto', 'consulta', 'receita', 'agenda', 'fatura', 'saude_inteligente']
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
        model: 'gemini-2.5-flash',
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
        text: `Extraia os dados deste boleto ou conta (beneficiário/título, valor numérico, data de vencimento YYYY-MM-DD e linha digitável):${
          texto ? `\n\n${texto}` : ''
        }`,
      })
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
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
        model: 'gemini-2.5-flash',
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
        model: 'gemini-2.5-flash',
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
        text: `Extraia todos os lançamentos desta fatura de cartão de crédito ou extrato bancário (ignorar pagamento de fatura anterior). Retorne um objeto JSON com o array "items", onde cada item tem: date (YYYY-MM-DD), description, amount (number positivo), account_type ("credit" ou "debit"), category (ex: Alimentação, Saúde, Transporte, Casa, Lazer, Outros) e subcategory:${
          texto ? `\n\n${texto}` : ''
        }`,
      })
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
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
      model: 'gemini-2.5-flash',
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
  } catch (err) {
    console.error('Erro na extração com Gemini:', err)
    return res.status(500).json({ error: 'Falha ao processar documento com IA.' })
  }
}
