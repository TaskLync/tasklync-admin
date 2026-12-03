// app/api/admin/bookings/[bookingId]/assignments/route.ts
// Assignment history: every worker this booking was offered to, who assigned them, when, why and the answer.
import { NextResponse } from 'next/server'
import { requirePermission } from '@/lib/rbac-guard'
import { isUuid } from '@/lib/workers-api'
import { bookingNotFound } from '@/lib/bookings-api'
import { bookingSvc } from '@/lib/services/booking'
import { serviceErrorResponse } from '@/lib/internal-client'
import type { BookingAssignmentRow } from '@/types/booking'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ bookingId: string }> }) {
  const guard = await requirePermission('bookings:view')
  if (!guard.ok) return guard.response

  const { bookingId } = await params
  if (!isUuid(bookingId)) return bookingNotFound()

  try {
    const rows = await bookingSvc.assignments(bookingId)
    const data: BookingAssignmentRow[] = rows.map((r) => ({
      id: r.id,
      workerId: r.worker_id,
      workerName: r.worker_name,
      assignedAt: r.assigned_at,
      assignedByType: r.assigned_by_type,
      assignedByLabel: r.assigned_by_label,
      reason: r.reason,
      responseDeadline: r.response_deadline,
      outcome: r.outcome,
      outcomeAt: r.outcome_at,
      unassignedAt: r.unassigned_at,
      unassignReason: r.unassign_reason,
      isBackfilled: r.is_backfilled,
    }))
    return NextResponse.json({ data })
  } catch (err) {
    return serviceErrorResponse(err, '[GET booking assignments]')
  }
}
