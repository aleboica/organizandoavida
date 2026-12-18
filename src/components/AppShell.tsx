import { useState, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { Bot, Calendar, Check, FolderLock, HeartPulse, LogOut, Users, Wallet } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useFamily } from '../contexts/FamilyContext'

export function AppShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth()
  const { connections, addConnection, acceptConnection } = useFamily()

  const [showFamilyModal, setShowFamilyModal] = useState(false)
  const [connEmail, setConnEmail] = useState('')
  const [connNickname, setConnNickname] = useState('')

  async function handleAddConnection(e: React.FormEvent) {
    e.preventDefault()
    if (!connEmail.trim() || !connNickname.trim()) return
    await addConnection(connEmail.trim(), connNickname.trim())
    setConnEmail('')
    setConnNickname('')
  }

  const navItems = [
    { to: '/agenda', label: 'Agenda', icon: Calendar },
    { to: '/financeiro', label: 'Financeiro', icon: Wallet },
    { to: '/saude', label: 'Saúde', icon: HeartPulse },
    { to: '/documentos', label: 'Cofre', icon: FolderLock },
    { to: '/assistente', label: 'Assistente IA', icon: Bot },
  ]

  return (
    <div className="min-h-screen text-zinc-900 flex flex-col pb-20 md:pb-0">
      <header className="border-b border-white/60 bg-white/80 backdrop-blur-lg sticky top-0 z-30 shadow-[0_4px_20px_-10px_rgba(15,76,92,0.08)]">
        <div className="mx-auto max-w-7xl h-14 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-8 h-full">
            <span className="inline-flex items-center gap-2 text-sm font-bold tracking-tight text-[#0F4C5C]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#6EE7B7]" />
              Hub Familiar
            </span>

            <nav className="hidden md:flex items-center gap-6 h-full">
              {navItems.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-2 h-full border-b-2 text-sm font-medium transition-colors duration-150 ${
                      isActive
                        ? 'border-[#0F4C5C] text-[#0F4C5C]'
                        : 'border-transparent text-zinc-500 hover:text-zinc-900'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" strokeWidth={1.75} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-1.5">
            <NavLink
              to="/simples"
              className="hidden sm:inline-flex h-9 items-center rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
            >
              Modo Simples
            </NavLink>
            <button
              type="button"
              onClick={() => setShowFamilyModal(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 transition-colors duration-150 cursor-pointer"
            >
              <Users className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Família</span>
            </button>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 transition-colors duration-150 cursor-pointer"
              title="Sair"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>

      {showFamilyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/30 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-semibold tracking-tight text-zinc-900 mb-1">
              Conexões Familiares
            </h3>
            <p className="text-xs text-zinc-500 mb-4">
              Adicione familiares pelo e-mail para enviar eventos diretamente para a agenda deles.
            </p>

            <form onSubmit={handleAddConnection} className="space-y-2.5 mb-4">
              <input
                type="email"
                required
                placeholder="E-mail do familiar"
                value={connEmail}
                onChange={(e) => setConnEmail(e.target.value)}
                className="w-full h-10 rounded-md border border-zinc-200 px-3 text-sm text-zinc-900 focus:border-zinc-400 focus:outline-none"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="Apelido (ex: Mãe, Filha)"
                  value={connNickname}
                  onChange={(e) => setConnNickname(e.target.value)}
                  className="flex-1 h-10 rounded-md border border-zinc-200 px-3 text-sm text-zinc-900 focus:border-zinc-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-10 rounded-md bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  Convidar
                </button>
              </div>
            </form>

            <div className="divide-y divide-zinc-100 max-h-48 overflow-y-auto">
              {connections.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-4">
                  Nenhum familiar conectado ainda.
                </p>
              ) : (
                connections.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div>
                      <span className="font-medium text-zinc-900">{c.nickname}</span>
                      <span className="ml-2 text-xs text-zinc-500">{c.connected_email}</span>
                    </div>
                    {c.status === 'pending' && c.user_id !== user?.id ? (
                      <button
                        type="button"
                        onClick={() => acceptConnection(c.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white cursor-pointer"
                      >
                        <Check className="h-3 w-3" strokeWidth={1.75} /> Aceitar
                      </button>
                    ) : (
                      <span className="text-xs text-zinc-500">
                        {c.status === 'accepted' ? 'Conectado' : 'Pendente'}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowFamilyModal(false)}
                className="h-9 rounded-md border border-zinc-200 px-3.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Navegação Mobile Inferior */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-white/60 bg-white/85 backdrop-blur-lg flex justify-around py-2 shadow-[0_-4px_20px_-10px_rgba(15,76,92,0.1)]">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 px-3 py-1 text-xs font-medium ${
                isActive ? 'text-zinc-900' : 'text-zinc-400'
              }`
            }
          >
            <Icon className="h-5 w-5" strokeWidth={1.75} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
