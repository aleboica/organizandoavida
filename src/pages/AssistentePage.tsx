import { useState, type FormEvent } from 'react'
import { Bot, Mic, Send } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'

interface ChatMsg {
  role: 'user' | 'assistant'
  text: string
}

const QUICK_QUESTIONS = [
  'O que tenho para fazer hoje?',
  'Quais contas vencem esta semana?',
  'Quais medicamentos estão acabando?',
  'Quais documentos estão vencendo?',
]

export function AssistentePage() {
  const { user } = useAuth()
  const [messages, setMessages] = useState<ChatMsg[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [listening, setListening] = useState(false)

  async function askQuestion(q: string) {
    if (!user || !q.trim()) return
    const question = q.trim()
    setMessages((prev) => [...prev, { role: 'user', text: question }])
    setInput('')
    setLoading(true)
    try {
      const res = await fetch('/api/assistente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, question }),
      })
      const data = await res.json()
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: data.answer || data.error || 'Não foi possível responder.' },
      ])
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: 'Erro de conexão ao consultar o Assistente IA.' },
      ])
    } finally {
      setLoading(false)
    }
  }

  function handleVoice() {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition
    if (!SpeechRec) return
    const rec = new SpeechRec()
    rec.lang = 'pt-BR'
    setListening(true)
    rec.onresult = (ev: any) => {
      const t = ev.results?.[0]?.[0]?.transcript || ''
      if (t) askQuestion(t)
    }
    rec.onend = () => setListening(false)
    rec.start()
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    askQuestion(input)
  }

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-zinc-900">Assistente IA</h2>
        <p className="text-xs text-zinc-500">
          Pergunte sobre sua agenda, contas, medicações e documentos
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => askQuestion(q)}
            className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-700 hover:bg-zinc-50 cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="hub-glass-card p-5 min-h-[300px] max-h-[480px] overflow-y-auto space-y-3">
        {messages.length === 0 ? (
          <div className="py-12 text-center text-sm text-zinc-400 flex flex-col items-center gap-2">
            <Bot className="h-8 w-8" strokeWidth={1.5} />
            <span>Escolha uma pergunta acima ou digite abaixo para começar.</span>
          </div>
        ) : (
          messages.map((m, i) => (
            <div
              key={i}
              className={`rounded-lg p-3 text-sm whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-[#1E3A2F] text-white ml-8'
                  : 'bg-zinc-100 text-zinc-900 mr-8'
              }`}
            >
              {m.text}
            </div>
          ))
        )}
        {loading && <p className="text-xs text-zinc-500">Consultando seus dados...</p>}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Pergunte algo sobre sua rotina..."
          className="flex-1 h-10 rounded-md border border-zinc-200 bg-white px-3 text-sm"
        />
        <button
          type="button"
          onClick={handleVoice}
          className={`h-10 rounded-md border px-3 cursor-pointer ${
            listening ? 'border-rose-500 bg-rose-50 text-rose-700' : 'border-zinc-200 bg-white'
          }`}
          title="Falar pergunta"
        >
          <Mic className="h-4 w-4" />
        </button>
        <button
          type="submit"
          disabled={loading}
          className="h-10 rounded-xl bg-gradient-to-r from-[#0F4C5C] to-[#115E59] px-4 text-sm font-medium text-white shadow-[0_6px_16px_-4px_rgba(15,76,92,0.35)] cursor-pointer"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  )
}
