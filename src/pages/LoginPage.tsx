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
    <div className="min-h-screen flex flex-col justify-between p-4 sm:p-6">
      <div className="flex justify-end">
        <AccessibilityBar />
      </div>

      <div className="mx-auto w-full max-w-md hub-glass-card p-7 sm:p-9">
        <div className="flex flex-col items-center text-center mb-7">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2979FF] to-[#00E5FF] text-white shadow-[0_8px_24px_-4px_rgba(41,121,255,0.55)] mb-3.5">
            <CalendarHeart className="h-6 w-6" strokeWidth={1.75} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F4F7FF]">Hub Familiar</h1>
          <p className="text-xs text-[#A5AEC3] mt-1">
            Acesso privado · Agenda, Financeiro e Saúde
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-md border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="name" className="block text-xs font-medium text-stone-700 mb-1">
              Seu nome (opcional)
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Alessandra ou Mãe"
              className="w-full h-10 rounded-md border border-zinc-200 px-3 text-sm text-[#1C1917] focus:border-zinc-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="email" className="block text-xs font-medium text-stone-700 mb-1">
              E-mail
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seuemail@exemplo.com"
              className="w-full h-10 rounded-md border border-zinc-200 px-3 text-sm text-[#1C1917] focus:border-zinc-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-medium text-stone-700 mb-1">
              Senha de ativação (administradora)
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite a senha mestra (se administradora)"
                className="w-full h-10 rounded-md border border-zinc-200 px-3 pr-10 text-sm text-[#1C1917] focus:border-zinc-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                aria-label="Mostrar ou ocultar senha"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-stone-500">
              Familiar convidado pode entrar apenas com o e-mail autorizado pela administradora.
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-xl bg-gradient-to-r from-[#2979FF] to-[#00E5FF] px-4 text-sm font-semibold text-[#080A12] shadow-[0_8px_24px_-4px_rgba(41,121,255,0.5)] hover:opacity-95 disabled:opacity-60 transition-all cursor-pointer"
          >
            {submitting ? 'Verificando...' : 'Entrar / Ativar Acesso'}
          </button>
        </form>
      </div>

      <div className="text-center text-xs text-stone-400">Hub Familiar</div>
    </div>
  )
}
