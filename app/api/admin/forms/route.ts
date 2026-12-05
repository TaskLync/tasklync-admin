// app/api/admin/forms/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requirePermission } from '@/lib/rbac-guard'
import { logAdminAction, getClientIp } from '@/lib/audit'
import { withTx } from '@/lib/bookings-api'
import { checkFormRequirements, createFormSchema } from '@/lib/form-schemas'
import {
  SUMMARY_SQL, formsErrorResponse, mapSummary, saveFields, zodResponse,
} from '@/lib/forms-api'

export const dynamic = 'force-dynamic'

export async function GET() {
  const guard = await requirePermission('forms:view')
  if (!guard.ok) return guard.response
  try {
    const { rows } = await db.query(`${SUMMARY_SQL} ORDER BY f.kind, f.sort_order, f.title`)
    return NextResponse.json(rows.map(mapSummary))
  } catch (err) {
    return formsErrorResponse(err, '[GET forms]')
  }
}

export async function POST(req: NextRequest) {
  const guard = await requirePermission('forms:manage') // SUPER_ADMIN only
  if (!guard.ok) return guard.response

  const body = await req.json().catch(() => null)
  const parsed = createFormSchema.safeParse(body)
  if (!parsed.success) return zodResponse(parsed.error)
  const d = parsed.data

  const problem = checkFormRequirements(d.fields)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })

  try {
    const id = await withTx(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO forms (slug, kind, title, description, success_message, notify_email, meta, is_active, sort_order, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8,
                 COALESCE((SELECT max(sort_order) FROM forms WHERE kind = $2), 0) + 10, $9)
         RETURNING id`,
        [d.slug, d.kind, d.title, d.description, d.successMessage, d.notifyEmail,
         JSON.stringify(d.meta), d.isActive, guard.admin.adminId]
      )
      await saveFields(client, rows[0].id, d.fields)
      return rows[0].id as string
    })

    await logAdminAction({
      adminId: guard.admin.adminId,
      adminEmail: guard.admin.adminEmail,
      action: 'form.created',
      resourceType: 'form',
      resourceId: id,
      newValue: { slug: d.slug, kind: d.kind, title: d.title, isActive: d.isActive, fields: d.fields.map((f) => f.name) },
      ip: getClientIp(req),
      userAgent: req.headers.get('user-agent') ?? undefined,
    })
    return NextResponse.json({ ok: true, id }, { status: 201 })
  } catch (err) {
    return formsErrorResponse(err, '[POST forms]')
  }
}