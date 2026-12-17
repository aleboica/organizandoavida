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
    const { tipo, texto } = req.body || {}
    if (!texto || (tipo !== 'boleto' && tipo !== 'consulta')) {
      return res.status(400).json({ error: 'Parâmetros inválidos.' })
    }

    const ai = new GoogleGenAI({ apiKey })

    if (tipo === 'boleto') {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `Extraia os dados deste boleto ou e-mail de cobrança:\n\n${texto}`,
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

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Extraia os dados desta consulta ou exame médico:\n\n${texto}`,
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
  } catch (err) {
    console.error('Erro na extração com Gemini:', err)
    return res.status(500).json({ error: 'Falha ao processar documento com IA.' })
  }
}
