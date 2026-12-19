import { neon } from '@neondatabase/serverless'
import { GoogleGenAI } from '@google/genai'

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' })
  }

  const apiKey = process.env.GEMINI_API_KEY
  const dbUrl = process.env.DATABASE_URL
  if (!apiKey || !dbUrl) {
    return res.status(500).json({ error: 'GEMINI_API_KEY ou DATABASE_URL não configuradas.' })
  }

  try {
    const { userId, question } = req.body || {}
    if (!userId || !question) {
      return res.status(400).json({ error: 'userId e question são obrigatórios.' })
    }

    const sql = neon(dbUrl)
    const [agenda, financial, appointments, medications, documents] = await Promise.all([
      sql`SELECT title, start_at, all_day, is_completed, location FROM public.agenda_items WHERE user_id = ${userId} ORDER BY start_at ASC LIMIT 40`,
      sql`SELECT title, type, amount, due_date, status FROM public.financial_entries WHERE user_id = ${userId} ORDER BY due_date ASC LIMIT 30`,
      sql`SELECT doctor_name, specialty, appointment_at, status FROM public.health_appointments WHERE user_id = ${userId} ORDER BY appointment_at ASC LIMIT 20`,
      sql`SELECT name, dosage, schedule_times, end_date FROM public.health_medications WHERE user_id = ${userId} LIMIT 20`,
      sql`SELECT title, category, expiry_date FROM public.documents_vault WHERE user_id = ${userId} LIMIT 20`,
    ])

    const ai = new GoogleGenAI({ apiKey })
    const prompt = `Você é o Assistente IA privado do Hub Familiar. Hoje é ${new Date().toLocaleDateString(
      'pt-BR'
    )}.
Responda de forma clara, objetiva e em português usando APENAS os dados reais deste usuário abaixo. Se não encontrar algo, diga claramente.

DADOS DO USUÁRIO:
- Agenda: ${JSON.stringify(agenda)}
- Financeiro: ${JSON.stringify(financial)}
- Consultas: ${JSON.stringify(appointments)}
- Medicações: ${JSON.stringify(medications)}
- Documentos: ${JSON.stringify(documents)}

PERGUNTA: ${question}`

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
    })

    return res.status(200).json({ answer: response.text || 'Sem resposta no momento.' })
  } catch (err) {
    console.error('Erro em /api/assistente:', err)
    return res.status(500).json({ error: 'Falha ao consultar o Assistente IA.' })
  }
}
