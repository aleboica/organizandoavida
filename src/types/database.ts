export interface FamilyMember {
  id: string
  user_id: string
  name: string
  relationship: string | null
  birth_date: string | null
  avatar_color: string
  is_elderly: boolean
  created_at: string
}

export interface Folder {
  id: string
  user_id: string
  name: string
  color: string
  icon: string | null
  is_default: boolean
  created_at: string
}

export type AgendaSourceType = 'manual' | 'financial' | 'health_appointment' | 'health_medication' | 'list'

export interface AgendaItem {
  id: string
  user_id: string
  folder_id: string | null
  family_member_id: string | null
  title: string
  description: string | null
  location?: string | null
  start_at: string
  end_at: string | null
  all_day: boolean
  is_completed: boolean
  completed_at: string | null
  recurrence_rule: string | null
  recurrence_interval: number | null
  recurrence_days: string[] | null
  recurrence_end_type?: 'never' | 'date' | 'count' | null
  recurrence_end_date?: string | null
  recurrence_count?: number | null
  alarm_minutes_before: number | null
  google_event_id: string | null
  source_type: AgendaSourceType
  source_id: string | null
  shared_from_user_id?: string | null
  shared_from_label?: string | null
  origin_event_id?: string | null
  created_at: string
}

export interface FamilyConnection {
  id: string
  user_id: string
  connected_user_id: string | null
  connected_email: string
  nickname: string
  status: 'pending' | 'accepted'
  created_at: string
}

export interface EventShareRequest {
  id: string
  source_agenda_item_id: string
  sender_user_id: string
  sender_name: string
  recipient_user_id: string
  title: string
  description: string | null
  location?: string | null
  start_at: string
  end_at: string | null
  all_day: boolean
  status: 'pending' | 'accepted' | 'rejected'
  created_at: string
  responded_at: string | null
}

export type FinancialType = 'payable' | 'receivable'
export type FinancialStatus = 'pending' | 'paid' | 'received'

export interface FinancialEntry {
  id: string
  user_id: string
  family_member_id: string | null
  folder_id: string | null
  agenda_item_id: string | null
  type: FinancialType
  title: string
  beneficiary: string | null
  amount: number
  due_date: string
  status: FinancialStatus
  barcode: string | null
  recurrence_monthly: boolean
  payment_method?: string | null
  paid_at?: string | null
  receipt_url?: string | null
  portal_url?: string | null
  portal_login?: string | null
  portal_password?: string | null
  source_email_raw: string | null
  created_at: string
}

export type AppointmentStatus = 'scheduled' | 'completed' | 'cancelled'

export interface HealthAppointment {
  id: string
  user_id: string
  family_member_id: string
  folder_id: string | null
  agenda_item_id: string | null
  doctor_name: string
  specialty: string | null
  location: string | null
  appointment_at: string
  preparation_notes: string | null
  status: AppointmentStatus
  reimbursement_eligible?: boolean
  reimbursement_amount?: number | null
  reimbursement_status?: 'pending' | 'requested' | 'reimbursed' | null
  reimbursement_receipt_url?: string | null
  source_email_raw: string | null
  created_at: string
}

export interface HealthDoctor {
  id: string
  user_id: string
  name: string
  specialty: string | null
  phone_or_location: string | null
  insurance_info: string | null
  notes: string | null
  conditions?: string | null
  clinic?: string | null
  address?: string | null
  phone?: string | null
  created_at: string
}

export interface HealthMedication {
  id: string
  user_id: string
  family_member_id: string
  folder_id: string | null
  name: string
  dosage: string
  schedule_times: string[]
  is_continuous: boolean
  start_date: string
  end_date: string | null
  tapering_notes: string | null
  file_url?: string | null
  active: boolean
  created_at: string
}

export type HealthRecordType = 'prescription' | 'exam_request' | 'exam_result' | 'clinical_note'

export interface HealthRecord {
  id: string
  user_id: string
  family_member_id: string
  record_type: HealthRecordType
  title: string
  description: string | null
  file_url: string | null
  record_date: string
  created_at: string
}

export type WorkoutMetricSource =
  | 'manual'
  | 'samsung_health_auto'
  | 'samsung_health_print'
  | 'samsung_health_csv'

export interface WorkoutMetric {
  id: string
  owner_id: string
  event_id: string | null
  external_id: string | null
  date: string
  activity_name: string
  duration_minutes: number
  calories_kcal: number
  avg_heart_rate: number | null
  source: WorkoutMetricSource
  created_at: string
  updated_at: string
}

