import { useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Bot, Calendar, Check, FolderLock, HeartPulse, LogOut, Plus, Users, Wallet } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useFamily } from '../contexts/FamilyContext'

export function AppShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth()
  const { connections, addConnection, acceptConnection } = useFamily()
  const location = useLocation()
  const navigate = useNavigate()

  function handleCentralAdd() {
    if (
      location.pathname === '/agenda' ||
      location.pathname === '/financeiro' ||
      location.pathname === '/saude'
    ) {
      window.dispatchEvent(new CustomEvent('hub:open-create'))
    } else {
      navigate('/agenda', { state: { openCreate: true } })
    }
  }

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
    <div className="min-h-screen text-[#F4F4F4] flex flex-col pb-28">
      {/* Cabeçalho Global Black Glass Chrome */}
      <header className="sticky top-0 z-30 bg-gradient-to-b from-[#181A20]/95 via-[#0D0E11]/95 to-[#08090B]/95 backdrop-blur-2xl border-b border-[#C0C0C0]/25 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.95),inset_0_-1px_0_rgba(245,246,247,0.16)]">
        <div className="mx-auto max-w-7xl h-14 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 sm:gap-8 h-full">
            <span className="inline-flex items-center gap-2 text-sm sm:text-base font-extrabold tracking-tight bg-gradient-to-b from-[#FFFFFF] via-[#E8E8E8] to-[#8F949D] bg-clip-text text-transparent">
              <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-br from-[#FFFFFF] via-[#C0C0C0] to-[#52565E] shadow-[0_0_10px_rgba(245,246,247,0.65)]" />
              Hub Familiar
            </span>

            <nav className="hidden md:flex items-center gap-1.5 h-full">
              {navItems.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-2 h-9 rounded-full px-3.5 text-xs font-semibold transition-all duration-150 ${
                      isActive
                        ? 'chrome-pill-active'
                        : 'text-[#B8BBC1] hover:text-[#F4F4F4] hover:bg-white/[0.06]'
                    }`
                  }
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <NavLink
              to="/simples"
              className="chrome-btn-secondary hidden sm:inline-flex h-8 items-center rounded-full px-3 text-xs font-semibold transition-all duration-150"
            >
              Modo Simples
            </NavLink>
            <button
              type="button"
              onClick={() => setShowFamilyModal(true)}
              className="chrome-btn-secondary inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-all duration-150 cursor-pointer"
            >
              <Users className="h-3.5 w-3.5 text-[#E8E8E8]" strokeWidth={1.85} />
              <span>Família</span>
            </button>
            <button
              type="button"
              onClick={signOut}
              className="chrome-btn-secondary inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#B8BBC1] hover:text-[#F4F4F4] transition-all duration-150 cursor-pointer"
              title="Sair"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.85} />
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

      {/* Barra de Navegação Inferior Flutuante (Cápsula Black Glass Chrome + Neon Categories) */}
      <div
        className="fixed bottom-3 sm:bottom-5 inset-x-0 z-40 flex justify-center px-3 sm:px-4 pointer-events-none"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <nav
          aria-label="Navegação principal"
          className="chrome-panel pointer-events-auto relative w-full max-w-[440px] rounded-full px-2.5 sm:px-4 pt-2 pb-2.5"
        >
          {/* Reflexo cromado superior sutil */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-10 right-10 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#F5F6F7]/65 to-transparent"
          />

          <div className="grid grid-cols-4 items-end gap-1">
            {/* 1. Agenda — Ciano #00E5FF */}
            <NavLink
              to="/agenda"
              className={({ isActive }) =>
                `group relative flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 px-1 transition-all duration-200 motion-reduce:transition-none ${
                  isActive
                    ? 'bg-[#00E5FF]/12 text-[#00E5FF] shadow-[inset_0_0_0_1px_rgba(0,229,255,0.34),0_0_16px_-6px_rgba(0,229,255,0.55)]'
                    : 'text-[#B8BBC1] hover:bg-white/[0.04] hover:text-[#F4F4F4]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Calendar
                    className={`h-5 w-5 transition-all duration-200 motion-reduce:transition-none ${
                      isActive ? 'opacity-100 scale-105' : 'opacity-75 group-hover:opacity-100'
                    }`}
                    style={{
                      color: '#00E5FF',
                      filter: isActive ? 'drop-shadow(0 0 8px rgba(0,229,255,0.8))' : 'none',
                    }}
                    strokeWidth={isActive ? 2.15 : 1.85}
                  />
                  <span
                    className={`text-[11px] leading-none tracking-tight ${
                      isActive ? 'font-semibold text-[#F4F4F4]' : 'font-medium text-[#B8BBC1]'
                    }`}
                  >
                    Agenda
                  </span>
                </>
              )}
            </NavLink>

            {/* 2. Financeiro — Violeta #9B5CFF */}
            <NavLink
              to="/financeiro"
              className={({ isActive }) =>
                `group relative flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 px-1 transition-all duration-200 motion-reduce:transition-none ${
                  isActive
                    ? 'bg-[#9B5CFF]/15 text-[#C4B5FD] shadow-[inset_0_0_0_1px_rgba(155,92,255,0.38),0_0_16px_-6px_rgba(155,92,255,0.6)]'
                    : 'text-[#B8BBC1] hover:bg-white/[0.04] hover:text-[#F4F4F4]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Wallet
                    className={`h-5 w-5 transition-all duration-200 motion-reduce:transition-none ${
                      isActive ? 'opacity-100 scale-105' : 'opacity-75 group-hover:opacity-100'
                    }`}
                    style={{
                      color: '#9B5CFF',
                      filter: isActive ? 'drop-shadow(0 0 8px rgba(155,92,255,0.85))' : 'none',
                    }}
                    strokeWidth={isActive ? 2.15 : 1.85}
                  />
                  <span
                    className={`text-[11px] leading-none tracking-tight ${
                      isActive ? 'font-semibold text-[#F4F4F4]' : 'font-medium text-[#B8BBC1]'
                    }`}
                  >
                    Financeiro
                  </span>
                </>
              )}
            </NavLink>

            {/* 3. Adicionar — Botão Protagonista Circular Elevado Black Glass Chrome */}
            <button
              type="button"
              onClick={handleCentralAdd}
              aria-label="Adicionar"
              className="group relative flex flex-col items-center justify-end gap-1 pb-1.5 cursor-pointer focus-visible:outline-none"
            >
              <span
                className="-mt-8 flex h-14 w-14 items-center justify-center rounded-full border-2 border-transparent text-[#00E5FF] transition-all duration-200 group-hover:scale-105 group-active:scale-95 motion-reduce:transition-none motion-reduce:transform-none"
                style={{
                  background:
                    'linear-gradient(160deg, #2A2D35 0%, #0D0E11 52%, #08090B 100%) padding-box, linear-gradient(135deg, #F5F6F7 0%, #00E5FF 38%, #C0C0C0 68%, #00E5FF 100%) border-box',
                  boxShadow:
                    '0 0 24px rgba(0,229,255,0.42), 0 12px 24px -6px rgba(0,0,0,0.95), inset 0 1px 1px rgba(245,246,247,0.42)',
                }}
              >
                <Plus
                  className="h-7 w-7 text-[#00E5FF]"
                  style={{ filter: 'drop-shadow(0 0 8px rgba(0,229,255,0.85))' }}
                  strokeWidth={2.5}
                />
              </span>
              <span className="text-[11px] font-semibold leading-none tracking-tight text-[#E8E8E8] group-hover:text-[#00E5FF] transition-colors">
                Adicionar
              </span>
            </button>

            {/* 4. Saúde — Pink #FF35B8 */}
            <NavLink
              to="/saude"
              className={({ isActive }) =>
                `group relative flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 px-1 transition-all duration-200 motion-reduce:transition-none ${
                  isActive
                    ? 'bg-[#FF35B8]/14 text-[#FBCFE8] shadow-[inset_0_0_0_1px_rgba(255,53,184,0.38),0_0_16px_-6px_rgba(255,53,184,0.6)]'
                    : 'text-[#B8BBC1] hover:bg-white/[0.04] hover:text-[#F4F4F4]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <HeartPulse
                    className={`h-5 w-5 transition-all duration-200 motion-reduce:transition-none ${
                      isActive ? 'opacity-100 scale-105' : 'opacity-75 group-hover:opacity-100'
                    }`}
                    style={{
                      color: '#FF35B8',
                      filter: isActive ? 'drop-shadow(0 0 8px rgba(255,53,184,0.85))' : 'none',
                    }}
                    strokeWidth={isActive ? 2.15 : 1.85}
                  />
                  <span
                    className={`text-[11px] leading-none tracking-tight ${
                      isActive ? 'font-semibold text-[#F4F4F4]' : 'font-medium text-[#B8BBC1]'
                    }`}
                  >
                    Saúde
                  </span>
                </>
              )}
            </NavLink>
          </div>
        </nav>
      </div>
    </div>
  )
}
