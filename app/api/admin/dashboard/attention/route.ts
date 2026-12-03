import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requirePermission } from '@/lib/rbac-guard'

export const dynamic = 'force-dynamic'

export async function GET() {
  const guard = await requirePermission('dashboard:view')
  if (!guard.ok) return guard.response

  try {
    const [result, needs, stuckPending] = await Promise.all([
      db.query('SELECT get_needs_attention() AS data'),
      // Bookings the worker declined or never answered: they wait for a manual assignment by an admin.
      db.query(
        `SELECT count(*)::int AS total,
                COALESCE(EXTRACT(EPOCH FROM (now() - min(updated_at))) / 3600, 0)::float AS oldest_hours
           FROM bookings
          WHERE status::text IN ('EXPIRED', 'REJECTED')`
      ),
      // PENDING past the worker's own deadline (expires_at). The window length is a booking-service
      // setting, so this follows it instead of a fixed number of minutes. Normally the timeout job
      // flips these to EXPIRED within seconds; anything listed here means that job is behind.
      db.query(
        `SELECT b.id, w.city, b.category_id AS category,
                EXTRACT(EPOCH FROM (now() - b.created_at)) / 60 AS "ageMinutes"
           FROM bookings b
           LEFT JOIN workers w ON w.id = b.worker_id
          WHERE b.status = 'PENDING' AND b.expires_at < now()
          ORDER BY b.expires_at
          LIMIT 200`
      ),
    ])
    return NextResponse.json({
      ...result.rows[0].data,
      stuckPendingBookings: stuckPending.rows,
      needsAssignment: { total: needs.rows[0].total, oldestHours: needs.rows[0].oldest_hours },
    })
  } catch (err) {
    console.error('[dashboard/attention]', err)
    return NextResponse.json({ error: 'Failed to load attention items' }, { status: 500 })
  }
}