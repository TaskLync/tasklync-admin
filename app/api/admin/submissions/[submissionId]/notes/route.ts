// app/api/admin/submissions/[submissionId]/notes/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { logAdminAction, getClientIp } from '@/lib/audit'
import { NOTE_MAX } from '@/lib/form-constants'
import { authorizeSubmission, submissionsErrorResponse } from '@/lib/submissions-api'

type Ctx = { params: Promise<{ submissionId: string }> }

export async function POST(req: NextRequest, { params }: Ctx) {
  const { submissionId } = await params
  const auth = await authorizeSubmission(submissionId, 'manage')
  if (!auth.ok) return auth.response

  const body = await req.json().catch(() => ({}))
  const note = String(body.note ?? '').trim()
  if (!note) return NextResponse.json({ error: 'A note is required' }, { status: 400 })
  if (note.length > NOTE_MAX) {
    return NextResponse.json({ error: `Notes are limited to ${NOTE_MAX} characters` }, { status: 400 })
  }

  try {
    const { rows } = await db.query(
      `INSERT INTO form_submission_notes (submission_id, admin_id, admin_email, note)
       VALUES ($1, $2, $3, $4) RETURNING id, admin_email, note, created_at`,
      [submissionId, auth.admin.adminId, auth.admin.adminEmail, note]
    )
    await db.query(`UPDATE form_submissions SET updated_at = now() WHERE id = $1`, [submissionId])

    await logAdminAction({
      adminId: auth.admin.adminId,
      adminEmail: auth.admin.adminEmail,
      action: 'submission.note_added',
      resourceType: 'submission',
      resourceId: submissionId,
      notes: note.slice(0, 1000),
      ip: getClientIp(req),
      userAgent: req.headers.get('user-agent') ?? undefined,
    })
    const r = rows[0]
    return NextResponse.json({ id: r.id, adminEmail: r.admin_email, note: r.note, createdAt: r.created_at }, { status: 201 })
  } catch (err) {
    return submissionsErrorResponse(err, '[POST submission note]')
  }
}