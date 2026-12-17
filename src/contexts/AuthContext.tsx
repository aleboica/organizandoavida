import React, { createContext, useContext, useEffect, useState } from 'react'
import { ensureInitialFamilySetup } from '../lib/neon'

interface AuthUser {
  id: string
  email: string
  name?: string
  role?: 'admin' | 'member'
}

interface AuthContextType {
  user: AuthUser | null
  loading: boolean
  signIn: (email: string, password: string, name?: string) => Promise<void>
  signUp: (name: string, email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)
const SESSION_KEY = 'hub_familiar_session_user'

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY)
      return raw ? (JSON.parse(raw) as AuthUser) : null
    } catch {
      return null
    }
  })
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (user) {
      ensureInitialFamilySetup(user.id, user.name)
    }
  }, [user])

  async function authenticate(email: string, password: string, name?: string) {
    const localConnRaw = localStorage.getItem('hub_local_connections')
    const localConns: { connected_email?: string }[] = localConnRaw
      ? JSON.parse(localConnRaw)
      : []
    const invitedEmails = localConns
      .map((c) => c.connected_email)
      .filter((e): e is string => Boolean(e))

    const res = await fetch('/api/auth-acesso', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name, invitedEmails }),
    })

    const data = await res.json()
    if (!res.ok || !data.user) {
      throw new Error(data.error || 'Não foi possível autenticar.')
    }

    const authUser: AuthUser = data.user
    localStorage.setItem(SESSION_KEY, JSON.stringify(authUser))
    setUser(authUser)
    await ensureInitialFamilySetup(authUser.id, authUser.name)
  }

  async function signIn(email: string, password: string, name?: string) {
    await authenticate(email, password, name)
  }

  async function signUp(name: string, email: string, password: string) {
    await authenticate(email, password, name)
  }

  async function signOut() {
    localStorage.removeItem(SESSION_KEY)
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
