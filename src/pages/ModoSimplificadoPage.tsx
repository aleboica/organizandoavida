import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, HeartPulse, Mic, Volume2, Wallet } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { AccessibilityBar } from '../components/AccessibilityBar'

export function ModoSimplificadoPage() {
  const { user } = useAuth()
  const [listening, setListening] = useState(false)
  const [voiceFeedback, setVoiceFeedback] = useState('')

  function speakText(text: string) {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'pt-BR'
      u.rate = 0.92
      window.speechSynthesis.speak(u)
    }
  }

  function handleTalkToHub() {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition

    if (!SpeechRec) {
      setVoiceFeedback('Seu navegador não suporta comando de voz.')
      return
    }
    const rec = new SpeechRec()
    rec.lang = 'pt-BR'
    setListening(true)
    setVoiceFeedback('Ouvindo... fale o compromisso que deseja anotar.')
    rec.onresult = async (ev: any) => {
      const text = ev.results?.[0]?.[0]?.transcript || ''
      if (!text || !user) return
      setVoiceFeedback(`Entendido: "${text}". Salvando na sua Agenda...`)
      try {
        const aiRes = await fetch('/api/extrair-documento', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tipo: 'agenda', texto: text }),
        })
        const aiData = await aiRes.json()
        await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create_agenda',
            userId: user.id,
            payload: {
              title: aiData.title || text,
              start_at: aiData.start_at || new Date().toISOString(),
              end_at: aiData.end_at || null,
              all_day: Boolean(aiData.all_day ?? true),
              location: aiData.location || null,
              source_type: 'manual',
            },
          }),
        })
        const msg = `Compromisso salvo na sua Agenda: ${aiData.title || text}`
        setVoiceFeedback(msg)
        speakText(msg)
      } catch {
        setVoiceFeedback('Não foi possível salvar agora. Tente novamente.')
      }
    }
    rec.onerror = () => {
      setVoiceFeedback('Não foi possível acessar o microfone.')
      setListening(false)
    }
    rec.onend = () => setListening(false)
    rec.start()
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917] p-4 sm:p-8 flex flex-col justify-between">
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Hub Familiar</h1>
            <p className="text-sm text-stone-600">Olá, {user?.name || user?.email}</p>
          </div>
          <div className="flex items-center gap-2">
            <AccessibilityBar />
            <button
              type="button"
              onClick={() =>
                speakText(
                  'Bem-vinda ao Hub Familiar. Escolha Minha Agenda, Minhas Contas, Minha Saúde ou Falar com o Hub.'
                )
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 cursor-pointer"
              title="Ler opções em voz alta"
            >
              <Volume2 className="h-4 w-4" />
              <span>Ouvir</span>
            </button>
          </div>
        </div>

        {voiceFeedback && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-base font-medium text-[#1E3A2F]">
            {voiceFeedback}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Link
            to="/agenda"
            className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-[#E7E2DA] bg-white p-8 text-center shadow-xs hover:border-[#1E3A2F] transition-colors min-h-[150px]"
          >
            <Calendar className="h-10 w-10 text-[#1E3A2F]" strokeWidth={1.75} />
            <span className="text-xl font-bold tracking-tight">MINHA AGENDA</span>
          </Link>

          <Link
            to="/financeiro"
            className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-[#E7E2DA] bg-white p-8 text-center shadow-xs hover:border-[#1E3A2F] transition-colors min-h-[150px]"
          >
            <Wallet className="h-10 w-10 text-[#1E3A2F]" strokeWidth={1.75} />
            <span className="text-xl font-bold tracking-tight">MINHAS CONTAS</span>
          </Link>

          <Link
            to="/saude"
            className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-[#E7E2DA] bg-white p-8 text-center shadow-xs hover:border-[#1E3A2F] transition-colors min-h-[150px]"
          >
            <HeartPulse className="h-10 w-10 text-[#1E3A2F]" strokeWidth={1.75} />
            <span className="text-xl font-bold tracking-tight">MINHA SAÚDE</span>
          </Link>

          <button
            type="button"
            onClick={handleTalkToHub}
            className={`flex flex-col items-center justify-center gap-3 rounded-2xl border-2 p-8 text-center shadow-xs transition-colors min-h-[150px] cursor-pointer ${
              listening
                ? 'border-rose-500 bg-rose-50 text-rose-800 animate-pulse'
                : 'border-[#1E3A2F] bg-[#1E3A2F] text-white hover:bg-[#162B23]'
            }`}
          >
            <Mic className="h-10 w-10" strokeWidth={1.75} />
            <span className="text-xl font-bold tracking-tight">
              {listening ? 'OUVINDO...' : 'FALAR COM O HUB'}
            </span>
          </button>
        </div>

        <div className="text-center pt-2">
          <Link to="/agenda" className="text-sm font-medium text-stone-600 hover:underline">
            Ir para o modo completo
          </Link>
        </div>
      </div>
    </div>
  )
}
