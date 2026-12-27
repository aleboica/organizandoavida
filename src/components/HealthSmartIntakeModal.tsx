import { useState, type FormEvent } from 'react'
import { DatePicker } from './ui/DatePicker'
import { TimePicker } from './ui/TimePicker'
import {
  AlertTriangle,
  Camera,
  Check,
  FileText,
  Image as ImageIcon,
  Mail,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'
import { getLocalDateString } from '../lib/localDate'
import type { HealthDoctor, HealthRecordType } from '../types/database'
import {
  doctorConditions,
  doctorLocationText,
  doctorPhone,
  findDoctorByName,
} from '../lib/healthDoctors'

export type HealthDocCategory =
  | 'CONSULTA'
  | 'EXAME'
  | 'MEDICAMENTO'
  | 'RECEITA_MEDICA'
  | 'PEDIDO_EXAME'
  | 'RESULTADO_EXAME'
  | 'PRONTUARIO'
  | 'ATESTADO'
  | 'PLANO_REEMBOLSO'
  | 'OUTROS'

const CATEGORY_LABELS: Record<HealthDocCategory, string> = {
  CONSULTA: 'Consulta',
  EXAME: 'Exame',
  MEDICAMENTO: 'Medicamento',
  RECEITA_MEDICA: 'Receita Médica',
  PEDIDO_EXAME: 'Pedido de Exame',
  RESULTADO_EXAME: 'Resultado de Exame',
  PRONTUARIO: 'Prontuário / Relatório Médico',
  ATESTADO: 'Atestado',
  PLANO_REEMBOLSO: 'Documento de Plano / Reembolso',
  OUTROS: 'Outros Documentos de Saúde',
}

interface HealthSmartIntakeModalProps {
  open: boolean
  onClose: () => void
  userId: string
  defaultMemberId: string
  healthFolderId: string | null
  existingTitles: string[]
  doctors?: HealthDoctor[]
  onSaved: () => Promise<void> | void
  onOpenManualAppointment: () => void
}

export function HealthSmartIntakeModal({
  open,
  onClose,
  userId,
  defaultMemberId,
  healthFolderId,
  existingTitles,
  doctors = [],
  onSaved,
  onOpenManualAppointment,
}: HealthSmartIntakeModalProps) {
  const [step, setStep] = useState<'input' | 'review'>('input')
  const [rawText, setRawText] = useState('')
  const [fileName, setFileName] = useState('')
  const [fileDataUrl, setFileDataUrl] = useState('')
  const [fileMime, setFileMime] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [duplicateWarning, setDuplicateWarning] = useState(false)

  // Review state
  const [classification, setClassification] = useState<HealthDocCategory>('CONSULTA')
  const [title, setTitle] = useState('')
  const [doctorName, setDoctorName] = useState('')
  const [selectedDoctorId, setSelectedDoctorId] = useState('')
  const [specialty, setSpecialty] = useState('')
  const [location, setLocation] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [medicationName, setMedicationName] = useState('')
  const [dosage, setDosage] = useState('')
  const [frequency, setFrequency] = useState('')
  const [continuousUse, setContinuousUse] = useState(true)
  const [prepNotes, setPrepNotes] = useState('')
  const [summary, setSummary] = useState('')
  const [uncertainFields, setUncertainFields] = useState<string[]>([])
  const [syncToAgenda, setSyncToAgenda] = useState(true)

  if (!open) return null

  function resetAll() {
    setStep('input')
    setRawText('')
    setFileName('')
    setFileDataUrl('')
    setFileMime('')
    setErrorMsg('')
    setDuplicateWarning(false)
    setUncertainFields([])
    setSelectedDoctorId('')
  }

  function handleClose() {
    resetAll()
    onClose()
  }

  // Médico cadastrado vinculado: pelo seletor ou pelo nome (extraído pela
  // IA ou digitado) que bate exatamente com um cadastro.
  const linkedDoctor =
    doctors.find((d) => d.id === selectedDoctorId) || findDoctorByName(doctors, doctorName)

  function handleDoctorNameChange(value: string) {
    setDoctorName(value)
    const match = findDoctorByName(doctors, value)
    setSelectedDoctorId(match?.id || '')
    if (match) {
      if (!specialty.trim() && match.specialty) setSpecialty(match.specialty)
      if (!location.trim() && doctorLocationText(match)) setLocation(doctorLocationText(match))
    }
  }

  function handleSelectDoctor(doctorId: string) {
    setSelectedDoctorId(doctorId)
    const doc = doctors.find((d) => d.id === doctorId)
    if (!doc) return
    setDoctorName(doc.name)
    if (doc.specialty) setSpecialty(doc.specialty)
    if (doctorLocationText(doc)) setLocation(doctorLocationText(doc))
  }

  async function processFile(file: File) {
    setErrorMsg('')
    const isDuplicate = existingTitles.some((t) =>
      t.toLowerCase().includes(file.name.replace(/\.[^.]+$/, '').toLowerCase())
    )
    setDuplicateWarning(isDuplicate)
    setFileName(file.name)
    setFileMime(file.type || 'application/octet-stream')

    const reader = new FileReader()
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : ''
      setFileDataUrl(dataUrl)
      const base64 = dataUrl.split(',')[1] || ''

      if (file.type === 'text/plain') {
        const txt = await file.text()
        setRawText(txt)
        await analyzeWithAI({ texto: txt })
      } else {
        await analyzeWithAI({
          imageBase64: base64,
          mimeType: file.type || 'image/jpeg',
          texto: rawText.trim() || undefined,
        })
      }
    }
    reader.readAsDataURL(file)
  }

  async function analyzeWithAI(payload: { texto?: string; imageBase64?: string; mimeType?: string }) {
    if (!payload.texto && !payload.imageBase64) {
      setErrorMsg('Envie um arquivo, foto/PDF ou cole o texto para análise.')
      return
    }
    setAnalyzing(true)
    setErrorMsg('')
    try {
      const res = await fetch('/api/extrair-documento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'saude_inteligente',
          ...payload,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setErrorMsg(data.error || 'Não foi possível ler o documento. Você pode preencher manualmente.')
        return
      }
      const cls = (data.classification || 'OUTROS').toUpperCase() as HealthDocCategory
      setClassification(CATEGORY_LABELS[cls] ? cls : 'OUTROS')
      setTitle(data.title || fileName.replace(/\.[^.]+$/, '') || '')
      const matchedDoctor = findDoctorByName(doctors, data.doctor_name || '')
      setDoctorName(data.doctor_name || '')
      setSelectedDoctorId(matchedDoctor?.id || '')
      setSpecialty(data.specialty || matchedDoctor?.specialty || '')
      setLocation(data.location || (matchedDoctor ? doctorLocationText(matchedDoctor) : ''))
      setDate(data.date || '')
      setTime(data.time || '')
      setMedicationName(data.medication_name || '')
      setDosage(data.dosage || '')
      setFrequency(data.frequency || '')
      setPrepNotes(data.prep_notes || '')
      setSummary(data.summary || '')
      setUncertainFields(Array.isArray(data.uncertain_fields) ? data.uncertain_fields : [])
      setSyncToAgenda(Boolean(data.date))
      setStep('review')
    } catch {
      setErrorMsg('Erro de conexão com a IA. Verifique sua internet e tente novamente.')
    } finally {
      setAnalyzing(false)
    }
  }

  // Cria o medicamento na lista de medicações (usado por MEDICAMENTO e RECEITA_MEDICA)
  async function saveMedication(notes: string | null) {
    const scheduleTimes = frequency
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const medRes = await fetch('/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_medication',
        userId,
        payload: {
          family_member_id: defaultMemberId || null,
          folder_id: healthFolderId,
          name: medicationName.trim() || title.trim() || 'Medicamento',
          dosage: dosage.trim() || '-',
          schedule_times: scheduleTimes.length > 0 ? scheduleTimes : ['Manhã'],
          is_continuous: continuousUse,
          start_date: date || getLocalDateString(),
          end_date: null,
          tapering_notes: notes,
        },
      }),
    })
    const medData = await medRes.json()
    if (!medRes.ok || !medData.row) {
      throw new Error(medData.error || 'Erro ao salvar medicamento.')
    }
  }

  async function handleConfirmAndSave(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setErrorMsg('')

    try {
      const isApptOrExam = classification === 'CONSULTA' || classification === 'EXAME'
      const isMed = classification === 'MEDICAMENTO'
      const linked = linkedDoctor
      const effectiveDoctorName = doctorName.trim() || linked?.name || ''
      const effectiveSpecialty = specialty.trim() || linked?.specialty?.trim() || ''
      const effectiveLocation =
        location.trim() || (linked ? doctorLocationText(linked) : '')
      const doctorDescLines = [
        effectiveDoctorName
          ? effectiveSpecialty
            ? `Médico: ${effectiveDoctorName} (${effectiveSpecialty})`
            : `Médico: ${effectiveDoctorName}`
          : '',
        linked && doctorConditions(linked)
          ? `Condições acompanhadas: ${doctorConditions(linked)}`
          : '',
        linked && doctorPhone(linked) ? `Telefone: ${doctorPhone(linked)}` : '',
      ].filter(Boolean)

      if (isApptOrExam) {
        const apptIso = date
          ? new Date(`${date}T${time || '09:00'}:00`).toISOString()
          : new Date().toISOString()

        const apptRes = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create_appointment',
            userId,
            payload: {
              family_member_id: defaultMemberId || null,
              folder_id: healthFolderId,
              doctor_name: effectiveDoctorName || title.trim() || 'Consulta',
              specialty: effectiveSpecialty || null,
              location: effectiveLocation || null,
              appointment_at: apptIso,
              preparation_notes:
                [...doctorDescLines.slice(1), prepNotes.trim(), summary.trim()]
                  .filter(Boolean)
                  .join('\n') || null,
            },
          }),
        })
        const apptData = await apptRes.json()
        if (!apptRes.ok || !apptData.row) {
          throw new Error(apptData.error || 'Erro ao salvar consulta/exame.')
        }

        if (syncToAgenda && date) {
          const startD = new Date(`${date}T${time || '09:00'}:00`)
          const endD = new Date(startD.getTime() + 3600000)
          await fetch('/api/db', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'create_agenda',
              userId,
              payload: {
                title: `${classification === 'EXAME' ? 'Exame' : 'Consulta'}: ${
                  effectiveDoctorName || title.trim()
                }`,
                description:
                  [...doctorDescLines, prepNotes.trim(), summary.trim()]
                    .filter(Boolean)
                    .join('\n') || null,
                location: effectiveLocation || null,
                folder_id: healthFolderId,
                start_at: startD.toISOString(),
                end_at: endD.toISOString(),
                all_day: !time,
                recurrence_rule: 'none',
                source_type: 'health_appointment',
              },
            }),
          })
        }

        // Se havia arquivo original, preserva também no histórico de documentos
        if (fileDataUrl) {
          await fetch('/api/db', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'create_record',
              userId,
              payload: {
                family_member_id: defaultMemberId || null,
                record_type: 'exam_result' as HealthRecordType,
                title: title.trim() || fileName || 'Documento de Consulta/Exame',
                description:
                  [...doctorDescLines, summary.trim(), prepNotes.trim()]
                    .filter(Boolean)
                    .join('\n') || null,
                record_date: date || getLocalDateString(),
                file_url: fileDataUrl,
              },
            }),
          })
        }
      } else if (isMed) {
        await saveMedication(
          [...doctorDescLines, summary.trim(), prepNotes.trim()].filter(Boolean).join('\n') || null
        )
      } else {
        const recordTypeMap: Record<HealthDocCategory, HealthRecordType> = {
          RECEITA_MEDICA: 'prescription',
          PEDIDO_EXAME: 'exam_request',
          RESULTADO_EXAME: 'exam_result',
          PRONTUARIO: 'clinical_note',
          ATESTADO: 'clinical_note',
          PLANO_REEMBOLSO: 'clinical_note',
          OUTROS: 'clinical_note',
          CONSULTA: 'clinical_note',
          EXAME: 'exam_result',
          MEDICAMENTO: 'prescription',
        }
        const recRes = await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create_record',
            userId,
            payload: {
              family_member_id: defaultMemberId || null,
              record_type: recordTypeMap[classification] || 'clinical_note',
              title: title.trim() || CATEGORY_LABELS[classification],
              description:
                [
                  ...doctorDescLines,
                  effectiveLocation ? `Local: ${effectiveLocation}` : '',
                  summary,
                  prepNotes,
                ]
                  .filter(Boolean)
                  .join('\n') || null,
              record_date: date || getLocalDateString(),
              file_url: fileDataUrl || null,
            },
          }),
        })
        const recData = await recRes.json()
        if (!recRes.ok || !recData.row) {
          throw new Error(recData.error || 'Erro ao salvar documento no prontuário.')
        }

        // Receita com medicamento também entra na lista de medicações
        if (classification === 'RECEITA_MEDICA' && medicationName.trim()) {
          await saveMedication(
            [...doctorDescLines, summary.trim(), prepNotes.trim()].filter(Boolean).join('\n') || null
          )
        }
      }

      await onSaved()
      handleClose()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar registro de saúde.')
    } finally {
      setSaving(false)
    }
  }

  const medFieldsGrid = (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      <div>
        <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
          Medicamento
        </label>
        <input
          type="text"
          value={medicationName}
          onChange={(e) => setMedicationName(e.target.value)}
          className="chrome-input w-full h-9 rounded-xl px-3 text-xs"
        />
      </div>
      <div>
        <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
          Dosagem
        </label>
        <input
          type="text"
          value={dosage}
          onChange={(e) => setDosage(e.target.value)}
          className="chrome-input w-full h-9 rounded-xl px-3 text-xs"
        />
      </div>
      <div>
        <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
          Frequência / Horários
        </label>
        <input
          type="text"
          value={frequency}
          onChange={(e) => setFrequency(e.target.value)}
          placeholder="Ex: Manhã, Noite ou 08:00, 20:00"
          className="chrome-input w-full h-9 rounded-xl px-3 text-xs"
        />
      </div>
      <label className="chrome-btn-secondary inline-flex h-9 items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold self-end cursor-pointer">
        <input
          type="checkbox"
          checked={continuousUse}
          onChange={(e) => setContinuousUse(e.target.checked)}
          className="accent-[#E8E8E8]"
        />
        <span>Uso contínuo</span>
      </label>
    </div>
  )

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4"
      onClick={handleClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="chrome-panel w-full max-w-xl rounded-3xl p-4 sm:p-6 text-[#F4F4F4] max-h-[92vh] overflow-y-auto"
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E8E8E8]/60 bg-gradient-to-b from-[#24262B] to-[#0D0E11]">
              <Sparkles className="h-4 w-4 text-[#F5F6F7]" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-extrabold tracking-tight bg-gradient-to-b from-[#FFFFFF] via-[#E8E8E8] to-[#9EA3AC] bg-clip-text text-transparent">
                IA Inteligente — Saúde
              </h3>
              <p className="text-[11px] text-[#B8BBC1] truncate">
                {step === 'input'
                  ? 'Envie documentos, fotos, PDFs ou e-mails para organizar sua saúde.'
                  : 'Revise e confirme os dados extraídos antes de salvar.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="chrome-btn-secondary flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#E8E8E8] cursor-pointer"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3 rounded-xl border border-[#FF334F]/55 bg-[#FF334F]/15 px-3 py-2 text-xs text-[#F4F4F4]">
            {errorMsg}
          </div>
        )}

        {step === 'input' ? (
          <div className="mt-4 space-y-4">
            {/* Opções de entrada de arquivo */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="chrome-card flex flex-col items-center justify-center gap-2 rounded-2xl p-4 text-center cursor-pointer">
                <Camera className="h-5 w-5 text-[#F5F6F7]" strokeWidth={1.85} />
                <span className="text-xs font-bold text-[#F4F4F4]">Fotografar</span>
                <span className="text-[10px] text-[#858991]">Câmera do celular</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) processFile(f)
                    e.target.value = ''
                  }}
                />
              </label>

              <label className="chrome-card flex flex-col items-center justify-center gap-2 rounded-2xl p-4 text-center cursor-pointer">
                <ImageIcon className="h-5 w-5 text-[#F5F6F7]" strokeWidth={1.85} />
                <span className="text-xs font-bold text-[#F4F4F4]">Galeria / Print</span>
                <span className="text-[10px] text-[#858991]">JPG, PNG, WEBP</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) processFile(f)
                    e.target.value = ''
                  }}
                />
              </label>

              <label className="chrome-card flex flex-col items-center justify-center gap-2 rounded-2xl p-4 text-center cursor-pointer">
                <Upload className="h-5 w-5 text-[#F5F6F7]" strokeWidth={1.85} />
                <span className="text-xs font-bold text-[#F4F4F4]">PDF / Documento</span>
                <span className="text-[10px] text-[#858991]">Receita, exame, laudo</span>
                <input
                  type="file"
                  accept=".pdf,.txt,image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) processFile(f)
                    e.target.value = ''
                  }}
                />
              </label>
            </div>

            {/* Colar texto ou e-mail */}
            <div className="chrome-card rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#E8E8E8]" />
                <label className="text-[11px] font-bold uppercase tracking-wider text-[#E8E8E8]">
                  Colar E-mail ou Texto de Saúde
                </label>
              </div>
              <textarea
                rows={4}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Cole aqui a confirmação de consulta, resultado de exame, receita ou texto do e-mail..."
                className="chrome-input w-full rounded-xl px-3 py-2 text-xs sm:text-sm placeholder:text-[#858991]"
              />
              <button
                type="button"
                disabled={analyzing || !rawText.trim()}
                onClick={() => analyzeWithAI({ texto: rawText.trim() })}
                className="chrome-pill-active w-full h-10 rounded-full text-xs font-extrabold uppercase tracking-wide disabled:opacity-50 cursor-pointer"
              >
                {analyzing ? 'Analisando com IA...' : 'Analisar com IA Inteligente'}
              </button>
            </div>

            {analyzing && (
              <div className="chrome-card rounded-xl px-4 py-3 text-center text-xs font-semibold text-[#E8E8E8] animate-pulse">
                Lendo documento, aplicando OCR e classificando informações...
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  handleClose()
                  onOpenManualAppointment()
                }}
                className="text-xs font-semibold text-[#B8BBC1] hover:text-white underline cursor-pointer"
              >
                Preencher consulta manualmente
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="chrome-btn-secondary h-9 rounded-full px-4 text-xs font-semibold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirmAndSave} className="mt-4 space-y-3.5">
            {duplicateWarning && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Possível documento duplicado detectado ({fileName}). Verifique antes de salvar.</span>
              </div>
            )}

            {uncertainFields.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Campos incertos ou ausentes no documento: <strong>{uncertainFields.join(', ')}</strong>. Revise antes de confirmar.
                </span>
              </div>
            )}

            {/* Preview do arquivo original */}
            {fileDataUrl && (
              <div className="chrome-card flex items-center justify-between gap-3 rounded-xl p-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {fileMime.startsWith('image/') ? (
                    <img
                      src={fileDataUrl}
                      alt={fileName}
                      className="h-10 w-10 rounded-lg object-cover border border-white/15 shrink-0"
                    />
                  ) : (
                    <FileText className="h-8 w-8 text-[#E8E8E8] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#F4F4F4] truncate">{fileName}</p>
                    <p className="text-[10px] text-[#858991]">Arquivo original preservado</p>
                  </div>
                </div>
                <a
                  href={fileDataUrl}
                  download={fileName || 'documento-saude'}
                  className="chrome-btn-secondary shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold"
                >
                  Baixar
                </a>
              </div>
            )}

            {/* Classificação automática editável */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                Classificação Identificada (editável)
              </label>
              <select
                value={classification}
                onChange={(e) => setClassification(e.target.value as HealthDocCategory)}
                className="chrome-input w-full h-10 rounded-xl px-3 text-xs sm:text-sm bg-[#0D0E11]"
              >
                {(Object.keys(CATEGORY_LABELS) as HealthDocCategory[]).map((k) => (
                  <option key={k} value={k} className="bg-[#0D0E11] text-[#F4F4F4]">
                    {CATEGORY_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                Título
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="chrome-input w-full h-9 rounded-xl px-3 text-sm"
              />
            </div>

            {classification === 'MEDICAMENTO' ? (
              medFieldsGrid
            ) : (
              <>
                {doctors.length > 0 && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                      Médico cadastrado (opcional)
                    </label>
                    <select
                      value={selectedDoctorId}
                      onChange={(e) => handleSelectDoctor(e.target.value)}
                      className="chrome-input w-full h-9 rounded-xl px-3 text-xs bg-[#0D0E11]"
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
                {linkedDoctor && (
                  <p className="rounded-xl border border-[#00FF88]/40 bg-[#00FF88]/10 px-3 py-2 text-xs text-[#F4F4F4]">
                    Vinculado ao cadastro de <strong>{linkedDoctor.name}</strong>
                    {doctorConditions(linkedDoctor)
                      ? ` — Condições acompanhadas: ${doctorConditions(linkedDoctor)}`
                      : ''}
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                      Médico / Profissional
                    </label>
                    <input
                      type="text"
                      value={doctorName}
                      onChange={(e) => handleDoctorNameChange(e.target.value)}
                      list="smart-doctors-list"
                      className="chrome-input w-full h-9 rounded-xl px-3 text-xs"
                    />
                    <datalist id="smart-doctors-list">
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
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      className="chrome-input w-full h-9 rounded-xl px-3 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                      Data
                    </label>
                    <DatePicker
                      value={date}
                      onChange={setDate}
                      ariaLabel="Data do documento"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                      Horário
                    </label>
                    <TimePicker
                      value={time}
                      onChange={setTime}
                      ariaLabel="Horário do documento"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                    Clínica / Laboratório / Local
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="chrome-input w-full h-9 rounded-xl px-3 text-xs"
                  />
                </div>

                {classification === 'RECEITA_MEDICA' && medFieldsGrid}

                {(classification === 'CONSULTA' || classification === 'EXAME') && (
                  <label className="chrome-card flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncToAgenda}
                      onChange={(e) => setSyncToAgenda(e.target.checked)}
                      className="h-4 w-4 accent-[#E8E8E8]"
                    />
                    <span>Enviar também para a Agenda nesta data</span>
                  </label>
                )}
              </>
            )}

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#B8BBC1] mb-1">
                Preparo / Observações / Resumo
              </label>
              <textarea
                rows={2}
                value={summary || prepNotes}
                onChange={(e) => setSummary(e.target.value)}
                className="chrome-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setStep('input')}
                className="chrome-btn-secondary h-10 rounded-full text-xs font-bold uppercase cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="chrome-pill-active inline-flex h-10 items-center justify-center gap-1.5 rounded-full text-xs font-extrabold uppercase disabled:opacity-60 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                <span>{saving ? 'Salvando...' : 'Confirmar e Salvar'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
