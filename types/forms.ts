// types/forms.ts
import type {
  FieldMapsTo, FieldType, FormKind, SubmissionStatus,
} from '@/lib/form-constants'

export interface FieldValidation {
  minLength?: number
  maxLength?: number
  min?: number
  max?: number
  pattern?: string
  patternMessage?: string
}

// ---------- site settings ----------

export interface AppLinkSetting {
  enabled: boolean
  android: string
  ios: string
}

export interface LaunchMessaging {
  city: string
  headline: string
  subheadline: string
  availabilityNote: string
  unavailableNote: string
}

export interface SiteSettings {
  appLinks: { customerApp: AppLinkSetting; workerApp: AppLinkSetting }
  launchMessaging: LaunchMessaging
}

export interface SiteSettingsResponse extends SiteSettings {
  updatedAt: string | null
}

// ---------- forms ----------

export interface AdminFormField {
  id: string
  name: string
  label: string
  type: FieldType
  required: boolean
  placeholder: string | null
  helpText: string | null
  options: string[]
  validation: FieldValidation
  mapsTo: FieldMapsTo | null
  sortOrder: number
}

export interface AdminFormSummary {
  id: string
  slug: string
  kind: FormKind
  title: string
  description: string | null
  isActive: boolean
  sortOrder: number
  notifyEmail: string | null
  meta: Record<string, string>
  fieldCount: number
  submissionCount: number
  newCount: number
  updatedAt: string
}

export interface AdminFormDetail extends AdminFormSummary {
  successMessage: string
  fields: AdminFormField[]
}

// ---------- submissions ----------

export interface SubmissionListItem {
  id: string
  status: SubmissionStatus
  isArchived: boolean
  submitterName: string | null
  submitterEmail: string | null
  submitterPhone: string | null
  subject: string | null
  category: string | null
  preview: string | null
  formId: string
  formSlug: string
  formTitle: string
  formKind: FormKind
  createdAt: string
  updatedAt: string
}

export interface SubmissionListResponse {
  data: SubmissionListItem[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface SubmissionAnswer {
  name: string
  label: string
  value: string
  type: FieldType | null
}

export interface SubmissionNote {
  id: string
  adminEmail: string
  note: string
  createdAt: string
}

export interface SubmissionActivity {
  id: string
  adminEmail: string | null
  action: string
  notes: string | null
  createdAt: string
}

export interface SubmissionDetail extends SubmissionListItem {
  answers: SubmissionAnswer[]
  ipAddress: string | null
  userAgent: string | null
  statusChangedAt: string | null
  archivedAt: string | null
  notes: SubmissionNote[]
  activity: SubmissionActivity[]
}

export interface SubmissionCounts {
  total: number
  open: number
  overdue: number
  archived: number
  byStatus: Record<string, number>
  forms: { id: string; slug: string; title: string; count: number }[]
  categories: string[]
}

export interface SubmissionFilters {
  status: string
  archived: 'exclude' | 'only'
  search: string
  formId: string
  category: string
  dateFrom: string | null
  dateTo: string | null
  page: number
  pageSize: number
}