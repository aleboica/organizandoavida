import React, { createContext, useContext, useEffect, useState } from 'react'
import { neon, ensureInitialFamilySetup } from '../lib/neon'

interface AuthUser {
  id: string
  email: string
  name?: string
}

interface AuthContextType {
  user: AuthUser | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (name: string, email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

function formatAuthError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err)
  if (message.includes('INVALID_ORIGIN') || message.includes('403')) {
    return 'Origem não autorizada (403 / INVALID_ORIGIN). Cadastre este domínio nos Trusted Domains do Neon Auth.'
  }
  if (message.toLowerCase().includes('invalid') || message.toLowerCase().includes('credentials')) {
    return 'E-mail ou senha inválidos. Verifique seus dados e tente novamente.'
  }
  return message || 'Não foi possível autenticar. Tente novamente.'
}

const DEFAULT_SINGLE_USER: AuthUser = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'usuario@hubfamiliar.local',
  name: 'Minha Agenda',
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(DEFAULT_SINGLE_USER)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let active = true
    async function loadSession() {
      try {
        const { data } = await neon.auth.getSession()
        if (active && data?.user) {
          setUser({
            id: data.user.id,
            email: data.user.email,
            name: data.user.name ?? undefined,
          })
        } else if (active) {
          await ensureInitialFamilySetup(DEFAULT_SINGLE_USER.id, DEFAULT_SINGLE_USER.name)
        }
      } catch (err) {
        console.error('Usando modo aberto para 1 pessoa:', err)
      } finally {
        if (active) setLoading(false)
      }
    }
    loadSession()
    return () => {
      active = false
    }
  }, [])

  async function signIn(email: string, password: string) {
    try {
      const { data, error } = await neon.auth.signIn.email({ email, password })
      if (error) throw new Error(error.message)
      if (data?.user) {
        const authUser: AuthUser = {
          id: data.user.id,
          email: data.user.email,
          name: data.user.name ?? undefined,
        }
        setUser(authUser)
        await ensureInitialFamilySetup(authUser.id, authUser.name)
      }
    } catch (err) {
      throw new Error(formatAuthError(err))
    }
  }

  async function signUp(name: string, email: string, password: string) {
    try {
      const { data, error } = await neon.auth.signUp.email({ name, email, password })
      if (error) throw new Error(error.message)
      if (data?.user) {
        const authUser: AuthUser = {
          id: data.user.id,
          email: data.user.email,
          name: data.user.name ?? name,
        }
        setUser(authUser)
        await ensureInitialFamilySetup(authUser.id, authUser.name)
      }
    } catch (err) {
      throw new Error(formatAuthError(err))
    }
  }

  async function signOut() {
    await neon.auth.signOut()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider')
  }
  return ctx
}
