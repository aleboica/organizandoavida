/**
 * Utilitário central para obter data e horário locais vigentes (sem deslocamento UTC).
 * Sempre calcula no momento da chamada, evitando datas obsoletas ou viradas antecipadas em UTC.
 */
export function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getLocalDateTimeString(date: Date = new Date(), fixedTime?: string): string {
  const datePart = getLocalDateString(date)
  if (fixedTime) return `${datePart}T${fixedTime}`
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${datePart}T${hh}:${mm}`
}
