import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Building2, CalendarCheck, Camera, Check, FileText, Mail, MapPin, Pencil, Phone, Pill, Plus, Search, Sparkles, Stethoscope, Trash2, X } from 'lucide-react'
import { DatePicker } from '../components/ui/DatePicker'
import { TimePicker } from '../components/ui/TimePicker'
import { MoneyInput } from '../components/ui/MoneyInput'
import { formatBRL, parseMoneyInput } from '../lib/money'
import { ShareWithFamilyButton } from '../components/FamilyShareModals'
import { getLocalDateString, getLocalDateTimeString } from '../lib/localDate'
import {
  doctorAddress,
  doctorClinic,
  doctorConditions,
  doctorLocationText,
  doctorPhone,
  findDoctorByName,
  normalizeDoctorName,
  parseConsultDescription,
} from '../lib/healthDoctors'
import { CrohnModule } from '../components/CrohnModule'
import { HealthSmartIntakeModal } from '../components/HealthSmartIntakeModal'
import { neon } from '../lib/neon'
import { useAuth } from '../contexts/AuthContext'
import { useFamily } from '../contexts/FamilyContext'
import type {
  AgendaItem,
  HealthAppointment,
  HealthDoctor,
  HealthMedication,
  HealthRecord,
  HealthRecordType,
} from '../types/database'

type SaudeTab = 'appointments' | 'doctors' | 'medications' | 'records' | 'crohn'

export function SaudePage() {
  const { user } = useAuth()
  const { members, folders, selectedMemberId } = useFamily()

  const [activeTab, setActiveTab] = useState<SaudeTab>('appointments')
  const [appointments, setAppointments] = useState<HealthAppointment[]>([])
  const [healthAgendaItems, setHealthAgendaItems] = useState<AgendaItem[]>([])
  const [medications, setMedications] = useState<HealthMedication[]>([])
  const [records, setRecords] = useState<HealthRecord[]>([])
  const [doctors, setDoctors] = useState<HealthDoctor[]>([])
  const [loading, setLoading] = useState(true)

  // Modals
  const [showSmartAIModal, setShowSmartAIModal] = useState(false)
  const [showCreateMenu, setShowCreateMenu] = useState(false)
  const [showConsultModal, setShowConsultModal] = useState(false)
  const [editingConsultId, setEditingConsultId] = useState<string | null>(null)
  const [consultTitle, setConsultTitle] = useState('')
  const [consultDoctor, setConsultDoctor] = useState('')
  const [consultDoctorId, setConsultDoctorId] = useState('')
  const [consultSpecialty, setConsultSpecialty] = useState('')
  const [consultClinic, setConsultClinic] = useState('')
  const [consultDate, setConsultDate] = useState('')
  const [consultTime, setConsultTime] = useState('')
  const [consultAllDay, setConsultAllDay] = useState(false)
  const [consultAddress, setConsultAddress] = useState('')
  const [consultPrep, setConsultPrep] = useState('')
  const [consultNotes, setConsultNotes] = useState('')
  const [consultError, setConsultError] = useState('')
  const [savingConsult, setSavingConsult] = useState(false)
  const [showApptModal, setShowApptModal] = useState(false)
  const [showEmailModal, setShowEmailModal] = useState(false)
  const [showMedModal, setShowMedModal] = useState(false)
  const [showRecordModal, setShowRecordModal] = useState(false)

  // Médicos cadastrados
  const [doctorSearch, setDoctorSearch] = useState('')
  const [showDoctorModal, setShowDoctorModal] = useState(false)
  const [editingDoctorId, setEditingDoctorId] = useState<string | null>(null)
  const [docFormName, setDocFormName] = useState('')
  const [docFormSpecialty, setDocFormSpecialty] = useState('')
  const [docFormConditions, setDocFormConditions] = useState('')
  const [docFormClinic, setDocFormClinic] = useState('')
  const [docFormAddress, setDocFormAddress] = useState('')
  const [docFormPhone, setDocFormPhone] = useState('')
  const [docFormInsurance, setDocFormInsurance] = useState('')
  const [docFormNotes, setDocFormNotes] = useState('')
  const [doctorFormError, setDoctorFormError] = useState('')
  const [doctorListError, setDoctorListError] = useState('')
  const [savingDoctor, setSavingDoctor] = useState(false)
  const [deletingDoctorId, setDeletingDoctorId] = useState<string | null>(null)

  useEffect(() => {
    const onOpenCreate = () => {
      setAppointmentAt(getLocalDateTimeString(new Date()))
      setShowApptModal(true)
    }
    window.addEventListener('hub:open-create', onOpenCreate)
    return () => window.removeEventListener('hub:open-create', onOpenCreate)
  }, [])

  // AI Email extraction
  const [emailRaw, setEmailRaw] = useState('')
  const [extracting, setExtracting] = useState(false)
  const [extractError, setExtractError] = useState('')

  // Appointment form
  const [apptMemberId, setApptMemberId] = useState('')
  const [doctorName, setDoctorName] = useState('')
  const [apptDoctorId, setApptDoctorId] = useState('')
  const [apptError, setApptError] = useState('')
  const [specialty, setSpecialty] = useState('')
  const [location, setLocation] = useState('')
  const [appointmentAt, setAppointmentAt] = useState(() =>
    new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  )
  const [prepNotes, setPrepNotes] = useState('')
  const [reimbEligible, setReimbEligible] = useState(false)
  const [reimbAmount, setReimbAmount] = useState('')
  const [reimbStatus, setReimbStatus] = useState<'pending' | 'requested' | 'reimbursed'>('pending')
  const [reimbReceiptUrl, setReimbReceiptUrl] = useState('')
  const [quickSymptomNote, setQuickSymptomNote] = useState('')
  const [doseLog, setDoseLog] = useState<Record<string, string>>({})

  // Medication form
  const [medMemberId, setMedMemberId] = useState('')
  const [medName, setMedName] = useState('')
  const [dosage, setDosage] = useState('')
  const [selectedMedPeriods, setSelectedMedPeriods] = useState<string[]>(['Manhã'])
  const [isContinuous, setIsContinuous] = useState(true)
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [endDate, setEndDate] = useState('')
  const [taperingNotes, setTaperingNotes] = useState('')

  // Record form
  const [recMemberId, setRecMemberId] = useState('')
  const [recordType, setRecordType] = useState<HealthRecordType>('prescription')
  const [recTitle, setRecTitle] = useState('')
  const [recDesc, setRecDesc] = useState('')
  const [recFileUrl, setRecFileUrl] = useState('')
  const [recDate, setRecDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [recordSearch, setRecordSearch] = useState('')
  const [recDoctorName, setRecDoctorName] = useState('')
  const [recDoctorId, setRecDoctorId] = useState('')
  const [recError, setRecError] = useState('')

  const loadAll = useCallback(async () => {
    if (!user) return
    setLoading(true)
    const [apptsRes, medsRes, recsRes, docsRes] = await Promise.all([
      fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'load_appointments', userId: user.id }),
      }).then((res) => res.json()),
      fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'load_medications', userId: user.id }),
      }).then((res) => res.json()),
      fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'load_records', userId: user.id }),
      }).then((res) => res.json()),
      fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'load_doctors', userId: user.id }),
      }).then((res) => res.json()),
    ])
    if (apptsRes?.rows) setAppointments(apptsRes.rows as HealthAppointment[])
    if (medsRes?.rows) setMedications(medsRes.rows as HealthMedication[])
    if (recsRes?.rows) setRecords(recsRes.rows as HealthRecord[])
    if (docsRes?.rows) setDoctors(docsRes.rows as HealthDoctor[])
    try {
      const agRes = await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'load_agenda', userId: user.id }),
      }).then((r) => r.json())
      if (Array.isArray(agRes?.rows)) {
        setHealthAgendaItems(agRes.rows as AgendaItem[])
      }
    } catch {
      // ignore
    }
    setLoading(false)
  }, [user])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const defaultMemberId =
    selectedMemberId !== 'all' ? selectedMemberId : members[0]?.id || ''
  const healthFolder =
    folders.find((f) => f.name.toLowerCase().includes('saúd') || f.name.toLowerCase().includes('saud')) ||
    folders[0]

