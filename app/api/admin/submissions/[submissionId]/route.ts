// app/api/admin/submissions/[submissionId]/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { logAdminAction, getClientIp } from '@/lib/audit'
import { ALL_STATUSES, statusesForKind } from '@/lib/form-constants'
import { zodResponse } from '@/lib/forms-api'
import {
  SUBMISSION_COLUMNS_SQL, SUBMISSION_FROM_SQL, authorizeSubmission, mapSubmissionRow, submissionsErrorResponse,
} from '@/lib/submissions-api'
import type { SubmissionAnswer, SubmissionDetail } from '@/types/forms'

export const dynamic = 'force-dynamic'
type Ctx = { params: Promise<{ submissionId: string }> }

const patchSchema = z
  .object({
    status: z.enum(ALL_STATUSES).optional(),
    isArchived: z.boolean().optional(),
  })
  .refine((v) => v.status !== undefined || v.isArchived !== undefined, 'Nothing to update')

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { submissionId } = await params
  const auth = await authorizeSubmission(submissionId, 'view')
  if (!auth.ok) return auth.response

  try {
    const { rows } = await db.query(
      `SELECT ${SUBMISSION_COLUMNS_SQL}, s.data, s.field_labels, s.ip_address, s.user_agent,
              s.status_changed_at, s.archived_at
       ${SUBMISSION_FROM_SQL} WHERE s.id = $1`,
      [submissionId]
    )
    const r = rows[0]

    const [fields, notes, activity] = await Promise.all([
      db.query(`SELECT name, label, type FROM form_fields WHERE form_id = $1 ORDER BY sort_order`, [r.form_id]),
      db.query(
        `SELECT id, admin_email, note, created_at FROM form_submission_notes
          WHERE submission_id = $1 ORDER BY created_at DESC LIMIT 100`,
        [submissionId]
      ),
      db.query(
        `SELECT id, admin_email, action, notes, created_at FROM admin_audit_log
          WHERE resource_type = 'submission' AND resource_id = $1
          ORDER BY created_at DESC LIMIT 50`,
        [submissionId]
      ),
    ])

    const data = (r.data ?? {}) as Record<string, string>
    const labels = (r.field_labels ?? {}) as Record<string, string>
    const answers: SubmissionAnswer[] = []
    const seen = new Set<string>()
    for (const f of fields.rows) {
      if (data[f.name]) {
        answers.push({ name: f.name, label: labels[f.name] ?? f.label, value: data[f.name], type: f.type })
        seen.add(f.name)
      }
    }
    // Answers to fields that were removed from the form later still show, with their saved label.
    for (const [name, value] of Object.entries(data)) {
      if (!seen.has(name) && value) answers.push({ name, label: labels[name] ?? name, value, type: null })
    }

    const detail: SubmissionDetail = {
      ...mapSubmissionRow(r),
      answers,
      ipAddress: r.ip_address,
      userAgent: r.user_agent,
      statusChangedAt: r.status_changed_at,
      archivedAt: r.archived_at,
      notes: notes.rows.map((n) => ({ id: n.id, adminEmail: n.admin_email, note: n.note, createdAt: n.created_at })),
      activity: activity.rows.map((a) => ({
        id: a.id, adminEmail: a.admin_email, action: a.action, notes: a.notes, createdAt: a.created_at,
      })),
    }
    return NextResponse.json(detail)
  } catch (err) {
    return submissionsErrorResponse(err, '[GET submission]')
  }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { submissionId } = await params
  const auth = await authorizeSubmission(submissionId, 'manage')
  if (!auth.ok) return auth.response

  const parsed = patchSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return zodResponse(parsed.error)
  const { status, isArchived } = parsed.data
  const current = auth.submission

  if (status !== undefined && !statusesForKind(current.kind).includes(status)) {
    return NextResponse.json({ error: `"${status}" is not a valid status for this form` }, { status: 400 })
  }

  const statusChanged = status !== undefined && status !== current.status
  const archiveChanged = isArchived !== undefined && isArchived !== current.is_archived
  if (!statusChanged && !archiveChanged) return NextResponse.json({ ok: true, unchanged: true })

  try {
    await db.query(
      `UPDATE form_submissions
          SET status = CASE WHEN $2 THEN $3 ELSE status END,
              status_changed_at = CASE WHEN $2 THEN now() ELSE status_changed_at END,
              status_changed_by = CASE WHEN $2 THEN $4::uuid ELSE status_changed_by END,
              is_archived = CASE WHEN $5 THEN $6 ELSE is_archived END,
              archived_at = CASE WHEN $5 THEN (CASE WHEN $6 THEN now() ELSE NULL END) ELSE archived_at END,
              updated_at = now()
        WHERE id = $1`,
      [submissionId, statusChanged, status ?? current.status, auth.admin.adminId, archiveChanged, isArchived ?? current.is_archived]
    )

    const ip = getClientIp(req)
    const userAgent = req.headers.get('user-agent') ?? undefined
    if (statusChanged) {
      await logAdminAction({
        adminId: auth.admin.adminId, adminEmail: auth.admin.adminEmail,
        action: 'submission.status_changed', resourceType: 'submission', resourceId: submissionId,
        oldValue: { status: current.status }, newValue: { status }, ip, userAgent,
      })
    }
    if (archiveChanged) {
      await logAdminAction({
        adminId: auth.admin.adminId, adminEmail: auth.admin.adminEmail,
        action: isArchived ? 'submission.archived' : 'submission.unarchived',
        resourceType: 'submission', resourceId: submissionId, ip, userAgent,
      })
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    return submissionsErrorResponse(err, '[PATCH submission]')
  }
}