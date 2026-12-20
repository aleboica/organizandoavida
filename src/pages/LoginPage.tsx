import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { CalendarHeart, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { AccessibilityBar } from '../components/AccessibilityBar'

export function LoginPage() {
  const { user, signIn } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (user) {
    return <Navigate to="/agenda" replace />
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await signIn(email.trim(), password, name.trim() || undefined)
      navigate('/agenda', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao acessar o sistema.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="chrome-stage min-h-screen flex flex-col justify-between p-4 sm:p-6 text-[#F4F4F4]">
      <div className="flex justify-end">
        <AccessibilityBar />
      </div>

      <div className="chrome-panel mx-auto w-full max-w-md rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <span className="chrome-pill-active flex h-12 w-12 items-center justify-center rounded-2xl mb-3">
            <CalendarHeart className="h-6 w-6 text-[#08090B]" strokeWidth={2} />
          </span>
          <h1 className="text-2xl font-black tracking-[0.14em] bg-gradient-to-b from-[#FFFFFF] via-[#E8E8E8] to-[#8F949D] bg-clip-text text-transparent">
            HUB
          </h1>
          <span className="text-[10px] font-semibold tracking-[0.3em] text-[#B8BBC1]">FAMILIAR</span>
          <p className="text-xs text-[#858991] mt-2">Acesso privado · Agenda, Financeiro e Saúde</p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-[#FF334F]/50 bg-[#FF334F]/15 p-3 text-xs text-[#FF8599]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="name" className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
              Seu nome (opcional)
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Alessandra ou Mãe"
              className="chrome-input w-full h-10 rounded-lg px-3 text-sm placeholder:text-[#858991]"
            />
          </div>

          <div>
            <label htmlFor="email" className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
              E-mail
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seuemail@exemplo.com"
              className="chrome-input w-full h-10 rounded-lg px-3 text-sm placeholder:text-[#858991]"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
              Senha de ativação (administradora)
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite a senha mestra (se administradora)"
                className="chrome-input w-full h-10 rounded-lg px-3 pr-10 text-sm placeholder:text-[#858991]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B8BBC1] hover:text-white cursor-pointer"
                aria-label="Mostrar ou ocultar senha"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-[#858991]">
              Familiar convidado pode entrar apenas com o e-mail autorizado pela administradora.
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="chrome-pill-active w-full h-11 rounded-full px-4 text-sm font-extrabold uppercase tracking-wide text-[#08090B] disabled:opacity-60 transition-all cursor-pointer"
          >
            {submitting ? 'Verificando...' : 'Entrar / Ativar Acesso'}
          </button>
        </form>
      </div>

      <div className="text-center text-[11px] tracking-[0.2em] text-[#777B82]">HUB FAMILIAR</div>
    </div>
  )
}
