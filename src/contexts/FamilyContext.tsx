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
  deleteFolder: (id: string) => Promise<void>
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
      const [foldersRes, connsRes] = await Promise.all([
        fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'load_folders', userId: user.id }),
        }).then((r) => r.json()),
        fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'load_connections', userId: user.id }),
        }).then((r) => r.json()),
      ])
      if (foldersRes?.rows) {
        const typedFolders = foldersRes.rows as Folder[]
        setFolders(typedFolders)
        setVisibleFolderIds((prev) =>
          prev.length === 0 ? typedFolders.map((f) => f.id) : prev
        )
      }
      if (connsRes?.rows) {
        setConnections(connsRes.rows as FamilyConnection[])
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

  async function deleteFolder(id: string) {
    if (!user) return
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'delete_folder',
        userId: user.id,
        payload: { id },
      }),
    })
    const data = await res.json()
    if (!res.ok) {
      throw new Error(data.error || 'Erro ao excluir categoria no banco.')
    }
    setFolders((prev) => prev.filter((f) => f.id !== id))
    setVisibleFolderIds((prev) => prev.filter((fid) => fid !== id))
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
    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'add_connection',
        userId: user.id,
        payload: { connected_email: email, nickname },
      }),
    })
    const data = await res.json()
    if (res.ok && data.row) {
      setConnections((prev) => [...prev, data.row as FamilyConnection])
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
        deleteFolder,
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
