// app/api/admin/bookings/[bookingId]/reassign-candidates/route.ts
//
// Workers this booking may be given to. booking-service applies EVERY eligibility rule (category, account
// status, verification, pause, service area, customer blocks, working hours, blocked dates, overlapping
// bookings, company capacity) from live database data. This route only adds RBAC and reshapes the JSON, so the
// list the admin sees can never disagree with what the reassign action accepts.
import { NextRequest, NextResponse } from 'next/server'
import { requirePermission } from '@/lib/rbac-guard'
import { isUuid } from '@/lib/workers-api'
import { bookingNotFound } from '@/lib/bookings-api'
import { bookingSvc } from '@/lib/services/booking'
import { serviceErrorResponse } from '@/lib/internal-client'
import type { ReassignCandidate } from '@/types/booking'

export const dynamic = 'force-dynamic'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> }
) {
  const guard = await requirePermission('bookings:reassign')
  if (!guard.ok) return guard.response

  const { bookingId } = await params
  if (!isUuid(bookingId)) return bookingNotFound()

  const search = (req.nextUrl.searchParams.get('search') || '').trim().slice(0, 60)

  try {
    const out = await bookingSvc.reassignCandidates(bookingId, { search: search || undefined, limit: 20 })
    const data: ReassignCandidate[] = out.candidates.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      city: c.city,
      avgRating: Number(c.avg_rating ?? 0),
      totalReviews: Number(c.total_reviews ?? 0),
      providerType: c.provider_type,
      isOnJob: Boolean(c.is_on_job),
      lastSeenAt: c.last_seen_at,
      distanceKm: Number(c.distance_km),
      previouslyAssigned: Boolean(c.previously_assigned),
      isCurrentWorker: Boolean(c.is_current_worker),
    }))
    return NextResponse.json({ data, bookingStatus: out.booking_status })
  } catch (err) {
    return serviceErrorResponse(err, '[GET reassign-candidates]')
  }
}
