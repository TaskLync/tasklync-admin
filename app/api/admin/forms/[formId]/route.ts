// app/api/admin/forms/[formId]/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { requirePermission } from '@/lib/rbac-guard'
import { logAdminAction, getClientIp } from '@/lib/audit'
import { withTx } from '@/lib/bookings-api'
import { activeSchema, checkFormRequirements, updateFormSchema } from '@/lib/form-schemas'
import { FormError, formsErrorResponse, loadForm, saveFields, zodResponse } from '@/lib/forms-api'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ formId: string }> }
const notFound = () => NextResponse.json({ error: 'Form not found' }, { status: 404 })

export async function GET(_req: NextRequest, { params }: Ctx) {
  const guard = await requirePermission('forms:view')
  if (!guard.ok) return guard.response
  const { formId } = await params
  try {
    const form = await loadForm(formId)
    return form ? NextResponse.json(form) : notFound()
  } catch (err) {
    return formsErrorResponse(err, '[GET form]')
  }
}

/** Replaces the whole definition (content + fields). Slug and kind never change: they are public URLs. */
export async function PUT(req: NextRequest, { params }: Ctx) {
  const guard = await requirePermission('forms:manage')
  if (!guard.ok) return guard.response
  const { formId } = await params

  const body = await req.json().catch(() => null)
  const parsed = updateFormSchema.safeParse(body)
  if (!parsed.success) return zodResponse(parsed.error)
  const d = parsed.data
  const problem = checkFormRequirements(d.fields)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })

  try {
    const before = await loadForm(formId)
    if (!before) return notFound()

    await withTx(async (client) => {
      const upd = await client.query(
        `UPDATE forms
            SET title = $2, description = $3, success_message = $4, notify_email = $5,
                meta = $6::jsonb, is_active = $7, updated_at = now()
          WHERE id = $1 RETURNING id`,
        [formId, d.title, d.description, d.successMessage, d.notifyEmail, JSON.stringify(d.meta), d.isActive]
      )
      if (upd.rowCount !== 1) throw new FormError(404, 'Form not found')
      await saveFields(client, formId, d.fields)
    })

    await logAdminAction({
      adminId: guard.admin.adminId,
      adminEmail: guard.admin.adminEmail,
      action: 'form.updated',
      resourceType: 'form',
      resourceId: formId,
      oldValue: {
        title: before.title, isActive: before.isActive, notifyEmail: before.notifyEmail,
        fields: before.fields.map((f) => f.name),
      },
      newValue: {
        title: d.title, isActive: d.isActive, notifyEmail: d.notifyEmail,
        fields: d.fields.map((f) => f.name),
      },
      notes: `${before.slug}: the website shows changes within about a minute`,
      ip: getClientIp(req),
      userAgent: req.headers.get('user-agent') ?? undefined,
    })
    return NextResponse.json(await loadForm(formId))
  } catch (err) {
    return formsErrorResponse(err, '[PUT form]')
  }
}

/** Activate / deactivate. The website's submit route reads the database directly, so deactivation blocks new submissions immediately. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const guard = await requirePermission('forms:manage')
  if (!guard.ok) return guard.response
  const { formId } = await params

  const parsed = activeSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return zodResponse(parsed.error)

  try {
    const { db } = await import('@/lib/db')
    const { rows } = await db.query(
      `UPDATE forms SET is_active = $2, updated_at = now() WHERE id = $1 RETURNING slug`,
      [formId, parsed.data.isActive]
    )
    if (rows.length === 0) return notFound()

    await logAdminAction({
      adminId: guard.admin.adminId,
      adminEmail: guard.admin.adminEmail,
      action: parsed.data.isActive ? 'form.activated' : 'form.deactivated',
      resourceType: 'form',
      resourceId: formId,
      newValue: { isActive: parsed.data.isActive },
      notes: rows[0].slug,
      ip: getClientIp(req),
      userAgent: req.headers.get('user-agent') ?? undefined,
    })
    return NextResponse.json({ ok: true, isActive: parsed.data.isActive })
  } catch (err) {
    return formsErrorResponse(err, '[PATCH form]')
  }
}