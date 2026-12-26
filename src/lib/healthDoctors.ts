import type { HealthDoctor } from '../types/database'

/**
 * Normaliza um nome de médico para comparação: sem acentos, sem caixa,
 * sem prefixo Dr./Dra./Doutor/Doutora e sem pontuação.
 * Ex.: "Dra. Ana Sílva" -> "ana silva".
 */
export function normalizeDoctorName(name: string | null | undefined): string {
  if (!name) return ''
  const withoutAccents = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.,;:'"()\-_/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return withoutAccents.replace(/^(dr|dra|doutor|doutora)\s+/, '').trim()
}

/**
 * Acha o médico cadastrado cujo nome bate exatamente (após normalizar)
 * com o nome informado. Nome parcial NÃO vincula: "Ana" não casa com
 * "Ana Silva" — parcial só entra pelo seletor/autocomplete.
 */
export function findDoctorByName(
  doctors: HealthDoctor[],
  name: string | null | undefined
): HealthDoctor | null {
  const target = normalizeDoctorName(name)
  if (!target) return null
  return doctors.find((d) => normalizeDoctorName(d.name) === target) || null
}

function looksLikePhone(value: string): boolean {
  const digits = value.replace(/\D/g, '')
  return digits.length >= 8 && /^[\d\s()+\-]+$/.test(value.trim())
}

/** Telefone/WhatsApp do cadastro (com fallback para o campo antigo). */
export function doctorPhone(doctor: HealthDoctor): string {
  if (doctor.phone?.trim()) return doctor.phone.trim()
  const legacy = doctor.phone_or_location?.trim() || ''
  return legacy && looksLikePhone(legacy) ? legacy : ''
}

/** Clínica/hospital/laboratório do cadastro. */
export function doctorClinic(doctor: HealthDoctor): string {
  return doctor.clinic?.trim() || ''
}

/** Endereço do cadastro (com fallback para o campo antigo, se não for telefone). */
export function doctorAddress(doctor: HealthDoctor): string {
  if (doctor.address?.trim()) return doctor.address.trim()
  if (!doctor.clinic?.trim()) {
    const legacy = doctor.phone_or_location?.trim() || ''
    if (legacy && !looksLikePhone(legacy)) return legacy
  }
  return ''
}

/** Local completo para preencher campos de local: "Clínica — Endereço". */
export function doctorLocationText(doctor: HealthDoctor): string {
  return [doctorClinic(doctor), doctorAddress(doctor)].filter(Boolean).join(' — ')
}

/** Condições que o médico acompanha, como texto único. */
export function doctorConditions(doctor: HealthDoctor): string {
  return doctor.conditions?.trim() || ''
}

export interface ParsedConsultDescription {
  doctor: string
  specialty: string
  clinic: string
  conditions: string
  phone: string
  prep: string
  notes: string
}

const CONSULT_LINE_PATTERNS: Array<[keyof Omit<ParsedConsultDescription, 'notes'>, RegExp]> = [
  ['doctor', /^Profissional:\s*(.+)$/i],
  ['specialty', /^Especialidade:\s*(.+)$/i],
  ['clinic', /^Cl[íi]nica\/Lab:\s*(.+)$/i],
  ['conditions', /^Condi[çc][õo]es acompanhadas:\s*(.+)$/i],
  ['phone', /^Telefone:\s*(.+)$/i],
  ['prep', /^Preparo:\s*(.+)$/i],
]

/**
 * Interpreta de volta as linhas estruturadas da descrição de uma
 * consulta/exame (Profissional, Especialidade, Clínica/Lab, Condições
 * acompanhadas, Telefone, Preparo), devolvendo o restante como
 * observações. Evita duplicar essas linhas ao editar e salvar de novo.
 */
export function parseConsultDescription(
  description: string | null | undefined
): ParsedConsultDescription {
  const parsed: ParsedConsultDescription = {
    doctor: '',
    specialty: '',
    clinic: '',
    conditions: '',
    phone: '',
    prep: '',
    notes: '',
  }
  if (!description) return parsed
  const rest: string[] = []
  for (const rawLine of description.split('\n')) {
    const line = rawLine.trim()
    if (!line) continue
    let matched = false
    for (const [field, pattern] of CONSULT_LINE_PATTERNS) {
      const match = line.match(pattern)
      if (match && !parsed[field]) {
        parsed[field] = match[1].trim()
        matched = true
        break
      }
    }
    if (!matched) rest.push(rawLine)
  }
  parsed.notes = rest.join('\n').trim()
  return parsed
}
