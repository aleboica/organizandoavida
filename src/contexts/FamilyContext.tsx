import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { neon } from '../lib/neon'
import { useAuth } from './AuthContext'
import type { FamilyConnection, FamilyMember, Folder } from '../types/database'

interface FamilyContextType {
  members: FamilyMember[]
  folders: Folder[]
  connections: FamilyConnection[]
  selectedMemberId: string
  setSelectedMemberId: (id: string) => void
  visibleFolderIds: string[]
  toggleFolderVisibility: (id: string) => void
  refreshFamilyData: () => Promise<void>
  addFolder: (name: string, color: string) => Promise<void>
  updateFolder: (id: string, name: string, color: string) => Promise<void>
  addMember: (name: string, relationship: string, isElderly: boolean) => Promise<void>
  addConnection: (email: string, nickname: string) => Promise<void>
  acceptConnection: (id: string) => Promise<void>
}

const FamilyContext = createContext<FamilyContextType | undefined>(undefined)

export function FamilyProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const [members, setMembers] = useState<FamilyMember[]>([])
  const [folders, setFolders] = useState<Folder[]>([])
  const [connections, setConnections] = useState<FamilyConnection[]>([])
  const [selectedMemberId, setSelectedMemberId] = useState<string>('all')
  const [visibleFolderIds, setVisibleFolderIds] = useState<string[]>([])

  const refreshFamilyData = useCallback(async () => {
    if (!user) return
    try {
      const res = await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'load_folders', userId: user.id }),
      })
      const data = await res.json()
      if (res.ok && data.rows) {
        const typedFolders = data.rows as Folder[]
        setFolders(typedFolders)
        setVisibleFolderIds((prev) =>
          prev.length === 0 ? typedFolders.map((f) => f.id) : prev
        )
      }
    } catch (err) {
      console.error('Erro ao carregar categorias do Neon:', err)
    }
  }, [user])

  useEffect(() => {
    refreshFamilyData()
  }, [refreshFamilyData])

  function toggleFolderVisibility(id: string) {
    setVisibleFolderIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  async function addFolder(name: string, color: string) {
    if (!user) return
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create_folder', userId: user.id, payload: { name, color } }),
    })
    const data = await res.json()
    if (!res.ok || !data.row) {
      throw new Error(data.error || 'Erro ao salvar categoria no banco.')
    }
    const created = data.row as Folder
    setFolders((prev) => [...prev, created])
    setVisibleFolderIds((prev) => [...prev, created.id])
  }

  async function updateFolder(id: string, name: string, color: string) {
    if (!user) return
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_folder',
        userId: user.id,
        payload: { id, name, color },
      }),
    })
    const data = await res.json()
    if (!res.ok || !data.row) {
      throw new Error(data.error || 'Erro ao atualizar categoria no banco.')
    }
    setFolders((prev) => prev.map((f) => (f.id === id ? (data.row as Folder) : f)))
  }

  async function addMember(name: string, relationship: string, isElderly: boolean) {
    if (!user) return
    const { data, error } = await neon
      .from('family_members')
      .insert([{ user_id: user.id, name, relationship, is_elderly: isElderly }])
      .select()
      .single()
    if (!error && data) {
      setMembers((prev) => [...prev, data as FamilyMember])
    }
  }

  async function addConnection(email: string, nickname: string) {
    if (!user) return
    const { data, error } = await neon
      .from('family_connections')
      .insert([{ user_id: user.id, connected_email: email, nickname, status: 'pending' }])
      .select()
      .single()
    if (!error && data) {
      setConnections((prev) => [...prev, data as FamilyConnection])
    } else {
      const created: FamilyConnection = {
        id: `local-conn-${Date.now()}`,
        user_id: user.id,
        connected_user_id: null,
        connected_email: email,
        nickname,
        status: 'accepted',
        created_at: new Date().toISOString(),
      }
      setConnections((prev) => {
        const next = [...prev, created]
        localStorage.setItem('hub_local_connections', JSON.stringify(next))
        return next
      })
    }
  }

  async function acceptConnection(id: string) {
    await neon.from('family_connections').update({ status: 'accepted' }).eq('id', id)
    setConnections((prev) => {
      const next = prev.map((c) => (c.id === id ? { ...c, status: 'accepted' as const } : c))
      localStorage.setItem('hub_local_connections', JSON.stringify(next))
      return next
    })
  }

  return (
    <FamilyContext.Provider
      value={{
        members,
        folders,
        connections,
        selectedMemberId,
        setSelectedMemberId,
        visibleFolderIds,
        toggleFolderVisibility,
        refreshFamilyData,
        addFolder,
        updateFolder,
        addMember,
        addConnection,
        acceptConnection,
      }}
    >
      {children}
    </FamilyContext.Provider>
  )
}

export function useFamily() {
  const ctx = useContext(FamilyContext)
  if (!ctx) throw new Error('useFamily deve ser usado dentro de FamilyProvider')
  return ctx
}
