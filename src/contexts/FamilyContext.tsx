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
    const [{ data: membersData }, { data: foldersData }, { data: connData }] = await Promise.all([
      neon.from('family_members').select('*').eq('user_id', user.id).order('created_at'),
      neon.from('folders').select('*').eq('user_id', user.id).order('created_at'),
      neon.from('family_connections').select('*').order('created_at'),
    ])
    if (connData) setConnections(connData as FamilyConnection[])
    else {
      const localConn = localStorage.getItem('hub_local_connections')
      if (localConn) setConnections(JSON.parse(localConn))
    }
    if (membersData) setMembers(membersData as FamilyMember[])
    const localFoldersRaw = localStorage.getItem('hub_local_folders')
    const localFolders: Folder[] = localFoldersRaw ? JSON.parse(localFoldersRaw) : []
    if (foldersData && (foldersData as Folder[]).length > 0) {
      const typedFolders = foldersData as Folder[]
      setFolders(typedFolders)
      setVisibleFolderIds((prev) =>
        prev.length === 0 ? typedFolders.map((f) => f.id) : prev
      )
    } else if (localFolders.length > 0) {
      setFolders(localFolders)
      setVisibleFolderIds((prev) =>
        prev.length === 0 ? localFolders.map((f) => f.id) : prev
      )
    } else {
      const defaults: Folder[] = [
        { id: 'local-casa', user_id: user.id, name: 'Casa', color: '#10B981', icon: null, is_default: true, created_at: new Date().toISOString() },
        { id: 'local-fin', user_id: user.id, name: 'Financeiro', color: '#F59E0B', icon: null, is_default: true, created_at: new Date().toISOString() },
        { id: 'local-saude', user_id: user.id, name: 'Saúde', color: '#EF4444', icon: null, is_default: true, created_at: new Date().toISOString() },
      ]
      localStorage.setItem('hub_local_folders', JSON.stringify(defaults))
      setFolders(defaults)
      setVisibleFolderIds(defaults.map((f) => f.id))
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
    const { data, error } = await neon
      .from('folders')
      .insert([{ user_id: user.id, name, color, is_default: false }])
      .select()
      .single()
    if (!error && data) {
      const created = data as Folder
      setFolders((prev) => [...prev, created])
      setVisibleFolderIds((prev) => [...prev, created.id])
    } else {
      const created: Folder = {
        id: `local-folder-${Date.now()}`,
        user_id: user.id,
        name,
        color,
        icon: null,
        is_default: false,
        created_at: new Date().toISOString(),
      }
      setFolders((prev) => {
        const next = [...prev, created]
        localStorage.setItem('hub_local_folders', JSON.stringify(next))
        return next
      })
      setVisibleFolderIds((prev) => [...prev, created.id])
    }
  }

  async function updateFolder(id: string, name: string, color: string) {
    if (!user) return
    const { error } = await neon.from('folders').update({ name, color }).eq('id', id)
    setFolders((prev) => {
      const next = prev.map((f) => (f.id === id ? { ...f, name, color } : f))
      if (error) localStorage.setItem('hub_local_folders', JSON.stringify(next))
      return next
    })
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
