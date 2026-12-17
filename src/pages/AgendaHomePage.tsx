import { Calendar, HeartPulse, LogOut, Wallet } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { AccessibilityBar } from '../components/AccessibilityBar'

export function AgendaHomePage() {
  const { user, signOut } = useAuth()

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Hub Familiar</h1>
            <p className="text-xs text-slate-500">Conectado como {user?.name || user?.email}</p>
          </div>
          <div className="flex items-center gap-3">
            <AccessibilityBar />
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900 mb-2">
            Autenticação e Banco Neon configurados!
          </h2>
          <p className="text-sm text-slate-600 mb-6">
            A base do <strong>Hub Familiar</strong> (Prompts 1 e 2) está pronta. As 3 abas
            principais serão construídas nos próximos prompts:
          </p>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <Calendar className="h-6 w-6 text-emerald-700 mb-2" />
              <h3 className="font-semibold text-slate-900">1. Agenda</h3>
              <p className="text-xs text-slate-600 mt-1">
                Núcleo central com Dia/Semana/Mês, pastas coloridas e regra de atraso.
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <Wallet className="h-6 w-6 text-amber-700 mb-2" />
              <h3 className="font-semibold text-slate-900">2. Financeiro</h3>
              <p className="text-xs text-slate-600 mt-1">
                Contas a pagar/receber e conciliação de boletos sincronizada com a Agenda.
              </p>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
              <HeartPulse className="h-6 w-6 text-rose-700 mb-2" />
              <h3 className="font-semibold text-slate-900">3. Saúde</h3>
              <p className="text-xs text-slate-600 mt-1">
                Consultas, medicações e prontuário histórico por membro da família.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
