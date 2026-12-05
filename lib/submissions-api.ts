// lib/submissions-api.ts  (server only)
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requirePermission } from '@/lib/rbac-guard'
import { hasPermission } from '@/lib/auth/rbac'
import {
  ALL_STATUSES, OPEN_STATUSES, SCOPE_KINDS, kindScope, type SubmissionScope,
} from '@/lib/form-constants'
import type { SubmissionListItem } from '@/types/forms'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export type SubmissionAction = 'view' | 'manage' | 'export'

export const SUBMISSION_PERMISSION: Record<SubmissionScope, Record<SubmissionAction, string>> = {
  support: { view: 'support:view', manage: 'support:manage', export: 'support:export' },
  careers: { view: 'careers:view', manage: 'careers:manage', export: 'careers:export' },
}

export function parseScope(value: string | null): SubmissionScope | null {
  return value === 'support' || value === 'careers' ? value : null
}

export const notFound = () => NextResponse.json({ error: 'Not found' }, { status: 404 })

export function submissionsErrorResponse(err: unknown, tag: string) {
  const code = (err as { code?: string } | null)?.code
  if (code === '42P01' || code === '42703') {
    console.error(tag, err)
    return NextResponse.json({ error: 'Submission tables are missing. Run db/migrations/020_site_forms.sql.' }, { status: 503 })
  }
  console.error(tag, err)
  return NextResponse.json({ error: 'Request failed' }, { status: 500 })
}

/**
 * Authorises an action on ONE submission whose scope is only known after loading it.
 *  1. any full-scope admin is authenticated first (requirePermission('dashboard:view') is held by every role);
 *  2. admins with neither support nor careers access get 403 before any lookup (no id probing);
 *  3. the submission's kind decides the permission that is checked.
 */
export async function authorizeSubmission(submissionId: string, action: SubmissionAction) {
  const base = await requirePermission('dashboard:view')
  if (!base.ok) return { ok: false as const, response: base.response }
  const role = base.admin.role
  const forbidden = () => ({
    ok: false as const,
    response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
  })

  if (!hasPermission(role, SUBMISSION_PERMISSION.support.view) && !hasPermission(role, SUBMISSION_PERMISSION.careers.view)) {
    return forbidden()
  }
  if (!UUID_RE.test(submissionId)) return { ok: false as const, response: notFound() }

  const { rows } = await db.query(
    `SELECT s.id, s.status, s.is_archived, f.kind
       FROM form_submissions s JOIN forms f ON f.id = s.form_id
      WHERE s.id = $1`,
    [submissionId]
  )
  if (rows.length === 0) return { ok: false as const, response: notFound() }

  const scope = kindScope(rows[0].kind)
  if (!hasPermission(role, SUBMISSION_PERMISSION[scope][action])) return forbidden()

  return {
    ok: true as const,
    admin: base.admin,
    scope,
    submission: rows[0] as { id: string; status: string; is_archived: boolean; kind: string },
  }
}

// ---------- list SQL (list, counts and export share the same FROM / WHERE) ----------

export const SUBMISSION_FROM_SQL = `FROM form_submissions s JOIN forms f ON f.id = s.form_id`

export const SUBMISSION_COLUMNS_SQL = `
  s.id, s.status, s.is_archived, s.submitter_name, s.submitter_email, s.submitter_phone,
  s.subject, s.category, s.created_at, s.updated_at,
  f.id AS form_id, f.slug AS form_slug, f.title AS form_title, f.kind AS form_kind,
  left((SELECT v.value FROM jsonb_each_text(s.data) v ORDER BY length(v.value) DESC LIMIT 1), 140) AS preview`

export function buildSubmissionWhere(sp: URLSearchParams, scope: SubmissionScope) {
  const params: unknown[] = [SCOPE_KINDS[scope]]
  const where: string[] = ['f.kind = ANY($1::text[])']
  const push = (v: unknown) => {
    params.push(v)
    return `$${params.length}`
  }

  const status = sp.get('status') || 'all'
  if (status === 'open') {
    where.push(`s.status = ANY(${push([...OPEN_STATUSES[scope]])}::text[])`)
  } else if ((ALL_STATUSES as readonly string[]).includes(status)) {
    where.push(`s.status = ${push(status)}`)
  }

  const archived = sp.get('archived') || 'exclude'
  if (archived === 'only') where.push('s.is_archived')
  else if (archived !== 'all') where.push('NOT s.is_archived')

  const formId = sp.get('formId')
  if (formId && UUID_RE.test(formId)) where.push(`s.form_id = ${push(formId)}`)

  const category = (sp.get('category') || '').trim()
  if (category && category !== 'all') where.push(`s.category = ${push(category.slice(0, 100))}`)

  const search = (sp.get('search') || '').trim().slice(0, 100)
  if (search) {
    const p = push(`%${search.replace(/[\\%_]/g, '\\$&')}%`)
    where.push(
      `(s.submitter_name ILIKE ${p} ESCAPE '\\' OR s.submitter_email ILIKE ${p} ESCAPE '\\'
        OR s.subject ILIKE ${p} ESCAPE '\\' OR s.data::text ILIKE ${p} ESCAPE '\\')`
    )
  }

  // Calendar days are Asia/Karachi (same convention as the rest of the panel)
  const dateFrom = sp.get('dateFrom')
  const dateTo = sp.get('dateTo')
  if (dateFrom && DATE_RE.test(dateFrom)) {
    where.push(`s.created_at >= ((${push(dateFrom)}::date)::timestamp AT TIME ZONE 'Asia/Karachi')`)
  }
  if (dateTo && DATE_RE.test(dateTo)) {
    where.push(`s.created_at < (((${push(dateTo)}::date + 1))::timestamp AT TIME ZONE 'Asia/Karachi')`)
  }

  return { whereSql: `WHERE ${where.join(' AND ')}`, params }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function mapSubmissionRow(r: any): SubmissionListItem {
  return {
    id: r.id,
    status: r.status,
    isArchived: r.is_archived,
    submitterName: r.submitter_name,
    submitterEmail: r.submitter_email,
    submitterPhone: r.submitter_phone,
    subject: r.subject,
    category: r.category,
    preview: r.preview ?? null,
    formId: r.form_id,
    formSlug: r.form_slug,
    formTitle: r.form_title,
    formKind: r.form_kind,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */