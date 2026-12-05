// app/api/admin/submissions/counts/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requirePermission } from '@/lib/rbac-guard'
import { OPEN_STATUSES, OVERDUE_HOURS, SCOPE_KINDS } from '@/lib/form-constants'
import { SUBMISSION_PERMISSION, parseScope, submissionsErrorResponse } from '@/lib/submissions-api'
import type { SubmissionCounts } from '@/types/forms'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const scope = parseScope(req.nextUrl.searchParams.get('scope'))
  if (!scope) return NextResponse.json({ error: 'scope must be "support" or "careers"' }, { status: 400 })

  const guard = await requirePermission(SUBMISSION_PERMISSION[scope].view)
  if (!guard.ok) return guard.response

  const kinds = SCOPE_KINDS[scope]
  const open = [...OPEN_STATUSES[scope]]

  try {
    const [grouped, forms, cats] = await Promise.all([
      db.query(
        `SELECT s.status, s.is_archived,
                count(*)::int AS n,
                (count(*) FILTER (WHERE s.status = ANY($2::text[])
                   AND s.created_at < now() - make_interval(hours => $3::int)))::int AS overdue
           FROM form_submissions s JOIN forms f ON f.id = s.form_id
          WHERE f.kind = ANY($1::text[])
          GROUP BY 1, 2`,
        [kinds, open, OVERDUE_HOURS]
      ),
      db.query(
        `SELECT f.id, f.slug, f.title,
                (SELECT count(*) FROM form_submissions s WHERE s.form_id = f.id AND NOT s.is_archived)::int AS n
           FROM forms f WHERE f.kind = ANY($1::text[]) ORDER BY f.sort_order, f.title`,
        [kinds]
      ),
      db.query(
        `SELECT DISTINCT s.category
           FROM form_submissions s JOIN forms f ON f.id = s.form_id
          WHERE f.kind = ANY($1::text[]) AND s.category IS NOT NULL ORDER BY 1 LIMIT 100`,
        [kinds]
      ),
    ])

    const counts: SubmissionCounts = {
      total: 0, open: 0, overdue: 0, archived: 0, byStatus: {},
      forms: forms.rows.map((f) => ({ id: f.id, slug: f.slug, title: f.title, count: f.n })),
      categories: cats.rows.map((c) => c.category as string),
    }
    for (const r of grouped.rows) {
      if (r.is_archived) {
        counts.archived += r.n
        continue
      }
      counts.total += r.n
      counts.byStatus[r.status] = (counts.byStatus[r.status] ?? 0) + r.n
      if (open.includes(r.status)) counts.open += r.n
      counts.overdue += r.overdue
    }
    return NextResponse.json(counts)
  } catch (err) {
    return submissionsErrorResponse(err, '[GET submissions/counts]')
  }
}