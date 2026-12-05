// lib/form-constants.ts
// Shared by server routes AND client components. Keep identical with the website's lib/forms/fields.ts.
import type { BadgeTone } from '@/components/ui/Badge'
import type { SiteSettings } from '@/types/forms'

export const FIELD_TYPES = ['text', 'email', 'tel', 'url', 'number', 'textarea', 'select'] as const
export type FieldType = (typeof FIELD_TYPES)[number]

export const FIELD_MAPS_TO = ['name', 'email', 'phone', 'subject', 'category'] as const
export type FieldMapsTo = (typeof FIELD_MAPS_TO)[number]

export const FORM_KINDS = ['support', 'inquiry', 'careers'] as const
export type FormKind = (typeof FORM_KINDS)[number]

export const KIND_LABEL: Record<FormKind, string> = {
  support: 'Support',
  inquiry: 'Enquiry',
  careers: 'Careers',
}

export const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  text: 'Short text',
  email: 'Email',
  tel: 'Phone',
  url: 'Link (URL)',
  number: 'Number',
  textarea: 'Long text',
  select: 'Dropdown',
}

export const FIELD_NAME_RE = /^[a-z][a-z0-9_]{0,39}$/
export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export const MAX_FIELDS_PER_FORM = 30

// ---------- submissions ----------

export type SubmissionScope = 'support' | 'careers'

/** Support Inbox shows support forms AND enquiry forms (press, partnerships, professional onboarding). */
export const SCOPE_KINDS: Record<SubmissionScope, FormKind[]> = {
  support: ['support', 'inquiry'],
  careers: ['careers'],
}

export function kindScope(kind: string): SubmissionScope {
  return kind === 'careers' ? 'careers' : 'support'
}

export const SUPPORT_STATUSES = ['new', 'in_progress', 'resolved', 'closed'] as const
export const CAREERS_STATUSES = [
  'new', 'reviewing', 'shortlisted', 'interview', 'offer', 'hired', 'rejected',
] as const
export const ALL_STATUSES = [
  'new', 'in_progress', 'resolved', 'closed',
  'reviewing', 'shortlisted', 'interview', 'offer', 'hired', 'rejected',
] as const
export type SubmissionStatus = (typeof ALL_STATUSES)[number]

export function statusesForScope(scope: SubmissionScope): readonly SubmissionStatus[] {
  return scope === 'careers' ? CAREERS_STATUSES : SUPPORT_STATUSES
}
export function statusesForKind(kind: string): readonly SubmissionStatus[] {
  return statusesForScope(kindScope(kind))
}

/** "Unresolved" / "still needs attention" per scope. Used by the Open tab and the overdue count. */
export const OPEN_STATUSES: Record<SubmissionScope, readonly SubmissionStatus[]> = {
  support: ['new', 'in_progress'],
  careers: ['new', 'reviewing', 'shortlisted', 'interview', 'offer'],
}

export const STATUS_LABEL: Record<SubmissionStatus, string> = {
  new: 'New',
  in_progress: 'In progress',
  resolved: 'Resolved',
  closed: 'Closed',
  reviewing: 'Reviewing',
  shortlisted: 'Shortlisted',
  interview: 'Interview',
  offer: 'Offer',
  hired: 'Hired',
  rejected: 'Rejected',
}

export const STATUS_TONE: Record<SubmissionStatus, BadgeTone> = {
  new: 'info',
  in_progress: 'warning',
  resolved: 'success',
  closed: 'neutral',
  reviewing: 'warning',
  shortlisted: 'info',
  interview: 'info',
  offer: 'success',
  hired: 'success',
  rejected: 'danger',
}

export const NOTE_MAX = 2000
/** Unresolved submissions older than this are flagged. */
export const OVERDUE_HOURS = 48
export const EXPORT_MAX_ROWS = 10_000

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  appLinks: {
    customerApp: { enabled: false, android: '', ios: '' },
    workerApp: { enabled: false, android: '', ios: '' },
  },
  launchMessaging: {
    city: 'Faisalabad',
    headline: 'Now serving Faisalabad',
    subheadline: 'Download the TaskLync app to check available services in your area.',
    availabilityNote:
      'Service availability is currently expanding across Faisalabad. Some services may not be available in every location yet.',
    unavailableNote:
      'If no professionals are available for a service in your area yet, the app will tell you. Please check again later.',
  },
}