// app/api/admin/attention/route.ts
// Unread and pending counts for the signed-in admin, limited to what their role may see.
import { NextRequest, NextResponse } from 'next/server'
import { requirePermission } from '@/lib/rbac-guard'
import { attentionError, getSnapshot, getSummary } from '@/lib/attention-api'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  // Every role has dashboard:view; each source is filtered by its own permission.
  const guard = await requirePermission('dashboard:view')
  if (!guard.ok) return guard.response

  try {
    // ?fresh=1 skips the short cache (used right after the admin performed an action)
    const snapshot = await getSnapshot(req.nextUrl.searchParams.get('fresh') === '1')
    return NextResponse.json(await getSummary(guard.admin, snapshot))
  } catch (err) {
    const { error, status } = attentionError(err, '[GET /api/admin/attention]')
    return NextResponse.json({ error }, { status })
  }
}