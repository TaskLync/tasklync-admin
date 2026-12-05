// app/api/admin/submissions/export/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requirePermission } from '@/lib/rbac-guard'
import { logAdminAction, getClientIp } from '@/lib/audit'
import { EXPORT_MAX_ROWS, STATUS_LABEL, type SubmissionStatus } from '@/lib/form-constants'
import { csvCell } from '@/lib/form-schemas'
import {
  SUBMISSION_FROM_SQL, SUBMISSION_PERMISSION, buildSubmissionWhere, parseScope, submissionsErrorResponse,
} from '@/lib/submissions-api'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  const scope = parseScope(sp.get('scope'))
  if (!scope) return NextResponse.json({ error: 'scope must be "support" or "careers"' }, { status: 400 })

  const guard = await requirePermission(SUBMISSION_PERMISSION[scope].export)
  if (!guard.ok) return guard.response

  const { whereSql, params } = buildSubmissionWhere(sp, scope)

  try {
    const { rows } = await db.query(
      `SELECT s.created_at, s.status, s.is_archived, s.submitter_name, s.submitter_email, s.submitter_phone,
              s.subject, s.category, s.data, s.field_labels, f.title AS form_title
       ${SUBMISSION_FROM_SQL}
       ${whereSql}
       ORDER BY s.created_at DESC
       LIMIT ${EXPORT_MAX_ROWS}`,
      params
    )

    // One column per answer label seen in the exported rows (forms differ, so the union is used).
    const labelByName = new Map<string, string>()
    for (const r of rows) {
      for (const [name, value] of Object.entries((r.data ?? {}) as Record<string, string>)) {
        if (!labelByName.has(name) && value) labelByName.set(name, (r.field_labels?.[name] as string) ?? name)
      }
    }
    const names = [...labelByName.keys()]

    const header = [
      'Submitted at', 'Form', 'Status', 'Archived', 'Name', 'Email', 'Phone', 'Subject', 'Category',
      ...names.map((n) => labelByName.get(n) as string),
    ].map(csvCell).join(',')

    const lines = rows.map((r) =>
      [
        new Date(r.created_at).toISOString(),
        r.form_title,
        STATUS_LABEL[r.status as SubmissionStatus] ?? r.status,
        r.is_archived ? 'yes' : 'no',
        r.submitter_name, r.submitter_email, r.submitter_phone, r.subject, r.category,
        ...names.map((n) => (r.data as Record<string, string>)?.[n] ?? ''),
      ].map(csvCell).join(',')
    )

    await logAdminAction({
      adminId: guard.admin.adminId,
      adminEmail: guard.admin.adminEmail,
      action: 'submissions.exported',
      resourceType: 'submission',
      notes: `${scope}: exported ${rows.length} rows (filters: ${sp.toString().slice(0, 300)})`,
      ip: getClientIp(req),
      userAgent: req.headers.get('user-agent') ?? undefined,
    })

    return new NextResponse('\uFEFF' + [header, ...lines].join('\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${scope}-submissions-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    })
  } catch (err) {
    return submissionsErrorResponse(err, '[GET submissions/export]')
  }
}