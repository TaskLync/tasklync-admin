// components/bookings/BookingAssignmentHistory.tsx
// Every worker this booking was offered to: who assigned them (customer at booking time, or an admin), when,
// why, the response deadline and the worker's answer. Read from booking-service; nothing here is editable.
'use client'

import { Card } from '@/components/ui/Card'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { useBookingAssignments } from '@/hooks/useBookings'
import { formatDateTime } from './booking-ui'
import type { BookingAssignmentRow } from '@/types/booking'

const OUTCOME: Record<NonNullable<BookingAssignmentRow['outcome']>, { label: string; tone: BadgeTone }> = {
  ACCEPTED: { label: 'Accepted', tone: 'success' },
  REJECTED: { label: 'Declined', tone: 'danger' },
  EXPIRED: { label: 'No response', tone: 'danger' },
  WITHDRAWN: { label: 'Replaced by admin', tone: 'neutral' },
}

function assignedBy(r: BookingAssignmentRow): string {
  if (r.assignedByType === 'ADMIN') return r.assignedByLabel?.startsWith('admin:') ? `Admin · ${r.assignedByLabel.slice(6)}` : 'Admin'
  if (r.assignedByType === 'CUSTOMER') return 'Customer (original booking)'
  return 'Platform'
}

export default function BookingAssignmentHistory({ bookingId }: { bookingId: string }) {
  const { assignments, isLoading, error, mutate } = useBookingAssignments(bookingId)

  return (
    <Card className="p-4">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Assignment history</h2>

      {isLoading ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-12 animate-pulse rounded bg-gray-100" />
          ))}
        </div>
      ) : error ? (
        <p className="text-sm text-gray-500">
          Couldn&apos;t load the assignment history.{' '}
          <button onClick={() => mutate()} className="text-[#1F6F5F] hover:underline">
            Retry
          </button>
        </p>
      ) : assignments.length === 0 ? (
        <p className="text-sm text-gray-500">No assignment recorded.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {assignments.map((r, i) => {
            const current = r.unassignedAt === null
            const outcome = r.outcome ? OUTCOME[r.outcome] : null
            return (
              <li key={r.id} className="rounded-md border border-gray-200 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-gray-400">#{i + 1}</span>
                  <span className="font-medium text-gray-900">{r.workerName ?? r.workerId.slice(0, 8)}</span>
                  {current && <Badge tone="info">Current</Badge>}
                  {outcome ? (
                    <Badge tone={outcome.tone}>{outcome.label}</Badge>
                  ) : (
                    current && <Badge tone="warning">Waiting for answer</Badge>
                  )}
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  {assignedBy(r)} · {formatDateTime(r.assignedAt)}
                  {r.responseDeadline && ` · answer by ${formatDateTime(r.responseDeadline)}`}
                  {r.isBackfilled && ' · recorded before history tracking (approximate)'}
                </p>
                {r.reason && <p className="mt-1 text-xs text-gray-700">Reason: {r.reason}</p>}
              </li>
            )
          })}
        </ol>
      )}
    </Card>
  )
}
