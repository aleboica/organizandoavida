import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Calendar, HeartPulse, ShieldCheck, Wallet } from 'lucide-react'

const TOTAL_FRAMES = 60

export function LandingPage() {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const imagesRef = useRef<HTMLImageElement[]>([])
  const [currentFrame, setCurrentFrame] = useState(0)

  useEffect(() => {
    const imgs: HTMLImageElement[] = []
    for (let i = 1; i <= TOTAL_FRAMES; i++) {
      const img = new Image()
      img.src = `/frames/frame_${String(i).padStart(3, '0')}.webp`
      if (i === 1) {
        img.onload = () => {
          const canvas = canvasRef.current
          const ctx = canvas?.getContext('2d')
          if (canvas && ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
          }
        }
      }
      imgs.push(img)
    }
    imagesRef.current = imgs
  }, [])

  useEffect(() => {
    function onScroll() {
      const el = containerRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const scrollable = el.offsetHeight - window.innerHeight
      if (scrollable <= 0) return
      const progress = Math.min(1, Math.max(0, -rect.top / scrollable))
      const frameIdx = Math.min(TOTAL_FRAMES - 1, Math.floor(progress * TOTAL_FRAMES))
      setCurrentFrame(frameIdx)

      const img = imagesRef.current[frameIdx]
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      if (img && img.complete && canvas && ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const momentIndex = currentFrame < 20 ? 0 : currentFrame < 40 ? 1 : 2
  const moments = [
    {
      kicker: 'HUB FAMILIAR · SÃO PAULO',
      title: 'Da calma de uma mesa organizada à clareza de um único lugar.',
      desc: 'Agenda, Financeiro e Saúde integrados em uma interface serena, feita para você e sua família.',
    },
    {
      kicker: 'AGENDA & COMPARTILHAMENTO',
      title: 'Cada membro com sua conta privada. Compromissos enviados com um clique.',
      desc: 'Grade aberta começando na segunda-feira, categorias coloridas e selo claro de quem enviou (De: Mãe).',
    },
    {
      kicker: 'FINANCEIRO & SAÚDE',
      title: 'Boletos e consultas lidos por foto ou print, direto na Agenda.',
      desc: 'Escaneie uma imagem ou PDF, revise os dados e acompanhe vencimentos, medicações e histórico médico.',
    },
  ]

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917]">
      {/* Topbar Minimalista */}
      <header className="fixed top-0 inset-x-0 z-40 border-b border-[#E7E2DA]/80 bg-[#FAF8F5]/90 backdrop-blur-md">
        <div className="mx-auto max-w-6xl h-14 px-4 sm:px-6 flex items-center justify-between">
          <span className="text-sm font-semibold tracking-tight">Hub Familiar</span>
          <Link
            to="/agenda"
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#1E3A2F] px-3.5 text-xs font-medium text-white hover:bg-[#162B23] transition-colors"
          >
            <span>Abrir Aplicativo</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </Link>
        </div>
      </header>

      {/* Hero com Scroll de Vídeo */}
      <section ref={containerRef} className="relative h-[260vh] pt-14">
        <div className="sticky top-14 h-[calc(100vh-3.5rem)] w-full overflow-hidden flex items-center justify-center bg-[#1C1917]">
          <canvas
            ref={canvasRef}
            width={1280}
            height={720}
            className="h-full w-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1C1917]/80 via-[#1C1917]/20 to-transparent" />

          <div className="absolute bottom-10 left-4 right-4 sm:left-10 sm:right-auto max-w-xl rounded-lg border border-white/15 bg-[#1C1917]/75 backdrop-blur-md p-6 text-white">
            <p className="text-[11px] font-medium uppercase tracking-widest text-stone-300 mb-2">
              {moments[momentIndex].kicker}
            </p>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight leading-snug mb-2">
              {moments[momentIndex].title}
            </h1>
            <p className="text-sm text-stone-300 leading-relaxed">{moments[momentIndex].desc}</p>
          </div>
        </div>
      </section>

      {/* Seções do Aplicativo */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-20 space-y-12">
        <div className="grid gap-6 md:grid-cols-3">
          <div className="rounded-lg border border-[#E7E2DA] bg-white p-6">
            <Calendar className="h-5 w-5 text-[#1E3A2F] mb-3" strokeWidth={1.75} />
            <h2 className="text-base font-semibold mb-1.5">Agenda Inteligente</h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Grade mensal e semanal começando na segunda-feira, arrastar eventos, recorrência com
              término definido e alarme com voz.
            </p>
          </div>
          <div className="rounded-lg border border-[#E7E2DA] bg-white p-6">
            <Wallet className="h-5 w-5 text-[#1E3A2F] mb-3" strokeWidth={1.75} />
            <h2 className="text-base font-semibold mb-1.5">Financeiro Sincronizado</h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Contas a pagar e receber com leitura automática de boletos por foto, print ou PDF,
              enviando o vencimento direto para a Agenda.
            </p>
          </div>
          <div className="rounded-lg border border-[#E7E2DA] bg-white p-6">
            <HeartPulse className="h-5 w-5 text-[#1E3A2F] mb-3" strokeWidth={1.75} />
            <h2 className="text-base font-semibold mb-1.5">Saúde & Prontuário</h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Consultas com leitura de comprovantes por foto, controle de medicações e histórico
              clínico organizado.
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-[#E7E2DA] bg-white p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 text-[#1E3A2F] mt-0.5 shrink-0" strokeWidth={1.75} />
            <div>
              <h3 className="text-base font-semibold">Privacidade e Acessibilidade</h3>
              <p className="text-sm text-stone-600">
                Contas individuais isoladas, opção de Fonte A+ e Alto Contraste para leitura
                confortável.
              </p>
            </div>
          </div>
          <Link
            to="/agenda"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md bg-[#1E3A2F] px-5 text-sm font-medium text-white hover:bg-[#162B23] transition-colors"
          >
            <span>Entrar no Hub Familiar</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        </div>
      </section>

      <footer className="border-t border-[#E7E2DA] py-6 text-center text-xs text-stone-500">
        Hub Familiar · Organização privada de Agenda, Financeiro e Saúde
      </footer>
    </div>
  )
}
