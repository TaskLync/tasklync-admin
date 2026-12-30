// app/api/admin/attention/read/route.ts
// Marks items as read for THIS admin only. It never resolves or changes the underlying record.
import { NextRequest, NextResponse } from 'next/server'
import { requirePermission } from '@/lib/rbac-guard'
import { parseReadRequest } from '@/lib/attention-constants'
import { attentionError, getSnapshot, getSummary, markRead } from '@/lib/attention-api'

export async function POST(req: NextRequest) {
  const guard = await requirePermission('dashboard:view')
  if (!guard.ok) return guard.response

  const request = parseReadRequest(await req.json().catch(() => null))
  if (!request) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })

  try {
    // Event times always come from the database, never from the browser.
    const snapshot = await getSnapshot(true)
    await markRead(guard.admin, request, snapshot)
    return NextResponse.json(await getSummary(guard.admin, snapshot))
  } catch (err) {
    const { error, status } = attentionError(err, '[POST /api/admin/attention/read]')
    return NextResponse.json({ error }, { status })
  }
}