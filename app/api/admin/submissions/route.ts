// app/api/admin/submissions/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requirePermission } from '@/lib/rbac-guard'
import {
  SUBMISSION_COLUMNS_SQL, SUBMISSION_FROM_SQL, SUBMISSION_PERMISSION,
  buildSubmissionWhere, mapSubmissionRow, parseScope, submissionsErrorResponse,
} from '@/lib/submissions-api'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  const scope = parseScope(sp.get('scope'))
  if (!scope) return NextResponse.json({ error: 'scope must be "support" or "careers"' }, { status: 400 })

  const guard = await requirePermission(SUBMISSION_PERMISSION[scope].view)
  if (!guard.ok) return guard.response

  const { whereSql, params } = buildSubmissionWhere(sp, scope)
  const page = Math.max(1, parseInt(sp.get('page') || '1', 10) || 1)
  const pageSize = Math.min(100, Math.max(1, parseInt(sp.get('pageSize') || '25', 10) || 25))
  const dir = sp.get('sortDir') === 'asc' ? 'ASC' : 'DESC'

  try {
    const [list, count] = await Promise.all([
      db.query(
        `SELECT ${SUBMISSION_COLUMNS_SQL}
         ${SUBMISSION_FROM_SQL}
         ${whereSql}
         ORDER BY s.created_at ${dir}, s.id
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, pageSize, (page - 1) * pageSize]
      ),
      db.query(`SELECT count(*)::int AS total ${SUBMISSION_FROM_SQL} ${whereSql}`, params),
    ])
    const total = count.rows[0].total as number
    return NextResponse.json({
      data: list.rows.map(mapSubmissionRow),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    })
  } catch (err) {
    return submissionsErrorResponse(err, '[GET submissions]')
  }
}