// Médico vinculado em cada formulário: pelo seletor ou pelo nome digitado
  // que bate exatamente com um cadastro (caixa, acentos e Dr./Dra. ignorados).
  const consultLinkedDoctor =
    doctors.find((d) => d.id === consultDoctorId) || findDoctorByName(doctors, consultDoctor)
  const apptLinkedDoctor =
    doctors.find((d) => d.id === apptDoctorId) || findDoctorByName(doctors, doctorName)
  const recLinkedDoctor =
    doctors.find((d) => d.id === recDoctorId) || findDoctorByName(doctors, recDoctorName)

  const filteredDoctors = useMemo(() => {
    const q = normalizeDoctorName(doctorSearch)
    const sorted = [...doctors].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    if (!q) return sorted
    return sorted.filter((d) =>
      normalizeDoctorName(
        [
          d.name,
          d.specialty || '',
          doctorConditions(d),
          doctorClinic(d),
          doctorAddress(d),
          doctorPhone(d),
          d.insurance_info || '',
          d.notes || '',
        ].join(' ')
      ).includes(q)
    )
  }, [doctors, doctorSearch])

  function openNewDoctorModal() {
    setEditingDoctorId(null)
    setDocFormName('')
    setDocFormSpecialty('')
    setDocFormConditions('')
    setDocFormClinic('')
    setDocFormAddress('')
    setDocFormPhone('')
    setDocFormInsurance('')
    setDocFormNotes('')
    setDoctorFormError('')
    setShowDoctorModal(true)
  }

  function openEditDoctorModal(doctor: HealthDoctor) {
    setEditingDoctorId(doctor.id)
    setDocFormName(doctor.name)
    setDocFormSpecialty(doctor.specialty || '')
    setDocFormConditions(doctorConditions(doctor))
    setDocFormClinic(doctorClinic(doctor))
    setDocFormAddress(doctorAddress(doctor))
    setDocFormPhone(doctorPhone(doctor))
    setDocFormInsurance(doctor.insurance_info || '')
    setDocFormNotes(doctor.notes || '')
    setDoctorFormError('')
    setShowDoctorModal(true)
  }

  async function handleSaveDoctor(e: FormEvent) {
    e.preventDefault()
    if (!user || savingDoctor) return
    if (!docFormName.trim()) {
      setDoctorFormError('Informe o nome do médico.')
      return
    }
    setSavingDoctor(true)
    setDoctorFormError('')
    try {
      const res = await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: editingDoctorId ? 'update_doctor' : 'create_doctor',
          userId: user.id,
          payload: {
            id: editingDoctorId || undefined,
            name: docFormName.trim(),
            specialty: docFormSpecialty.trim() || null,
            conditions: docFormConditions.trim() || null,
            clinic: docFormClinic.trim() || null,
            address: docFormAddress.trim() || null,
            phone: docFormPhone.trim() || null,
            insurance_info: docFormInsurance.trim() || null,
            notes: docFormNotes.trim() || null,
          },
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.row) {
        setDoctorFormError(json?.error || 'Não foi possível salvar o médico. Tente novamente.')
        return
      }
      const saved = json.row as HealthDoctor
      setDoctors((prev) =>
        editingDoctorId
          ? prev.map((d) => (d.id === saved.id ? saved : d))
          : [...prev, saved]
      )
      setShowDoctorModal(false)
      setEditingDoctorId(null)
    } catch {
      setDoctorFormError('Erro de conexão ao salvar o médico. Verifique sua internet e tente de novo.')
    } finally {
      setSavingDoctor(false)
    }
  }

  async function handleDeleteDoctor(doctor: HealthDoctor) {
    if (!user || deletingDoctorId) return
    const confirmed = window.confirm(
      `Excluir o cadastro de ${doctor.name}? As consultas e registros já lançados não serão apagados.`
    )
    if (!confirmed) return
    setDeletingDoctorId(doctor.id)
    setDoctorListError('')
    try {
      const res = await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete_doctor',
          userId: user.id,
          payload: { id: doctor.id },
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        setDoctorListError(json?.error || 'Não foi possível excluir o médico. Tente novamente.')
        return
      }
      setDoctors((prev) => prev.filter((d) => d.id !== doctor.id))
      if (consultDoctorId === doctor.id) setConsultDoctorId('')
      if (apptDoctorId === doctor.id) setApptDoctorId('')
      if (recDoctorId === doctor.id) setRecDoctorId('')
    } catch {
      setDoctorListError('Erro de conexão ao excluir o médico. Verifique sua internet e tente de novo.')
    } finally {
      setDeletingDoctorId(null)
    }
  }

  // Ao digitar/escolher um nome que bate com cadastro, preenche só o que
  // estiver vazio, sem apagar o que ela já digitou.
  function handleConsultDoctorNameChange(value: string) {
    setConsultDoctor(value)
    const match = findDoctorByName(doctors, value)
    setConsultDoctorId(match?.id || '')
    if (match) {
      if (!consultSpecialty.trim() && match.specialty) setConsultSpecialty(match.specialty)
      if (!consultClinic.trim() && doctorClinic(match)) setConsultClinic(doctorClinic(match))
      if (!consultAddress.trim() && doctorAddress(match)) setConsultAddress(doctorAddress(match))
    }
  }

  function handleSelectConsultDoctor(doctorId: string) {
    setConsultDoctorId(doctorId)
    const doc = doctors.find((d) => d.id === doctorId)
    if (!doc) return
    setConsultDoctor(doc.name)
    if (doc.specialty) setConsultSpecialty(doc.specialty)
    if (doctorClinic(doc)) setConsultClinic(doctorClinic(doc))
    if (doctorAddress(doc)) setConsultAddress(doctorAddress(doc))
  }

  function handleApptDoctorNameChange(value: string) {
    setDoctorName(value)
    const match = findDoctorByName(doctors, value)
    setApptDoctorId(match?.id || '')
    if (match) {
      if (!specialty.trim() && match.specialty) setSpecialty(match.specialty)
      if (!location.trim() && doctorLocationText(match)) setLocation(doctorLocationText(match))
    }
  }

  function handleSelectApptDoctor(doctorId: string) {
    setApptDoctorId(doctorId)
    const doc = doctors.find((d) => d.id === doctorId)
    if (!doc) return
    setDoctorName(doc.name)
    if (doc.specialty) setSpecialty(doc.specialty)
    if (doctorLocationText(doc)) setLocation(doctorLocationText(doc))
  }

  function handleRecDoctorNameChange(value: string) {
    setRecDoctorName(value)
    const match = findDoctorByName(doctors, value)
    setRecDoctorId(match?.id || '')
  }

  function handleSelectRecDoctor(doctorId: string) {
    setRecDoctorId(doctorId)
    const doc = doctors.find((d) => d.id === doctorId)
    if (doc) setRecDoctorName(doc.name)
  }

  // Nome extraído por e-mail/foto que bate com cadastro: completa
  // especialidade/local vazios a partir do cadastro.
  function applyExtractedDoctor(data: {
    doctor_name?: string
    specialty?: string
    location?: string
  }) {
    const extractedName = data.doctor_name || ''
    const match = findDoctorByName(doctors, extractedName)
    setDoctorName(extractedName)
    setApptDoctorId(match?.id || '')
    setSpecialty(data.specialty || match?.specialty || '')
    setLocation(data.location || (match ? doctorLocationText(match) : ''))
  }

  const visibleHealthAgendaItems = useMemo(() => {
    if (!healthFolder) return []
    return healthAgendaItems.filter((item) => item.folder_id === healthFolder.id)
  }, [healthAgendaItems, healthFolder])

  function openNewConsultModal() {
    setShowCreateMenu(false)
    setEditingConsultId(null)
    setConsultTitle('')
    setConsultDoctor('')
    setConsultDoctorId('')
    setConsultSpecialty('')
    setConsultClinic('')
    setConsultDate('')
    setConsultTime('')
    setConsultAllDay(false)
    setConsultAddress('')
    setConsultPrep('')
    setConsultNotes('')
    setConsultError('')
    setShowConsultModal(true)
  }

  function openEditConsultModal(item: AgendaItem) {
    setShowCreateMenu(false)
    setEditingConsultId(item.id)
    setConsultTitle(item.title)
    // Interpreta as linhas estruturadas da descrição de volta para os
    // campos, para não duplicar ao salvar a edição.
    const parsed = parseConsultDescription(item.description)
    setConsultDoctor(parsed.doctor)
    setConsultDoctorId(findDoctorByName(doctors, parsed.doctor)?.id || '')
    setConsultSpecialty(parsed.specialty)
    setConsultClinic(parsed.clinic)
    const isList = item.source_type === 'list'
    if (isList) {
      setConsultDate('')
      setConsultTime('')
      setConsultAllDay(false)
    } else {
      const d = new Date(item.start_at)
      setConsultDate(getLocalDateString(d))
      setConsultTime(
        item.all_day
          ? ''
          : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      )
      setConsultAllDay(Boolean(item.all_day))
    }
    const rawLocation = item.location || ''
    setConsultAddress(
      parsed.clinic && rawLocation.startsWith(`${parsed.clinic} — `)
        ? rawLocation.slice(parsed.clinic.length + 3)
        : parsed.clinic && rawLocation === parsed.clinic
          ? ''
          : rawLocation
    )
    setConsultPrep(parsed.prep)
    setConsultNotes(parsed.notes)
    setConsultError('')
    setShowConsultModal(true)
  }

  async function handleSaveConsult(e: FormEvent) {
    e.preventDefault()
    if (!user || !consultTitle.trim() || savingConsult) return
    setConsultError('')

    // Situação D: Somente horário, sem data
    if (!consultDate && consultTime && !consultAllDay) {
      setConsultError('Informe uma data para utilizar um horário.')
      return
    }

    setSavingConsult(true)
    try {
      const linked = consultLinkedDoctor
      const effectiveDoctor = consultDoctor.trim() || linked?.name || ''
      const effectiveSpecialty = consultSpecialty.trim() || linked?.specialty?.trim() || ''
      const effectiveClinic =
        consultClinic.trim() || (linked ? doctorClinic(linked) : '')
      const effectiveAddress =
        consultAddress.trim() || (linked ? doctorAddress(linked) : '')
      const detailsParts: string[] = []
      if (effectiveDoctor) detailsParts.push(`Profissional: ${effectiveDoctor}`)
      if (effectiveSpecialty) detailsParts.push(`Especialidade: ${effectiveSpecialty}`)
      if (effectiveClinic) detailsParts.push(`Clínica/Lab: ${effectiveClinic}`)
      if (linked && doctorConditions(linked)) {
        detailsParts.push(`Condições acompanhadas: ${doctorConditions(linked)}`)
      }
      if (linked && doctorPhone(linked)) {
        detailsParts.push(`Telefone: ${doctorPhone(linked)}`)
      }
      if (consultPrep.trim()) detailsParts.push(`Preparo: ${consultPrep.trim()}`)
      if (consultNotes.trim()) detailsParts.push(consultNotes.trim())
      const fullDescription = detailsParts.join('\n') || null

      const fullLocation =
        [effectiveClinic, effectiveAddress].filter(Boolean).join(' — ') || null

      // Situação C: Sem data e sem horário -> Listas (source_type: 'list')
      // Situação B: Somente data ou Dia inteiro -> Agenda Dia inteiro
      // Situação A: Data e horário -> Agenda com horário
      const hasDate = Boolean(consultDate)
      const isAllDay = !hasDate || consultAllDay || !consultTime
      const sourceType = hasDate ? 'manual' : 'list'
      const startDateObj = hasDate
        ? new Date(`${consultDate}T${isAllDay ? '09:00' : consultTime}:00`)
        : new Date()
      const endDateObj = new Date(startDateObj.getTime() + 3600000)

      const payload = {
        id: editingConsultId || undefined,
        title: consultTitle.trim(),
        description: fullDescription,
        location: fullLocation,
        start_at: startDateObj.toISOString(),
        end_at: hasDate ? endDateObj.toISOString() : null,
        all_day: isAllDay,
        folder_id: healthFolder?.id || null,
        recurrence_rule: 'none',
        source_type: sourceType,
      }

      const res = await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: editingConsultId ? 'update_agenda' : 'create_agenda',
          userId: user.id,
          payload,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.row) {
        setConsultError(json.error || 'Não foi possível salvar. Tente novamente.')
        return
      }

      setShowConsultModal(false)
      setEditingConsultId(null)
      await loadAll()
    } catch {
      setConsultError('Erro de conexão ao salvar consulta/exame.')
    } finally {
      setSavingConsult(false)
    }
  }

  const filteredAppointments = useMemo(
    () =>
      appointments.filter(
        (a) => selectedMemberId === 'all' || a.family_member_id === selectedMemberId
      ),
    [appointments, selectedMemberId]
  )

  const filteredMedications = useMemo(
    () =>
      medications.filter(
        (m) => selectedMemberId === 'all' || m.family_member_id === selectedMemberId
      ),
    [medications, selectedMemberId]
  )

  const filteredRecords = useMemo(
    () =>
      records.filter((r) => {
        if (selectedMemberId !== 'all' && r.family_member_id !== selectedMemberId) return false
        if (recordSearch.trim()) {
          const q = recordSearch.toLowerCase()
          const match =
            r.title.toLowerCase().includes(q) ||
            (r.description || '').toLowerCase().includes(q) ||
            r.record_type.toLowerCase().includes(q)
          if (!match) return false
        }
        return true
      }),
    [records, selectedMemberId, recordSearch]
  )

  async function handleExtractAppointmentEmail(e: FormEvent) {
    e.preventDefault()
    if (!emailRaw.trim()) return
    setExtracting(true)
    setExtractError('')
    try {
      const res = await fetch('/api/extrair-documento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo: 'consulta', texto: emailRaw }),
      })
      if (!res.ok) throw new Error('Falha ao extrair dados do e-mail.')
      const data = await res.json()
      applyExtractedDoctor(data)
      if (data.appointment_at) {
        const d = new Date(data.appointment_at)
        if (!isNaN(d.getTime())) {
          setAppointmentAt(
            new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
          )
        }
      }
      setPrepNotes(data.preparation_notes || '')
      setShowEmailModal(false)
      setShowApptModal(true)
    } catch {
      setExtractError(
        'Não foi possível extrair os dados com IA no momento. Você pode preencher manualmente.'
      )
    } finally {
      setExtracting(false)
    }
  }

  async function handleScanAppointmentFile(file: File) {
    setExtracting(true)
    setExtractError('')
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
          const result = String(reader.result || '')
          resolve(result.split(',')[1] || '')
        }
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      const res = await fetch('/api/extrair-documento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'consulta',
          imageBase64: base64,
          mimeType: file.type || 'image/jpeg',
        }),
      })
      if (!res.ok) throw new Error('Falha ao ler imagem.')
      const data = await res.json()
      applyExtractedDoctor(data)
      if (data.appointment_at) {
        const d = new Date(data.appointment_at)
        if (!isNaN(d.getTime())) {
          setAppointmentAt(
            new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
          )
        }
      }
      setPrepNotes(data.preparation_notes || '')
      setShowApptModal(true)
    } catch {
      setExtractError('Não foi possível ler os dados da imagem. Preencha manualmente.')
      setShowApptModal(true)
    } finally {
      setExtracting(false)
    }
  }

  async function handleCreateAppointment(e: FormEvent) {
    e.preventDefault()
    if (!user || !doctorName.trim()) return
    setApptError('')

    const linked = apptLinkedDoctor
    const effectiveSpecialty = specialty.trim() || linked?.specialty?.trim() || ''
    const effectiveLocation =
      location.trim() || (linked ? doctorLocationText(linked) : '')
    const prepParts = [prepNotes.trim()]
    if (linked && doctorConditions(linked)) {
      prepParts.push(`Condições acompanhadas: ${doctorConditions(linked)}`)
    }
    if (linked && doctorPhone(linked)) {
      prepParts.push(`Telefone: ${doctorPhone(linked)}`)
    }
    const effectivePrep =
      prepParts.filter(Boolean).join('\n') || null

    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_appointment',
        userId: user.id,
        payload: {
          family_member_id: null,
          folder_id: healthFolder?.id || null,
          doctor_name: doctorName.trim(),
          specialty: effectiveSpecialty || null,
          location: effectiveLocation || null,
          appointment_at: new Date(appointmentAt).toISOString(),
          preparation_notes: effectivePrep,
          reimbursement_eligible: reimbEligible,
          reimbursement_amount: reimbEligible ? parseMoneyInput(reimbAmount) : null,
          reimbursement_status: reimbEligible ? reimbStatus : 'pending',
          reimbursement_receipt_url:
            reimbEligible && reimbReceiptUrl.trim() ? reimbReceiptUrl.trim() : null,
          source_email_raw: emailRaw.trim() || null,
        },
      }),
    })
    const resJson = await res.json()
    if (res.ok && resJson.row) {
      const appt = resJson.row as HealthAppointment
      await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_agenda',
          userId: user.id,
          payload: {
            folder_id: healthFolder?.id || null,
            title: `Consulta: ${appt.doctor_name}${appt.specialty ? ` (${appt.specialty})` : ''}`,
            description: [appt.location, appt.preparation_notes].filter(Boolean).join(' • ') || null,
            location: appt.location || null,
            start_at: appt.appointment_at,
            alarm_minutes_before: 60,
            source_type: 'health_appointment',
          },
        }),
      })
      setAppointments((prev) => [...prev, appt])
      setDoctorName('')
      setApptDoctorId('')
      setSpecialty('')
      setLocation('')
      setPrepNotes('')
      setReimbEligible(false)
      setReimbAmount('')
      setReimbReceiptUrl('')
      setEmailRaw('')
      setShowApptModal(false)
    } else {
      setApptError(resJson?.error || 'Não foi possível salvar a consulta. Tente novamente.')
    }
  }

  async function handleQuickSymptomSubmit(e: FormEvent) {
    e.preventDefault()
    const targetMember = defaultMemberId || user?.id
    if (!user || !targetMember || !quickSymptomNote.trim()) return
    const { data: created } = await neon
      .from('health_records')
      .insert([
        {
          user_id: user.id,
          family_member_id: targetMember,
          record_type: 'clinical_note',
          title: 'Observação / Sintoma',
          description: quickSymptomNote.trim(),
          record_date: new Date().toISOString().slice(0, 10),
        },
      ])
      .select()
      .single()
    if (created) {
      setRecords((prev) => [created as HealthRecord, ...prev])
      setQuickSymptomNote('')
    }
  }

  async function handleToggleAppt(appt: HealthAppointment) {
    const nextStatus = appt.status === 'completed' ? 'scheduled' : 'completed'
    setAppointments((prev) =>
      prev.map((a) => (a.id === appt.id ? { ...a, status: nextStatus } : a))
    )
    await neon.from('health_appointments').update({ status: nextStatus }).eq('id', appt.id)
    if (appt.agenda_item_id) {
      await neon
        .from('agenda_items')
        .update({
          is_completed: nextStatus === 'completed',
          completed_at: nextStatus === 'completed' ? new Date().toISOString() : null,
        })
        .eq('id', appt.agenda_item_id)
    }
  }

  async function handleCreateMedication(e: FormEvent) {
    e.preventDefault()
    if (!user || !medName.trim()) return
    const times = selectedMedPeriods.length > 0 ? selectedMedPeriods : ['Manhã']

    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_medication',
        userId: user.id,
        payload: {
          family_member_id: null,
          folder_id: healthFolder?.id || null,
          name: medName.trim(),
          dosage: dosage.trim() || '-',
          schedule_times: times,
          is_continuous: isContinuous,
          start_date: startDate || new Date().toISOString().slice(0, 10),
          end_date: endDate || null,
          tapering_notes: taperingNotes.trim() || null,
        },
      }),
    })
    const resJson = await res.json()
    if (res.ok && resJson.row) {
      setMedications((prev) => [resJson.row as HealthMedication, ...prev])
      setMedName('')
      setDosage('')
      setSelectedMedPeriods(['Manhã'])
      setEndDate('')
      setTaperingNotes('')
      setShowMedModal(false)
    }
  }

  async function handleCreateRecord(e: FormEvent) {
    e.preventDefault()
    if (!user || !recTitle.trim()) return
    setRecError('')

    const linked = recLinkedDoctor
    const doctorLabel = recDoctorName.trim() || linked?.name || ''
    const descParts: string[] = []
    if (doctorLabel) {
      descParts.push(
        linked?.specialty
          ? `Médico: ${doctorLabel} (${linked.specialty})`
          : `Médico: ${doctorLabel}`
      )
    }
    if (linked && doctorConditions(linked)) {
      descParts.push(`Condições acompanhadas: ${doctorConditions(linked)}`)
    }
    if (recDesc.trim()) descParts.push(recDesc.trim())

    const res = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_record',
        userId: user.id,
        payload: {
          family_member_id: null,
          record_type: recordType,
          title: recTitle.trim(),
          description: descParts.join('\n') || null,
          file_url: recFileUrl.trim() || null,
          record_date: recDate,
        },
      }),
    })
    const resJson = await res.json()
    if (res.ok && resJson.row) {
      setRecords((prev) => [resJson.row as HealthRecord, ...prev])
      setRecTitle('')
      setRecDesc('')
      setRecFileUrl('')
      setRecDoctorName('')
      setRecDoctorId('')
      setShowRecordModal(false)
    } else {
      setRecError(resJson?.error || 'Não foi possível salvar o registro. Tente novamente.')
    }
  }

  async function handleToggleMedication(m: HealthMedication) {
    const nextActive = !m.active
    setMedications((prev) => prev.map((x) => (x.id === m.id ? { ...x, active: nextActive } : x)))
    await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_medication',
        userId: user?.id,
        payload: { id: m.id, active: nextActive },
      }),
    })
  }

  async function handleDeleteMedication(id: string) {
    setMedications((prev) => prev.filter((x) => x.id !== id))
    await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_medication', userId: user?.id, payload: { id } }),
    })
  }

  async function handleDeleteRecord(id: string) {
    setRecords((prev) => prev.filter((r) => r.id !== id))
    await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_record', userId: user?.id, payload: { id } }),
    })
  }

  return (
    <div className="chrome-stage p-2.5 sm:p-4 space-y-4">
      <div className="chrome-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5 sm:p-4">
        <div className="flex items-center gap-3">
          <span className="chrome-pill-active flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
            <Stethoscope className="h-5 w-5 text-[#08090B]" strokeWidth={2.2} />
          </span>
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight bg-gradient-to-b from-[#FFFFFF] via-[#E8E8E8] to-[#9EA3AC] bg-clip-text text-transparent">
              Saúde
            </h2>
            <p className="text-xs text-[#B8BBC1]">
              Consultas, medicações e histórico clínico
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowSmartAIModal(true)}
          className="chrome-btn-secondary group inline-flex items-center gap-3 rounded-2xl px-4 py-2.5 text-left transition-all duration-150 hover:brightness-110 active:scale-[0.99] cursor-pointer w-full sm:w-auto"
        >
          <span className="chrome-pill-active flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
            <Sparkles className="h-4 w-4 text-[#08090B]" strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <span className="block text-xs sm:text-sm font-extrabold tracking-wide uppercase bg-gradient-to-b from-[#FFFFFF] via-[#E8E8E8] to-[#9EA3AC] bg-clip-text text-transparent">
              IA Inteligente
            </span>
            <span className="block text-[11px] text-[#B8BBC1] leading-snug">
              Envie documentos e deixe a IA organizar sua saúde.
            </span>
          </div>
        </button>
      </div>

      {user && (
        <HealthSmartIntakeModal
          open={showSmartAIModal}
          onClose={() => setShowSmartAIModal(false)}
          userId={user.id}
          defaultMemberId={members[0]?.id || ''}
          healthFolderId={
            folders.find((f) => f.name.toLowerCase().includes('saúd') || f.name.toLowerCase().includes('saud'))
              ?.id || null
          }
          existingTitles={[...records.map((r) => r.title), ...appointments.map((a) => a.doctor_name)]}
          doctors={doctors}
          onSaved={loadAll}
          onOpenManualAppointment={() => {
            setAppointmentAt(getLocalDateTimeString(new Date()))
            setShowApptModal(true)
          }}
        />
      )}

      {/* Dashboard de Saúde */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
        <div
          className="chrome-card rounded-2xl p-3.5 relative overflow-hidden"
          style={{ borderLeft: '3px solid #9B5CFF' }}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B8BBC1]">
            Próximas Consultas
          </p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-[#F4F4F4]">
            {appointments.filter((a) => a.status === 'scheduled').length}
          </p>
        </div>
        <div
          className="chrome-card rounded-2xl p-3.5 relative overflow-hidden"
          style={{ borderLeft: '3px solid #00FF88' }}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B8BBC1]">
            Medicações Ativas
          </p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-[#F4F4F4]">
            {medications.filter((m) => m.active).length}
          </p>
        </div>
        <div
          className="chrome-card rounded-2xl p-3.5 relative overflow-hidden"
          style={{ borderLeft: '3px solid #FF35B8' }}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B8BBC1]">
            Reembolsos Pendentes
          </p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-[#F4F4F4]">
            {
              appointments.filter(
                (a) => a.reimbursement_eligible && a.reimbursement_status !== 'reimbursed'
              ).length
            }
          </p>
        </div>
        <div
          className="chrome-card rounded-2xl p-3.5 relative overflow-hidden"
          style={{ borderLeft: '3px solid #00E5FF' }}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B8BBC1]">
            Prontuário
          </p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-[#F4F4F4]">
            {records.length}
          </p>
        </div>
      </div>

      {/* Sub-abas */}
      <div className="chrome-capsule grid grid-cols-2 sm:inline-flex items-center gap-1.5 rounded-2xl p-1.5 w-full sm:w-auto">
        <button
          type="button"
          onClick={() => setActiveTab('appointments')}
          className={`inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'appointments'
              ? 'chrome-pill-active text-[#08090B]'
              : 'text-[#B8BBC1] hover:text-[#F4F4F4] hover:bg-white/5'
          }`}
        >
          <Stethoscope className="h-3.5 w-3.5" strokeWidth={1.9} />
          <span>Consultas e Exames</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('doctors')}
          className={`inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'doctors'
              ? 'chrome-pill-active text-[#08090B]'
              : 'text-[#B8BBC1] hover:text-[#F4F4F4] hover:bg-white/5'
          }`}
        >
          <Stethoscope className="h-3.5 w-3.5" strokeWidth={1.9} />
          <span>Médicos</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('medications')}
          className={`inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'medications'
              ? 'chrome-pill-active text-[#08090B]'
              : 'text-[#B8BBC1] hover:text-[#F4F4F4] hover:bg-white/5'
          }`}
        >
          <Pill className="h-3.5 w-3.5" strokeWidth={1.9} />
          <span>Medicações</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('records')}
          className={`inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'records'
              ? 'chrome-pill-active text-[#08090B]'
              : 'text-[#B8BBC1] hover:text-[#F4F4F4] hover:bg-white/5'
          }`}
        >
          <FileText className="h-3.5 w-3.5" strokeWidth={1.9} />
          <span>Receitas e Prontuário</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('crohn')}
          className={`inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'crohn'
              ? 'chrome-pill-active text-[#08090B]'
              : 'text-[#B8BBC1] hover:text-[#F4F4F4] hover:bg-white/5'
          }`}
        >
          <span>Controle Diário</span>
        </button>
      </div>

      {loading ? (
        <div className="chrome-card rounded-2xl p-8 text-center text-sm text-[#B8BBC1]">
          Carregando dados de saúde...
        </div>
      ) : activeTab === 'appointments' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B8BBC1]">
              Consultas e Exames ({visibleHealthAgendaItems.length + filteredAppointments.length})
            </p>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowCreateMenu((v) => !v)}
                className="chrome-pill-active inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold tracking-wide text-[#08090B] hover:brightness-105 active:scale-95 transition-all cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                <span>Criar</span>
              </button>
              {showCreateMenu && (
                <div className="chrome-panel absolute right-0 mt-1.5 z-30 min-w-[180px] rounded-xl p-1.5 shadow-2xl">
                  <button
                    type="button"
                    onClick={openNewConsultModal}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-[#F4F4F4] hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <Stethoscope className="h-3.5 w-3.5 text-[#00FF88]" />
                    <span>Consulta e Exame</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {visibleHealthAgendaItems.length === 0 && filteredAppointments.length === 0 ? (
            <div className="chrome-card rounded-2xl p-8 text-center text-sm text-[#B8BBC1]">
              Nenhuma consulta ou exame cadastrado.
            </div>
          ) : (
            <>
              {visibleHealthAgendaItems.map((item) => {
                const isList = item.source_type === 'list'
                const accent = healthFolder?.color || '#00FF88'
                return (
                  <div
                    key={item.id}
                    className={`chrome-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 ${
                      item.is_completed ? 'opacity-60' : ''
                    }`}
                    style={{
                      border: `1.5px solid ${accent}88`,
                      borderLeft: `4px solid ${accent}`,
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-bold text-[#F4F4F4] ${
                            item.is_completed ? 'line-through text-[#858991]' : ''
                          }`}
                        >
                          {item.title}
                        </span>
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                          style={{
                            border: `1px solid ${accent}`,
                            backgroundColor: `${accent}20`,
                            color: '#F4F4F4',
                          }}
                        >
                          {healthFolder?.name || 'Saúde'}
                        </span>
                        {isList && (
                          <span className="rounded-full border border-white/20 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-[#B8BBC1]">
                            Sem data (em Listas)
                          </span>
                        )}
                      </div>
                      {!isList && (
                        <p className="mt-1 text-xs text-[#B8BBC1] tabular-nums">
                          {item.all_day
                            ? `${new Date(item.start_at).toLocaleDateString('pt-BR')} • Dia inteiro`
                            : new Date(item.start_at).toLocaleString('pt-BR', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                          {item.location ? ` • ${item.location}` : ''}
                        </p>
                      )}
                      {item.description && (
                        <p className="mt-1 text-xs text-[#858991] whitespace-pre-line">
                          {item.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <ShareWithFamilyButton
                        item={{
                          sourceModule: 'saude',
                          recordType: 'appointment',
                          sourceRecordId: item.id,
                          title: item.title,
                          summary: item.description || item.location || undefined,
                          eventDate: item.start_at,
                          recordPayload: {
                            doctor_name: item.title,
                            location: item.location,
                            appointment_at: item.start_at,
                            preparation_notes: item.description,
                          },
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => openEditConsultModal(item)}
                        title="Editar consulta/exame"
                        className="chrome-btn-secondary inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#E8E8E8] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Editar</span>
                      </button>
                    </div>
                  </div>
                )
              })}
              {filteredAppointments.map((a) => {
              const member = members.find((m) => m.id === a.family_member_id)
              return (
                <div
                  key={a.id}
                  className={`chrome-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 ${
                    a.status === 'completed' ? 'opacity-65' : ''
                  }`}
                  style={{ borderLeft: '3px solid #9B5CFF' }}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#F4F4F4]">{a.doctor_name}</span>
                      {a.specialty && (
                        <span className="rounded-full border border-[#FF35B8]/50 bg-[#FF35B8]/15 px-2.5 py-0.5 text-xs font-medium text-[#FF9CE0]">
                          {a.specialty}
                        </span>
                      )}
                      {member && (
                        <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-xs text-[#B8BBC1]">
                          {member.name}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#B8BBC1]">
                      {new Date(a.appointment_at).toLocaleString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {a.location ? ` • ${a.location}` : ''}
                    </p>
                    {a.preparation_notes && (
                      <p className="mt-1.5 text-xs font-medium text-[#FFE066] border border-[#FFE066]/35 bg-[#FFE066]/10 rounded-lg px-2.5 py-1 inline-block">
                        O que levar / Preparo: {a.preparation_notes}
                      </p>
                    )}
                    {a.reimbursement_eligible && (
                      <p className="mt-1 text-xs text-[#00FF88]">
                        Reembolso: {a.reimbursement_status === 'reimbursed' ? 'Reembolsado' : a.reimbursement_status === 'requested' ? 'Solicitado' : 'Pendente'}
                        {a.reimbursement_amount ? ` (${formatBRL(a.reimbursement_amount)})` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <ShareWithFamilyButton
                      item={{
                        sourceModule: 'saude',
                        recordType: 'appointment',
                        sourceRecordId: a.id,
                        title: a.doctor_name,
                        summary: [a.specialty, a.location, a.preparation_notes].filter(Boolean).join(' • ') || undefined,
                        eventDate: a.appointment_at,
                        recordPayload: {
                          doctor_name: a.doctor_name,
                          specialty: a.specialty,
                          location: a.location,
                          appointment_at: a.appointment_at,
                          preparation_notes: a.preparation_notes,
                          reimbursement_eligible: a.reimbursement_eligible,
                        },
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => handleToggleAppt(a)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                        a.status === 'completed'
                          ? 'chrome-btn-secondary text-[#B8BBC1]'
                          : 'chrome-pill-active text-[#08090B]'
                      }`}
                    >
                      <CalendarCheck className="h-3.5 w-3.5" />
                      <span>{a.status === 'completed' ? 'Realizada' : 'Concluir'}</span>
                    </button>
                  </div>
                </div>
              )
            })}
            </>
          )}
        </div>
      ) : activeTab === 'doctors' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B8BBC1]">
              Médicos cadastrados ({doctors.length})
            </p>
            <button
              type="button"
              onClick={openNewDoctorModal}
              className="chrome-pill-active inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold tracking-wide text-[#08090B] hover:brightness-105 active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
              <span>Adicionar médico</span>
            </button>
          </div>

          <div className="relative w-full sm:w-96">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#858991]" />
            <input
              type="search"
              value={doctorSearch}
              onChange={(e) => setDoctorSearch(e.target.value)}
              placeholder="Buscar por nome, especialidade, condição ou clínica..."
              className="chrome-input w-full h-10 rounded-xl pl-9 pr-3 text-xs sm:text-sm text-[#F4F4F4] placeholder:text-[#858991]"
            />
          </div>

          {doctorListError && (
            <p className="rounded-xl border border-[#FF334F]/50 bg-[#FF334F]/15 px-3 py-2 text-xs font-medium text-[#F4F4F4]">
              {doctorListError}
            </p>
          )}

          {doctors.length === 0 ? (
            <div className="chrome-card rounded-2xl p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-[#F4F4F4]">
                Nenhum médico cadastrado ainda.
              </p>
              <p className="text-xs text-[#B8BBC1] max-w-md mx-auto">
                Cadastre seus médicos com especialidade, condições que acompanham, clínica e
                telefone. Ao agendar uma consulta, exame ou lançar uma receita, o cadastro é
                reconhecido pelo nome e preenche os dados automaticamente.
              </p>
              <button
                type="button"
                onClick={openNewDoctorModal}
                className="chrome-pill-active inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold tracking-wide text-[#08090B] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                <span>Cadastrar o primeiro médico</span>
              </button>
            </div>
          ) : filteredDoctors.length === 0 ? (
            <div className="chrome-card rounded-2xl p-8 text-center text-sm text-[#B8BBC1]">
              Nenhum médico encontrado para essa busca.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredDoctors.map((doctor) => (
                <div
                  key={doctor.id}
                  className="chrome-card rounded-2xl p-4 space-y-2"
                  style={{ borderLeft: '3px solid #00E5FF' }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-[#F4F4F4]">{doctor.name}</p>
                      {doctor.specialty && (
                        <span className="mt-1 inline-block rounded-full border border-[#FF35B8]/50 bg-[#FF35B8]/15 px-2.5 py-0.5 text-xs font-medium text-[#FF9CE0]">
                          {doctor.specialty}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditDoctorModal(doctor)}
                        title="Editar médico"
                        className="chrome-btn-secondary inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#E8E8E8] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDoctor(doctor)}
                        disabled={deletingDoctorId === doctor.id}
                        title="Excluir médico"
                        className="chrome-btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-full text-[#E8E8E8] disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {doctorConditions(doctor) && (
                    <p className="text-xs text-[#B8BBC1]">
                      <span className="font-semibold text-[#E8E8E8]">Condições que acompanha: </span>
                      {doctorConditions(doctor)}
                    </p>
                  )}
                  {doctorClinic(doctor) && (
                    <p className="flex items-center gap-1.5 text-xs text-[#B8BBC1]">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-[#858991]" />
                      <span>{doctorClinic(doctor)}</span>
                    </p>
                  )}
                  {doctorAddress(doctor) && (
                    <p className="flex items-center gap-1.5 text-xs text-[#B8BBC1]">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#858991]" />
                      <span>{doctorAddress(doctor)}</span>
                    </p>
                  )}
                  {doctorPhone(doctor) && (
                    <p className="flex items-center gap-1.5 text-xs text-[#B8BBC1]">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-[#858991]" />
                      <span>{doctorPhone(doctor)}</span>
                    </p>
                  )}
                  {doctor.insurance_info && (
                    <p className="text-xs text-[#B8BBC1]">
                      <span className="font-semibold text-[#E8E8E8]">Convênio: </span>
                      {doctor.insurance_info}
                    </p>
                  )}
                  {doctor.notes && (
                    <p className="text-xs text-[#858991] whitespace-pre-line">{doctor.notes}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === 'medications' ? (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setStartDate(getLocalDateString())
                setShowMedModal(true)
              }}
              className="chrome-pill-active inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold text-[#08090B] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Nova Medicação</span>
            </button>
          </div>
          {filteredMedications.length === 0 ? (
            <div className="chrome-card rounded-2xl p-8 text-center text-sm text-[#B8BBC1]">
              Nenhuma medicação cadastrada.
            </div>
          ) : (
            filteredMedications.map((m) => {
              const member = members.find((mb) => mb.id === m.family_member_id)
              return (
                <div
                  key={m.id}
                  className={`chrome-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 ${
                    m.active ? '' : 'opacity-55'
                  }`}
                  style={{ borderLeft: '3px solid #00FF88' }}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-semibold ${
                          m.active ? 'text-[#F4F4F4]' : 'line-through text-[#858991]'
                        }`}
                      >
                        {m.name} — {m.dosage}
                      </span>
                      {!m.active && (
                        <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-xs text-[#B8BBC1]">
                          Concluído
                        </span>
                      )}
                      {member && (
                        <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-xs text-[#B8BBC1]">
                          {member.name}
                        </span>
                      )}
                      <span className="rounded-full border border-[#00FF88]/40 bg-[#00FF88]/10 px-2.5 py-0.5 text-xs font-medium text-[#7DFFBE]">
                        {m.is_continuous ? 'Uso Contínuo' : 'Período Determinado'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#B8BBC1]">
                      Horários: {m.schedule_times.join(', ')}
                    </p>
                    {!m.is_continuous &&
                      m.end_date &&
                      (new Date(m.end_date + 'T12:00:00').getTime() - Date.now()) / 86400000 <= 7 && (
                        <p className="mt-1 text-xs font-medium text-[#FFE066]">
                          Renovar / Repor em breve (término:{' '}
                          {new Date(m.end_date + 'T12:00:00').toLocaleDateString('pt-BR')})
                        </p>
                      )}
                    {m.tapering_notes && (
                      <p className="mt-1 text-xs text-[#858991]">{m.tapering_notes}</p>
                    )}
                    {m.file_url && (
                      <a
                        href={m.file_url}
                        target="_blank"
                        rel="noreferrer"
                        download={m.file_url.startsWith('data:') ? m.name : undefined}
                        className="mt-1.5 inline-block text-xs font-medium text-[#7DFFBE] hover:underline"
                      >
                        Abrir anexo / arquivo
                      </a>
                    )}
                    {doseLog[m.id] && (
                      <p className="mt-1 text-xs font-medium text-[#00FF88]">{doseLog[m.id]}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleMedication(m)}
                      title={m.active ? 'Marcar como concluído' : 'Reabrir medicação'}
                      aria-label={m.active ? 'Marcar como concluído' : 'Reabrir medicação'}
                      className={`flex h-7 w-7 items-center justify-center rounded-full border transition-all cursor-pointer ${
                        m.active
                          ? 'border-[#C0C0C0]/60 bg-[#0D0E11]/90 text-transparent hover:border-[#E8E8E8]'
                          : 'border-[#00FF88] bg-[#00FF88]/20 text-[#00FF88] shadow-[0_0_8px_rgba(0,255,136,0.45)]'
                      }`}
                    >
                      {!m.active && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                    </button>
                    <ShareWithFamilyButton
                      item={{
                        sourceModule: 'saude',
                        recordType: 'medication',
                        sourceRecordId: m.id,
                        title: m.name,
                        summary: [m.dosage, (m.schedule_times || []).join(', '), m.tapering_notes].filter(Boolean).join(' • ') || undefined,
                        eventDate: m.start_date,
                        recordPayload: {
                          name: m.name,
                          dosage: m.dosage,
                          schedule_times: m.schedule_times,
                          is_continuous: m.is_continuous,
                          start_date: m.start_date,
                          end_date: m.end_date,
                          tapering_notes: m.tapering_notes,
                        },
                      }}
                    />
                    {m.active && (
                    <>
                    <button
                      type="button"
                      onClick={() =>
                        setDoseLog((p) => ({
                          ...p,
                          [m.id]: `Tomado às ${new Date().toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`,
                        }))
                      }
                      className="chrome-pill-active h-8 rounded-xl px-3.5 text-xs font-bold text-[#08090B] cursor-pointer"
                    >
                      Tomei
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDoseLog((p) => ({
                          ...p,
                          [m.id]: 'Dose adiada',
                        }))
                      }
                      className="chrome-btn-secondary h-8 rounded-xl px-3 text-xs font-medium text-[#F4F4F4] cursor-pointer"
                    >
                      Adiar
                    </button>
                    </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Deseja excluir "${m.name}"?`)) {
                          handleDeleteMedication(m.id)
                        }
                      }}
                      title="Excluir medicação"
                      aria-label="Excluir medicação"
                      className="chrome-btn-secondary flex h-7 w-7 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      ) : activeTab === 'crohn' ? (
        <CrohnModule />
      ) : (
        <div className="space-y-3">
          <form onSubmit={handleQuickSymptomSubmit} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={quickSymptomNote}
              onChange={(e) => setQuickSymptomNote(e.target.value)}
              placeholder="Registrar observação rápida ou sintoma de hoje..."
              className="chrome-input flex-1 min-w-[220px] h-9 rounded-xl px-3 text-xs text-[#F4F4F4] placeholder:text-[#858991]"
            />
            <button
              type="submit"
              className="chrome-btn-secondary h-9 rounded-xl px-3.5 text-xs font-semibold text-[#F4F4F4] cursor-pointer"
            >
              Anotar
            </button>
          </form>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="search"
              value={recordSearch}
              onChange={(e) => setRecordSearch(e.target.value)}
              placeholder="Buscar em receitas, exames e histórico..."
              className="chrome-input w-full sm:w-80 h-9 rounded-xl px-3 text-xs text-[#F4F4F4] placeholder:text-[#858991]"
            />
            <button
              type="button"
              onClick={() => {
                setRecDate(getLocalDateString())
                setRecDoctorName('')
                setRecDoctorId('')
                setRecError('')
                setShowRecordModal(true)
              }}
              className="chrome-pill-active inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-[#08090B] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Novo Registro</span>
            </button>
          </div>
          {filteredRecords.length === 0 ? (
            <div className="chrome-card rounded-2xl p-8 text-center text-sm text-[#B8BBC1]">
              Nenhum registro no prontuário ainda.
            </div>
          ) : (
            filteredRecords.map((r) => {
              const member = members.find((mb) => mb.id === r.family_member_id)
              return (
                <div
                  key={r.id}
                  className="chrome-card rounded-2xl p-4 flex items-start justify-between gap-3"
                  style={{ borderLeft: '3px solid #00E5FF' }}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{r.title}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                        {r.record_type}
                      </span>
                      {member && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">
                          {member.name}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Data: {new Date(r.record_date + 'T12:00:00').toLocaleDateString('pt-BR')}
                    </p>
                    {r.description && <p className="mt-1 text-sm text-slate-700">{r.description}</p>}
                    {r.file_url && (
                      <a
                        href={r.file_url}
                        target="_blank"
                        rel="noreferrer"
                        download={r.file_url.startsWith('data:') ? r.title : undefined}
                        className="mt-1.5 inline-block text-xs font-medium text-[#1E3A2F] hover:underline"
                      >
                        Abrir anexo / arquivo
                      </a>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <ShareWithFamilyButton
                      item={{
                        sourceModule: 'saude',
                        recordType: 'record',
                        sourceRecordId: r.id,
                        title: r.title,
                        summary: r.description || undefined,
                        eventDate: r.record_date,
                        recordPayload: {
                          record_type: r.record_type,
                          title: r.title,
                          description: r.description,
                          file_url: r.file_url,
                          record_date: r.record_date,
                        },
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteRecord(r.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}

      {/* Modal Importar E-mail de Consulta */}
      {showEmailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 mb-2">Importar Consulta de E-mail</h3>
            <p className="text-xs text-slate-600 mb-3">
              Cole o texto do e-mail ou comprovante de agendamento para preencher automaticamente.
            </p>
            {extractError && (
              <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
                {extractError}
              </div>
            )}
            <form onSubmit={handleExtractAppointmentEmail} className="space-y-3">
              <textarea
                required
                rows={5}
                value={emailRaw}
                onChange={(e) => setEmailRaw(e.target.value)}
                placeholder="Cole aqui o texto do e-mail de confirmação da consulta..."
                className="w-full rounded-lg border border-slate-300 p-3 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEmailModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={extracting}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
                >
                  {extracting ? 'Extraindo...' : 'Extrair com IA'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Nova Consulta */}
      {showApptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 mb-4">Nova Consulta / Exame</h3>
            <form onSubmit={handleCreateAppointment} className="space-y-3">
              <select
                value={apptMemberId || defaultMemberId}
                onChange={(e) => setApptMemberId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              {doctors.length > 0 && (
                <select
                  value={apptDoctorId}
                  onChange={(e) => handleSelectApptDoctor(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Médico cadastrado (opcional)</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} {d.specialty ? `(${d.specialty})` : ''}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                required
                placeholder="Médico ou Clínica"
                value={doctorName}
                onChange={(e) => handleApptDoctorNameChange(e.target.value)}
                list="appt-doctors-list"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <datalist id="appt-doctors-list">
                {doctors.map((d) => (
                  <option key={d.id} value={d.name} label={d.specialty || undefined} />
                ))}
              </datalist>
              {apptLinkedDoctor && (
                <p className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                  Vinculado ao cadastro de <strong>{apptLinkedDoctor.name}</strong>
                  {doctorConditions(apptLinkedDoctor)
                    ? ` — Condições acompanhadas: ${doctorConditions(apptLinkedDoctor)}`
                    : ''}
                </p>
              )}
              {apptError && (
                <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {apptError}
                </p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Especialidade"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <DatePicker
                    required
                    value={appointmentAt.slice(0, 10)}
                    onChange={(val) => {
                      const t = appointmentAt.slice(11, 16) || '09:00'
                      setAppointmentAt(val ? `${val}T${t}` : '')
                    }}
                    ariaLabel="Data da consulta"
                  />
                  <TimePicker
                    required
                    value={appointmentAt.slice(11, 16) || '09:00'}
                    onChange={(val) => {
                      const d = appointmentAt.slice(0, 10) || new Date().toISOString().slice(0, 10)
                      setAppointmentAt(`${d}T${val || '09:00'}`)
                    }}
                    ariaLabel="Horário da consulta"
                  />
                </div>
              </div>
              <input
                type="text"
                placeholder="Local / Endereço"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <textarea
                rows={2}
                placeholder="O que levar / Preparo (ex: jejum 8h, levar exames anteriores)"
                value={prepNotes}
                onChange={(e) => setPrepNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="rounded-lg border border-zinc-200 p-3 space-y-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reimbEligible}
                    onChange={(e) => setReimbEligible(e.target.checked)}
                  />
                  <span>Passível de reembolso</span>
                </label>
                {reimbEligible && (
                  <div className="grid grid-cols-2 gap-2">
                    <MoneyInput
                      placeholder="Valor pago (R$) ex: 250,90"
                      ariaLabel="Valor pago em reais, com centavos"
                      value={reimbAmount}
                      onChange={setReimbAmount}
                      className="rounded border border-zinc-300 px-2.5 py-1.5 text-xs tabular-nums"
                    />
                    <select
                      value={reimbStatus}
                      onChange={(e) =>
                        setReimbStatus(e.target.value as 'pending' | 'requested' | 'reimbursed')
                      }
                      className="rounded border border-zinc-300 px-2.5 py-1.5 text-xs"
                    >
                      <option value="pending">Pendente</option>
                      <option value="requested">Solicitado</option>
                      <option value="reimbursed">Reembolsado</option>
                    </select>
                    <input
                      type="url"
                      placeholder="Link da nota/recibo (opcional)"
                      value={reimbReceiptUrl}
                      onChange={(e) => setReimbReceiptUrl(e.target.value)}
                      className="col-span-2 rounded border border-zinc-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowApptModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  Salvar Consulta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Nova Medicação */}
      {showMedModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 mb-4">Nova Medicação</h3>
            <form onSubmit={handleCreateMedication} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Medicamento"
                  value={medName}
                  onChange={(e) => setMedName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="Dosagem (ex: 500mg)"
                  value={dosage}
                  onChange={(e) => setDosage(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Horários / Frequência (pode escolher mais de um)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {['Manhã', 'Tarde', 'Noite', '8h/8h', '12h/12h'].map((opt) => {
                    const active = selectedMedPeriods.includes(opt)
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setSelectedMedPeriods((prev) =>
                            active ? prev.filter((p) => p !== opt) : [...prev, opt]
                          )
                        }
                        className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'border-[#1E3A2F] bg-[#1E3A2F] text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {opt}
                      </button>
                    )
                  })}
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={isContinuous}
                  onChange={(e) => setIsContinuous(e.target.checked)}
                />
                Uso contínuo
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Início (opcional)
                  </label>
                  <DatePicker
                    value={startDate}
                    onChange={setStartDate}
                    ariaLabel="Data de início"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Término (opcional)
                  </label>
                  <DatePicker
                    value={endDate}
                    onChange={setEndDate}
                    ariaLabel="Data de término"
                  />
                </div>
              </div>
              <textarea
                rows={2}
                placeholder="Observações / desmame (opcional)"
                value={taperingNotes}
                onChange={(e) => setTaperingNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMedModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  Salvar Medicação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Novo Registro */}
      {showRecordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 mb-4">Novo Registro no Prontuário</h3>
            <form onSubmit={handleCreateRecord} className="space-y-3">
              <select
                value={recordType}
                onChange={(e) => setRecordType(e.target.value as HealthRecordType)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="prescription">Receita Médica</option>
                <option value="exam_request">Pedido de Exame</option>
                <option value="exam_result">Resultado de Exame</option>
                <option value="clinical_note">Anotação Clínica</option>
              </select>
              <input
                type="text"
                required
                placeholder="Título"
                value={recTitle}
                onChange={(e) => setRecTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {doctors.length > 0 && (
                <select
                  value={recDoctorId}
                  onChange={(e) => handleSelectRecDoctor(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Médico cadastrado (opcional)</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} {d.specialty ? `(${d.specialty})` : ''}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                placeholder="Médico / profissional (opcional)"
                value={recDoctorName}
                onChange={(e) => handleRecDoctorNameChange(e.target.value)}
                list="record-doctors-list"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <datalist id="record-doctors-list">
                {doctors.map((d) => (
                  <option key={d.id} value={d.name} label={d.specialty || undefined} />
                ))}
              </datalist>
              {recLinkedDoctor && (
                <p className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                  Vinculado ao cadastro de <strong>{recLinkedDoctor.name}</strong>
                  {doctorConditions(recLinkedDoctor)
                    ? ` — Condições acompanhadas: ${doctorConditions(recLinkedDoctor)}`
                    : ''}
                </p>
              )}
              {recError && (
                <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {recError}
                </p>
              )}
              <DatePicker
                required
                value={recDate}
                onChange={setRecDate}
                ariaLabel="Data do registro"
              />
              <textarea
                rows={3}
                placeholder="Descrição / observações"
                value={recDesc}
                onChange={(e) => setRecDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="url"
                placeholder="Link do documento/anexo (opcional)"
                value={recFileUrl}
                onChange={(e) => setRecFileUrl(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <label className="flex items-center justify-between rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600 cursor-pointer hover:bg-slate-50">
                <span>
                  {recFileUrl.startsWith('data:')
                    ? 'Arquivo anexado com sucesso!'
                    : 'Ou anexar qualquer arquivo / foto do dispositivo'}
                </span>
                <input
                  type="file"
                  accept="*/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (!file) return
                    const reader = new FileReader()
                    reader.onload = () => {
                      if (typeof reader.result === 'string') setRecFileUrl(reader.result)
                    }
                    reader.readAsDataURL(file)
                  }}
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRecordModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  Salvar Registro
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Médico cadastrado (chrome) */}
      {showDoctorModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3"
          onClick={() => setShowDoctorModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="chrome-panel w-full max-w-[520px] rounded-2xl sm:rounded-3xl p-4 text-[#F4F4F4] max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <span className="chrome-pill-active flex h-8 w-8 items-center justify-center rounded-xl">
                  <Stethoscope className="h-4 w-4 text-[#08090B]" strokeWidth={2.2} />
                </span>
                <h3 className="text-sm sm:text-base font-extrabold tracking-tight text-[#F4F4F4]">
                  {editingDoctorId ? 'Editar médico' : 'Adicionar médico'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDoctorModal(false)}
                className="chrome-btn-secondary flex h-7 w-7 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
                aria-label="Fechar"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <form onSubmit={handleSaveDoctor} className="mt-3 space-y-2.5">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                  Nome do médico *
                </label>
                <input
                  type="text"
                  required
                  value={docFormName}
                  onChange={(e) => setDocFormName(e.target.value)}
                  placeholder="Ex: Dra. Ana Silva"
                  className="chrome-input w-full h-9 rounded-lg px-3 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                  Especialidade
                </label>
                <input
                  type="text"
                  value={docFormSpecialty}
                  onChange={(e) => setDocFormSpecialty(e.target.value)}
                  placeholder="Ex: Gastroenterologia"
                  className="chrome-input w-full h-9 rounded-lg px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                  Condições que acompanha
                </label>
                <textarea
                  rows={2}
                  value={docFormConditions}
                  onChange={(e) => setDocFormConditions(e.target.value)}
                  placeholder="Ex: Doença de Crohn, hipertensão"
                  className="chrome-input w-full rounded-lg px-3 py-2 text-xs resize-y"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                    Clínica / Hospital / Laboratório
                  </label>
                  <input
                    type="text"
                    value={docFormClinic}
                    onChange={(e) => setDocFormClinic(e.target.value)}
                    placeholder="Nome do local"
                    className="chrome-input w-full h-9 rounded-lg px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                    Telefone / WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={docFormPhone}
                    onChange={(e) => setDocFormPhone(e.target.value)}
                    placeholder="Ex: (11) 99999-9999"
                    className="chrome-input w-full h-9 rounded-lg px-3 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                  Endereço
                </label>
                <input
                  type="text"
                  value={docFormAddress}
                  onChange={(e) => setDocFormAddress(e.target.value)}
                  placeholder="Rua, número, bairro, cidade"
                  className="chrome-input w-full h-9 rounded-lg px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                  Convênio
                </label>
                <input
                  type="text"
                  value={docFormInsurance}
                  onChange={(e) => setDocFormInsurance(e.target.value)}
                  placeholder="Ex: Aceita meu plano / só particular"
                  className="chrome-input w-full h-9 rounded-lg px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                  Observações
                </label>
                <textarea
                  rows={2}
                  value={docFormNotes}
                  onChange={(e) => setDocFormNotes(e.target.value)}
                  placeholder="Informações adicionais..."
                  className="chrome-input w-full rounded-lg px-3 py-2 text-xs resize-y"
                />
              </div>

              {doctorFormError && (
                <p className="rounded-lg border border-[#FF334F]/50 bg-[#FF334F]/15 px-3 py-1.5 text-xs font-medium text-[#F4F4F4]">
                  {doctorFormError}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDoctorModal(false)}
                  className="chrome-btn-secondary h-9 rounded-full text-xs font-bold uppercase cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingDoctor}
                  className="chrome-pill-active h-9 rounded-full text-xs font-extrabold uppercase text-[#08090B] disabled:opacity-60 cursor-pointer"
                >
                  {savingDoctor ? 'Salvando...' : 'Salvar médico'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Consulta e Exame (Black Glass Chrome + Categoria Saúde automática) */}
      {showConsultModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3"
          onClick={() => setShowConsultModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="chrome-panel w-full max-w-[520px] rounded-2xl sm:rounded-3xl p-4 text-[#F4F4F4] max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <span className="chrome-pill-active flex h-8 w-8 items-center justify-center rounded-xl">
                  <Stethoscope className="h-4 w-4 text-[#08090B]" strokeWidth={2.2} />
                </span>
                <h3 className="text-sm sm:text-base font-extrabold tracking-tight text-[#F4F4F4]">
                  {editingConsultId ? 'Editar Consulta / Exame' : 'Nova Consulta / Exame'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowConsultModal(false)}
                className="chrome-btn-secondary flex h-7 w-7 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
                aria-label="Fechar"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <form onSubmit={handleSaveConsult} className="mt-3 space-y-2.5">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                  Título da consulta ou exame *
                </label>
                <input
                  type="text"
                  required
                  value={consultTitle}
                  onChange={(e) => setConsultTitle(e.target.value)}
                  placeholder="Ex: Consulta Gastroenterologista, Exame de Sangue..."
                  className="chrome-input w-full h-9 rounded-lg px-3 text-xs sm:text-sm"
                />
              </div>

              {doctors.length > 0 && (
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                    Médico cadastrado (opcional)
                  </label>
                  <select
                    value={consultDoctorId}
                    onChange={(e) => handleSelectConsultDoctor(e.target.value)}
                    className="chrome-input w-full h-9 rounded-lg px-3 text-xs bg-[#0D0E11]"
                  >
                    <option value="" className="bg-[#0D0E11] text-[#F4F4F4]">
                      Selecionar da lista de médicos
                    </option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id} className="bg-[#0D0E11] text-[#F4F4F4]">
                        {d.name}
                        {d.specialty ? ` (${d.specialty})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                    Médico / Profissional
                  </label>
                  <input
                    type="text"
                    value={consultDoctor}
                    onChange={(e) => handleConsultDoctorNameChange(e.target.value)}
                    placeholder="Nome do profissional"
                    list="consult-doctors-list"
                    className="chrome-input w-full h-9 rounded-lg px-3 text-xs"
                  />
                  <datalist id="consult-doctors-list">
                    {doctors.map((d) => (
                      <option key={d.id} value={d.name} label={d.specialty || undefined} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                    Especialidade
                  </label>
                  <input
                    type="text"
                    value={consultSpecialty}
                    onChange={(e) => setConsultSpecialty(e.target.value)}
                    placeholder="Ex: Gastroenterologia"
                    className="chrome-input w-full h-9 rounded-lg px-3 text-xs"
                  />
                </div>
              </div>

              {consultLinkedDoctor && (
                <p className="rounded-lg border border-[#00FF88]/40 bg-[#00FF88]/10 px-3 py-1.5 text-xs text-[#F4F4F4]">
                  Vinculado ao cadastro de <strong>{consultLinkedDoctor.name}</strong>
                  {doctorConditions(consultLinkedDoctor)
                    ? ` — Condições acompanhadas: ${doctorConditions(consultLinkedDoctor)}`
                    : ''}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                    Clínica / Hospital / Laboratório
                  </label>
                  <input
                    type="text"
                    value={consultClinic}
                    onChange={(e) => setConsultClinic(e.target.value)}
                    placeholder="Nome do local"
                    className="chrome-input w-full h-9 rounded-lg px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                    Endereço ou local
                  </label>
                  <input
                    type="text"
                    value={consultAddress}
                    onChange={(e) => setConsultAddress(e.target.value)}
                    placeholder="Rua, número ou link"
                    className="chrome-input w-full h-9 rounded-lg px-3 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-[1fr_0.9fr_auto] gap-2 items-end">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                    Data (opcional)
                  </label>
                  <DatePicker
                    value={consultDate}
                    onChange={(val) => {
                      setConsultDate(val)
                      setConsultError('')
                    }}
                    ariaLabel="Data da consulta ou exame"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                    Horário
                  </label>
                  <TimePicker
                    disabled={consultAllDay}
                    value={consultTime}
                    onChange={(val) => {
                      setConsultTime(val)
                      setConsultError('')
                    }}
                    ariaLabel="Horário da consulta ou exame"
                  />
                </div>
                <label className="chrome-btn-secondary inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold cursor-pointer select-none whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={consultAllDay}
                    onChange={(e) => setConsultAllDay(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#00FF88]"
                  />
                  <span>Dia inteiro</span>
                </label>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0D0E11] px-3 py-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1]">
                  Categoria automática
                </span>
                <span
                  className="inline-flex items-center rounded-full px-3 py-0.5 text-[11px] font-bold text-white"
                  style={{
                    border: `2px solid ${healthFolder?.color || '#00FF88'}`,
                    backgroundColor: `${healthFolder?.color || '#00FF88'}28`,
                    boxShadow: `0 0 12px ${healthFolder?.color || '#00FF88'}65`,
                  }}
                >
                  {healthFolder?.name || 'Saúde'}
                </span>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                  Preparo e instruções
                </label>
                <input
                  type="text"
                  value={consultPrep}
                  onChange={(e) => setConsultPrep(e.target.value)}
                  placeholder="Ex: Jejum de 8h, levar exames anteriores..."
                  className="chrome-input w-full h-9 rounded-lg px-3 text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                  Observações
                </label>
                <textarea
                  rows={3}
                  value={consultNotes}
                  onChange={(e) => setConsultNotes(e.target.value)}
                  placeholder="Informações adicionais..."
                  className="chrome-input w-full rounded-lg px-3 py-2 text-xs resize-y"
                />
              </div>

              {consultError && (
                <p className="rounded-lg border border-[#FF334F]/50 bg-[#FF334F]/15 px-3 py-1.5 text-xs font-medium text-[#F4F4F4]">
                  {consultError}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowConsultModal(false)}
                  className="chrome-btn-secondary h-9 rounded-full text-xs font-bold uppercase cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingConsult}
                  className="chrome-pill-active h-9 rounded-full text-xs font-extrabold uppercase text-[#08090B] disabled:opacity-60 cursor-pointer"
                >
                  {savingConsult ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
