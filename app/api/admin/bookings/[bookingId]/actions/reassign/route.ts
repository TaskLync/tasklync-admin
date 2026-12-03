// app/api/admin/bookings/[bookingId]/actions/reassign/route.ts
//
// Manual reassignment: the admin explicitly picked the worker and confirmed. booking-service is authoritative
// for every rule (state, eligibility, concurrency, idempotency); this route adds RBAC, input checks and the
// admin audit log. Nothing in the platform reassigns a booking without this call.
import { NextRequest, NextResponse } from 'next/server'
import { requirePermission } from '@/lib/rbac-guard'
import { logAdminAction, getClientIp } from '@/lib/audit'
import { isUuid } from '@/lib/workers-api'
import { bookingNotFound } from '@/lib/bookings-api'
import { bookingSvc } from '@/lib/services/booking'
import { serviceErrorResponse } from '@/lib/internal-client'

const REQUEST_KEY_RE = /^[A-Za-z0-9_-]{8,100}$/

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> }
) {
  const guard = await requirePermission('bookings:reassign')
  if (!guard.ok) return guard.response

  const { bookingId } = await params
  if (!isUuid(bookingId)) return bookingNotFound()

  const body = await req.json().catch(() => ({}))
  const reason = String(body.reason ?? '').trim()
  const newWorkerId = String(body.newWorkerId ?? '')
  const expectedWorkerId = String(body.expectedWorkerId ?? '')
  const requestKey = typeof body.requestKey === 'string' && REQUEST_KEY_RE.test(body.requestKey) ? body.requestKey : undefined

  if (reason.length < 3) return NextResponse.json({ error: 'A reason is required' }, { status: 400 })
  if (reason.length > 500) return NextResponse.json({ error: 'Keep the reason under 500 characters' }, { status: 400 })
  if (!isUuid(newWorkerId)) return NextResponse.json({ error: 'Pick a worker to reassign to' }, { status: 400 })
  if (!isUuid(expectedWorkerId)) {
    return NextResponse.json({ error: 'Reload the booking and try again' }, { status: 400 })
  }

  const admin = { id: guard.admin.adminId, email: guard.admin.adminEmail }

  try {
    const out = await bookingSvc.reassign(bookingId, admin, { newWorkerId, reason, expectedWorkerId, requestKey })

    await logAdminAction({
      adminId: admin.id,
      adminEmail: admin.email,
      action: 'booking.reassigned',
      resourceType: 'booking',
      resourceId: bookingId,
      oldValue: { workerId: expectedWorkerId },
      newValue: { workerId: newWorkerId, status: out?.status ?? 'PENDING', expiresAt: out?.expires_at ?? null },
      notes: reason,
      ip: getClientIp(req),
      userAgent: req.headers.get('user-agent') ?? undefined,
    })

    return NextResponse.json({ ok: true, bookingId, status: out?.status, workerId: out?.worker_id })
  } catch (err) {
    return serviceErrorResponse(err, '[POST booking reassign]')
  }
}
