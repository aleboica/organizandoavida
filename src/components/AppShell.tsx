import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Bell, Bot, Calendar, Check, Dumbbell, FolderLock, HeartPulse, LogOut, Moon, Sparkles, Sun, User, Users, Wallet, X } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useFamily } from '../contexts/FamilyContext'
import { useFamilyShare } from '../contexts/FamilyShareContext'
import { ReceivedFamilySharesModal, SendFamilyShareModal } from './FamilyShareModals'

export function AppShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth()
  const { connections, addConnection, acceptConnection } = useFamily()
  const { receivedPending, setShowReceivedModal } = useFamilyShare()
  const pendingShareCount = receivedPending.length
  const location = useLocation()
  const navigate = useNavigate()

  const [showFamilyModal, setShowFamilyModal] = useState(false)
  const [showAccountMenu, setShowAccountMenu] = useState(false)
  const [connEmail, setConnEmail] = useState('')
  const [connNickname, setConnNickname] = useState('')
  const [themeMode, setThemeMode] = useState<'night' | 'day'>(() => {
    try {
      return localStorage.getItem('hub_theme_mode') === 'day' ? 'day' : 'night'
    } catch {
      return 'night'
    }
  })

  useEffect(() => {
    document.documentElement.classList.toggle('theme-day', themeMode === 'day')
    try {
      localStorage.setItem('hub_theme_mode', themeMode)
    } catch {
      // ignore
    }
  }, [themeMode])

  useEffect(() => {
    setShowAccountMenu(false)
  }, [location.pathname])

  useEffect(() => {
    if (!showAccountMenu) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAccountMenu(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showAccountMenu])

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
    { to: '/atividade-fisica', label: 'Atividade Física', icon: Dumbbell },
    { to: '/saude', label: 'Saúde', icon: HeartPulse },
    { to: '/documentos', label: 'Cofre', icon: FolderLock },
    { to: '/assistente', label: 'Assistente IA', icon: Bot },
  ]

  return (
    <div className="min-h-screen text-[#F4F4F4] flex flex-col pb-28 lg:pb-0">
      {/* DESKTOP ONLY (>= 1024px): Cabeçalho Global Black Glass Chrome em 3 áreas */}
      <header className="hidden lg:block sticky top-0 z-30 bg-gradient-to-b from-[#181A20]/95 via-[#0D0E11]/95 to-[#08090B]/95 backdrop-blur-2xl border-b border-[#C0C0C0]/25 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.95),inset_0_-1px_0_rgba(245,246,247,0.18)]">
        <div className="mx-auto max-w-7xl h-16 px-4 xl:px-6 grid grid-cols-[auto_1fr_auto] items-center gap-3 xl:gap-6">
          {/* ESQUERDA: Identidade tipográfica HUB FAMILIAR */}
          <div className="flex flex-col leading-none select-none">
            <span className="text-lg font-black tracking-[0.14em] bg-gradient-to-b from-[#FFFFFF] via-[#E8E8E8] to-[#8F949D] bg-clip-text text-transparent">
              HUB
            </span>
            <span className="text-[9px] font-semibold tracking-[0.28em] text-[#B8BBC1] mt-0.5">
              FAMILIAR
            </span>
          </div>

          {/* CENTRO: 6 módulos em prata cromada (sem neon) */}
          <nav aria-label="Navegação principal desktop" className="flex items-center justify-center gap-1 xl:gap-1.5 min-w-0">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 h-9 rounded-full px-2.5 xl:px-3.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-all duration-150 ${
                    isActive
                      ? 'chrome-pill-active'
                      : 'text-[#C0C0C0] hover:text-[#F5F6F7] hover:bg-white/[0.06]'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          {/* DIREITA: Tema Diurno/Noturno, Modo Simples, Sino, Família, Sair */}
          <div className="flex items-center justify-end gap-1.5 xl:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setThemeMode((m) => (m === 'night' ? 'day' : 'night'))}
              title={themeMode === 'night' ? 'Ativar Modo Diurno' : 'Ativar Modo Noturno'}
              aria-label={themeMode === 'night' ? 'Ativar Modo Diurno' : 'Ativar Modo Noturno'}
              className="chrome-btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-full transition-all duration-150 cursor-pointer"
            >
              {themeMode === 'night' ? (
                <Sun className="h-3.5 w-3.5 text-[#FFE600]" strokeWidth={2} />
              ) : (
                <Moon className="h-3.5 w-3.5 text-[#191B20]" strokeWidth={2} />
              )}
            </button>
            <NavLink
              to="/simples"
              className="chrome-btn-secondary inline-flex h-8 items-center rounded-full px-2.5 xl:px-3 text-xs font-semibold whitespace-nowrap transition-all duration-150"
            >
              <span className="xl:hidden">Simples</span>
              <span className="hidden xl:inline">Modo Simples</span>
            </NavLink>
            <button
              type="button"
              onClick={() => setShowReceivedModal(true)}
              title={
                pendingShareCount > 0
                  ? `${pendingShareCount} compartilhamento(s) aguardando resposta`
                  : 'Notificações de compartilhamento'
              }
              aria-label="Notificações de compartilhamento"
              className={`chrome-btn-secondary relative inline-flex h-8 w-8 items-center justify-center rounded-full transition-all duration-150 cursor-pointer ${
                pendingShareCount > 0
                  ? 'border-[#00FF88]/70 shadow-[0_0_14px_rgba(0,255,136,0.35)]'
                  : ''
              }`}
            >
              <Bell
                className={`h-3.5 w-3.5 ${
                  pendingShareCount > 0 ? 'text-[#00FF88]' : 'text-[#E8E8E8]'
                }`}
                strokeWidth={2}
              />
              {pendingShareCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#00FF88] px-1 text-[9px] font-black text-[#06120B] shadow-[0_0_10px_rgba(0,255,136,0.8)]">
                  {pendingShareCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowFamilyModal(true)}
              className={`chrome-btn-secondary relative inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-all duration-150 cursor-pointer ${
                pendingShareCount > 0
                  ? 'border-[#00FF88]/60 shadow-[0_0_12px_rgba(0,255,136,0.22)]'
                  : ''
              }`}
            >
              <Users className="h-3.5 w-3.5 text-[#E8E8E8]" strokeWidth={1.85} />
              <span>Família</span>
              {pendingShareCount > 0 && (
                <span className="h-2 w-2 rounded-full bg-[#00FF88] shadow-[0_0_8px_#00FF88]" />
              )}
            </button>
            <button
              type="button"
              onClick={signOut}
              className="chrome-btn-secondary inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#C0C0C0] hover:text-[#F5F6F7] transition-all duration-150 cursor-pointer"
              title="Sair"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.85} />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>

      {showFamilyModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4"
          onClick={() => setShowFamilyModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="chrome-panel w-full max-w-md rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-[#F4F4F4] max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <span className="chrome-pill-active flex h-8 w-8 items-center justify-center rounded-xl">
                  <Users className="h-4 w-4 text-[#08090B]" strokeWidth={2.2} />
                </span>
                <h3 className="text-base font-extrabold tracking-tight text-[#F4F4F4]">
                  Conexões Familiares
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowFamilyModal(false)}
                className="chrome-btn-secondary flex h-7 w-7 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
                aria-label="Fechar"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-3 text-xs text-[#B8BBC1]">
              Adicione familiares pelo e-mail para enviar eventos diretamente para a agenda deles.
            </p>

            <form onSubmit={handleAddConnection} className="mt-3 space-y-2.5">
              <input
                type="email"
                required
                placeholder="E-mail do familiar"
                value={connEmail}
                onChange={(e) => setConnEmail(e.target.value)}
                className="chrome-input w-full h-10 rounded-lg px-3 text-sm placeholder:text-[#858991]"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="Apelido (ex: Mãe, Filha)"
                  value={connNickname}
                  onChange={(e) => setConnNickname(e.target.value)}
                  className="chrome-input flex-1 min-w-0 h-10 rounded-lg px-3 text-sm placeholder:text-[#858991]"
                />
                <button
                  type="submit"
                  className="chrome-pill-active h-10 shrink-0 rounded-full px-4 text-xs font-extrabold uppercase tracking-wide text-[#08090B] cursor-pointer"
                >
                  Convidar
                </button>
              </div>
            </form>

            <div className="mt-4 chrome-card rounded-xl divide-y divide-white/10 max-h-52 overflow-y-auto">
              {connections.length === 0 ? (
                <p className="text-xs text-[#858991] text-center py-5">
                  Nenhum familiar conectado ainda.
                </p>
              ) : (
                connections.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 px-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="font-bold text-[#F4F4F4] truncate">{c.nickname}</p>
                      <p className="text-[11px] text-[#858991] truncate">{c.connected_email}</p>
                    </div>
                    {c.status === 'pending' && c.user_id !== user?.id ? (
                      <button
                        type="button"
                        onClick={() => acceptConnection(c.id)}
                        className="chrome-pill-active inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold text-[#08090B] cursor-pointer"
                      >
                        <Check className="h-3 w-3" strokeWidth={2.2} /> Aceitar
                      </button>
                    ) : (
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          c.status === 'accepted'
                            ? 'border border-[#00FF88]/50 bg-[#00FF88]/15 text-[#7DFFBE]'
                            : 'border border-[#FFE600]/45 bg-[#FFE600]/12 text-[#FFE600]'
                        }`}
                      >
                        {c.status === 'accepted' ? 'Conectado' : 'Pendente'}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setShowFamilyModal(false)}
                className="chrome-btn-secondary h-9 rounded-full px-5 text-xs font-bold uppercase tracking-wide cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Menu Conta (Mobile/Tablet < 1024px) */}
      {showAccountMenu && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-end bg-black/55 backdrop-blur-[2px] px-4 pb-24"
          style={{ paddingBottom: 'calc(6rem + env(safe-area-inset-bottom))' }}
          onClick={() => setShowAccountMenu(false)}
        >
          <div
            role="menu"
            aria-label="Opções da conta"
            onClick={(e) => e.stopPropagation()}
            className="chrome-panel w-52 rounded-2xl p-2 text-[#F4F4F4]"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setShowAccountMenu(false)
                navigate('/simples')
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[#E8E8E8] hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-[#C0C0C0]" strokeWidth={1.85} />
              <span>Modo Simples</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setShowAccountMenu(false)
                setShowFamilyModal(true)
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[#E8E8E8] hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <Users className="h-4 w-4 text-[#C0C0C0]" strokeWidth={1.85} />
              <span>Família</span>
            </button>
            <div className="my-1 h-px bg-white/10" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setShowAccountMenu(false)
                signOut()
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[#C0C0C0] hover:bg-white/[0.08] hover:text-[#F5F6F7] transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4 text-[#C0C0C0]" strokeWidth={1.85} />
              <span>Sair</span>
            </button>
          </div>
        </div>
      )}

      {/* MOBILE / TABLET ESTREITO (< 1024px): Barra Inferior Flutuante Black Glass Chrome (5 posições) */}
      <div
        className="lg:hidden fixed bottom-3 inset-x-0 z-40 flex justify-center px-3 pointer-events-none"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <nav
          aria-label="Navegação principal mobile"
          className="chrome-panel pointer-events-auto relative w-full max-w-[500px] rounded-full px-1.5 sm:px-2 py-1.5"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-10 right-10 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#F5F6F7]/70 to-transparent"
          />

          <div className="grid grid-cols-[1fr_1.15fr_1.48fr_0.9fr_0.85fr] items-center gap-0.5">
            {/* 1. Agenda */}
            <NavLink
              to="/agenda"
              className={({ isActive }) =>
                `group flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 px-0.5 transition-all duration-200 motion-reduce:transition-none ${
                  isActive
                    ? 'bg-white/[0.12] text-[#F5F6F7] shadow-[inset_0_0_0_1px_rgba(245,246,247,0.34),0_0_14px_-4px_rgba(245,246,247,0.35)]'
                    : 'text-[#B8BBC1] hover:text-[#F4F4F4]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Calendar
                    className={`h-5 w-5 transition-all duration-200 ${
                      isActive ? 'text-[#F5F6F7] scale-105' : 'text-[#C0C0C0] opacity-80'
                    }`}
                    strokeWidth={isActive ? 2.1 : 1.8}
                  />
                  <span className="text-[9.5px] sm:text-[10px] font-semibold leading-none tracking-tight whitespace-nowrap">
                    Agenda
                  </span>
                </>
              )}
            </NavLink>

            {/* 2. Financeiro */}
            <NavLink
              to="/financeiro"
              className={({ isActive }) =>
                `group flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 px-0.5 transition-all duration-200 motion-reduce:transition-none ${
                  isActive
                    ? 'bg-white/[0.12] text-[#F5F6F7] shadow-[inset_0_0_0_1px_rgba(245,246,247,0.34),0_0_14px_-4px_rgba(245,246,247,0.35)]'
                    : 'text-[#B8BBC1] hover:text-[#F4F4F4]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Wallet
                    className={`h-5 w-5 transition-all duration-200 ${
                      isActive ? 'text-[#F5F6F7] scale-105' : 'text-[#C0C0C0] opacity-80'
                    }`}
                    strokeWidth={isActive ? 2.1 : 1.8}
                  />
                  <span className="text-[9.5px] sm:text-[10px] font-semibold leading-none tracking-tight whitespace-nowrap">
                    Financeiro
                  </span>
                </>
              )}
            </NavLink>

            {/* 3. Atividade Física — Acesso direto ao compilado */}
            <NavLink
              to="/atividade-fisica"
              className={({ isActive }) =>
                `group flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 px-0.5 transition-all duration-200 motion-reduce:transition-none ${
                  isActive
                    ? 'bg-white/[0.12] text-[#F5F6F7] shadow-[inset_0_0_0_1px_rgba(245,246,247,0.34),0_0_14px_-4px_rgba(245,246,247,0.35)]'
                    : 'text-[#B8BBC1] hover:text-[#F4F4F4]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Dumbbell
                    className={`h-5 w-5 transition-all duration-200 ${
                      isActive ? 'text-[#F5F6F7] scale-105' : 'text-[#C0C0C0] opacity-80'
                    }`}
                    strokeWidth={isActive ? 2.1 : 1.8}
                  />
                  <span className="text-[9.5px] sm:text-[10px] font-semibold leading-none tracking-tight whitespace-nowrap">
                    Atividade Física
                  </span>
                </>
              )}
            </NavLink>

            {/* 4. Saúde */}
            <NavLink
              to="/saude"
              className={({ isActive }) =>
                `group flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 px-0.5 transition-all duration-200 motion-reduce:transition-none ${
                  isActive
                    ? 'bg-white/[0.12] text-[#F5F6F7] shadow-[inset_0_0_0_1px_rgba(245,246,247,0.34),0_0_14px_-4px_rgba(245,246,247,0.35)]'
                    : 'text-[#B8BBC1] hover:text-[#F4F4F4]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <HeartPulse
                    className={`h-5 w-5 transition-all duration-200 ${
                      isActive ? 'text-[#F5F6F7] scale-105' : 'text-[#C0C0C0] opacity-80'
                    }`}
                    strokeWidth={isActive ? 2.1 : 1.8}
                  />
                  <span className="text-[9.5px] sm:text-[10px] font-semibold leading-none tracking-tight whitespace-nowrap">
                    Saúde
                  </span>
                </>
              )}
            </NavLink>

            {/* 5. Conta — Abre menu compacto (Modo Simples, Família, Sair) */}
            <button
              type="button"
              onClick={() => setShowAccountMenu((v) => !v)}
              aria-expanded={showAccountMenu}
              aria-haspopup="menu"
              className={`relative group flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 px-0.5 transition-all duration-200 cursor-pointer motion-reduce:transition-none ${
                showAccountMenu
                  ? 'bg-white/[0.14] text-[#F5F6F7] shadow-[inset_0_0_0_1px_rgba(245,246,247,0.38),0_0_14px_-4px_rgba(245,246,247,0.4)]'
                  : 'text-[#B8BBC1] hover:text-[#F4F4F4]'
              }`}
            >
              <User
                className={`h-5 w-5 transition-all duration-200 ${
                  showAccountMenu ? 'text-[#F5F6F7] scale-105' : 'text-[#C0C0C0] opacity-80'
                }`}
                strokeWidth={showAccountMenu ? 2.1 : 1.8}
              />
              {pendingShareCount > 0 && (
                <span className="absolute top-1 right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#00FF88] px-1 text-[9px] font-black text-[#06120B] shadow-[0_0_10px_rgba(0,255,136,0.85)]">
                  {pendingShareCount}
                </span>
              )}
              <span className="text-[9.5px] sm:text-[10px] font-semibold leading-none tracking-tight whitespace-nowrap">
                Conta
              </span>
            </button>
          </div>
        </nav>
      </div>

      {/* Sino flutuante mobile quando há convites pendentes */}
      {pendingShareCount > 0 && (
        <button
          type="button"
          onClick={() => setShowReceivedModal(true)}
          aria-label="Abrir compartilhamentos pendentes"
          style={{ bottom: 'calc(5.75rem + env(safe-area-inset-bottom))' }}
          className="lg:hidden fixed right-3 z-40 inline-flex items-center gap-1.5 rounded-full bg-[#0D0E11]/95 border border-[#00FF88]/70 px-3 py-1.5 text-xs font-extrabold text-[#00FF88] shadow-[0_0_18px_rgba(0,255,136,0.4)] backdrop-blur-md cursor-pointer"
        >
          <Bell className="h-3.5 w-3.5" />
          <span>{pendingShareCount}</span>
        </button>
      )}

      <SendFamilyShareModal />
      <ReceivedFamilySharesModal />
    </div>
  )
}
