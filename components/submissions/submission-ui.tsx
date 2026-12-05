// components/submissions/submission-ui.tsx
import { OVERDUE_HOURS, type SubmissionStatus } from '@/lib/form-constants'
import type { BadgeTone } from '@/components/ui/Badge'

export { formatDateTime, timeAgo } from '@/components/bookings/booking-ui'
export { Field, Pager, SELECT_CLASS } from '@/components/payments/payment-ui'

export function ageHours(iso: string, now: number = Date.now()): number {
  return Math.max(0, (now - new Date(iso).getTime()) / 3_600_000)
}

export function formatAge(iso: string, now: number = Date.now()): string {
  const h = ageHours(iso, now)
  if (h < 1) return '<1h'
  if (h < 24) return `${Math.floor(h)}h`
  const d = Math.floor(h / 24)
  const rem = Math.floor(h % 24)
  return rem ? `${d}d ${rem}h` : `${d}d`
}

/** Warning after 48h, danger after 72h. Only meaningful for submissions that are still open. */
export function ageTone(iso: string): BadgeTone {
  const h = ageHours(iso)
  if (h >= OVERDUE_HOURS * 1.5) return 'danger'
  if (h >= OVERDUE_HOURS) return 'warning'
  return 'neutral'
}

export const ACTIVITY_LABEL: Record<string, string> = {
  'submission.status_changed': 'changed the status',
  'submission.archived': 'archived this',
  'submission.unarchived': 'restored this from the archive',
  'submission.note_added': 'added an internal note',
}

export function isOpenStatus(status: SubmissionStatus, open: readonly SubmissionStatus[]) {
  return open.includes(status)
}