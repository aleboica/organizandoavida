import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useAuth } from './AuthContext'

export type ShareSourceModule = 'agenda' | 'listas' | 'saude' | 'financeiro'
export type ShareRecordType =
  | 'event'
  | 'task'
  | 'appointment'
  | 'exam'
  | 'medication'
  | 'record'
  | 'financial_entry'

export interface FamilyShareRecord {
  id: string
  sender_user_id: string
  sender_name: string
  sender_email?: string | null
  recipient_user_id: string
  recipient_email: string
  recipient_name: string
  source_module: ShareSourceModule
  record_type: ShareRecordType
  source_record_id: string
  title: string
  summary?: string | null
  event_date?: string | null
  payload: Record<string, any>
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled'
  created_record_id?: string | null
  created_at: string
  responded_at?: string | null
}

export interface ShareableItemInput {
  sourceModule: ShareSourceModule
  recordType: ShareRecordType
  sourceRecordId: string
  title: string
  summary?: string
  eventDate?: string
  recordPayload: Record<string, any>
}

interface FamilyShareContextType {
  receivedPending: FamilyShareRecord[]
  sentShares: FamilyShareRecord[]
  showReceivedModal: boolean
  setShowReceivedModal: (open: boolean) => void
  activeShareItem: ShareableItemInput | null
  openShareModal: (item: ShareableItemInput) => void
  closeShareModal: () => void
  refreshShares: () => Promise<void>
  sendShare: (
    item: ShareableItemInput,
    recipients: Array<{ connectionId?: string; email: string; nickname: string }>
  ) => Promise<{ createdCount: number; skippedDuplicates: string[] }>
  respondShare: (id: string, decision: 'accepted' | 'rejected') => Promise<void>
  cancelShare: (id: string) => Promise<void>
  getSentStatusForRecord: (sourceModule: ShareSourceModule, sourceRecordId: string) => FamilyShareRecord[]
}

const FamilyShareContext = createContext<FamilyShareContextType | undefined>(undefined)

export function FamilyShareProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const [receivedPending, setReceivedPending] = useState<FamilyShareRecord[]>([])
  const [sentShares, setSentShares] = useState<FamilyShareRecord[]>([])
  const [showReceivedModal, setShowReceivedModal] = useState(false)
  const [activeShareItem, setActiveShareItem] = useState<ShareableItemInput | null>(null)
  const autoOpenedForUserRef = useRef<string | null>(null)
  const knownPendingIdsRef = useRef<Set<string>>(new Set())

  const refreshShares = useCallback(async () => {
    if (!user) {
      setReceivedPending([])
      setSentShares([])
      return
    }
    try {
      const [recRes, sentRes] = await Promise.all([
        fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'load_received_family_shares', userId: user.id }),
        }).then((r) => r.json()),
        fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'load_sent_family_shares', userId: user.id }),
        }).then((r) => r.json()),
      ])

      if (Array.isArray(recRes?.rows)) {
        const rows = recRes.rows as FamilyShareRecord[]
        setReceivedPending(rows)

        const hasNewUnseen = rows.some((r) => !knownPendingIdsRef.current.has(r.id))
        rows.forEach((r) => knownPendingIdsRef.current.add(r.id))

        if (rows.length > 0) {
          if (autoOpenedForUserRef.current !== user.id || hasNewUnseen) {
            autoOpenedForUserRef.current = user.id
            setShowReceivedModal(true)
          }
        }
      }

      if (Array.isArray(sentRes?.rows)) {
        setSentShares(sentRes.rows as FamilyShareRecord[])
      }
    } catch (err) {
      console.error('Erro ao carregar compartilhamentos familiares:', err)
    }
  }, [user])

  useEffect(() => {
    autoOpenedForUserRef.current = null
    knownPendingIdsRef.current = new Set()
    if (!user) return
    refreshShares()
    const timer = window.setInterval(() => {
      refreshShares()
    }, 20000)
    const onFocus = () => refreshShares()
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [user, refreshShares])

  const openShareModal = useCallback((item: ShareableItemInput) => {
    setActiveShareItem(item)
  }, [])

  const closeShareModal = useCallback(() => {
    setActiveShareItem(null)
  }, [])

  const sendShare = useCallback(
    async (
      item: ShareableItemInput,
      recipients: Array<{ connectionId?: string; email: string; nickname: string }>
    ) => {
      if (!user) throw new Error('Usuário não autenticado.')
      const res = await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_family_shares',
          userId: user.id,
          payload: {
            source_module: item.sourceModule,
            record_type: item.recordType,
            source_record_id: item.sourceRecordId,
            title: item.title,
            summary: item.summary || null,
            event_date: item.eventDate || null,
            record_payload: item.recordPayload,
            sender_name: user.name || user.email.split('@')[0],
            sender_email: user.email,
            recipients,
          },
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível enviar o compartilhamento.')
      }
      await refreshShares()
      return {
        createdCount: Array.isArray(data.created) ? data.created.length : 0,
        skippedDuplicates: Array.isArray(data.skippedDuplicates) ? data.skippedDuplicates : [],
      }
    },
    [user, refreshShares]
  )

  const respondShare = useCallback(
    async (id: string, decision: 'accepted' | 'rejected') => {
      if (!user) throw new Error('Usuário não autenticado.')
      const res = await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'respond_family_share',
          userId: user.id,
          payload: { id, decision },
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível processar a resposta.')
      }
      setReceivedPending((prev) => prev.filter((item) => item.id !== id))
      if (decision === 'accepted') {
        window.dispatchEvent(new CustomEvent('hub:share-accepted', { detail: data }))
      }
    },
    [user]
  )

  const cancelShare = useCallback(
    async (id: string) => {
      if (!user) throw new Error('Usuário não autenticado.')
      const res = await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'cancel_family_share',
          userId: user.id,
          payload: { id },
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível cancelar o convite.')
      }
      await refreshShares()
    },
    [user, refreshShares]
  )

  const getSentStatusForRecord = useCallback(
    (sourceModule: ShareSourceModule, sourceRecordId: string) => {
      return sentShares.filter(
        (s) => s.source_module === sourceModule && s.source_record_id === sourceRecordId
      )
    },
    [sentShares]
  )

  return (
    <FamilyShareContext.Provider
      value={{
        receivedPending,
        sentShares,
        showReceivedModal,
        setShowReceivedModal,
        activeShareItem,
        openShareModal,
        closeShareModal,
        refreshShares,
        sendShare,
        respondShare,
        cancelShare,
        getSentStatusForRecord,
      }}
    >
      {children}
    </FamilyShareContext.Provider>
  )
}

export function useFamilyShare() {
  const ctx = useContext(FamilyShareContext)
  if (!ctx) throw new Error('useFamilyShare deve ser usado dentro de FamilyShareProvider')
  return ctx
}
