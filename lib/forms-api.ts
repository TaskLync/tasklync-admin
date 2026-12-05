// lib/forms-api.ts  (server only)
import { NextResponse } from 'next/server'
import type { ZodError } from 'zod'
import type { PoolClient } from 'pg'
import { db } from '@/lib/db'
import type { ParsedField } from '@/lib/form-schemas'
import type { AdminFormDetail, AdminFormField, AdminFormSummary } from '@/types/forms'

export class FormError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function zodResponse(err: ZodError) {
  const issue = err.issues[0]
  const path = issue.path.join('.')
  return NextResponse.json({ error: path ? `${path}: ${issue.message}` : issue.message }, { status: 400 })
}

export function formsErrorResponse(err: unknown, tag: string) {
  if (err instanceof FormError) return NextResponse.json({ error: err.message }, { status: err.status })
  const code = (err as { code?: string } | null)?.code
  if (code === '23505') {
    return NextResponse.json({ error: 'A form with that slug, or a field with that name, already exists.' }, { status: 409 })
  }
  if (code === '42P01' || code === '42703') {
    console.error(tag, err)
    return NextResponse.json({ error: 'Form tables are missing. Run db/migrations/020_site_forms.sql.' }, { status: 503 })
  }
  console.error(tag, err)
  return NextResponse.json({ error: 'Request failed' }, { status: 500 })
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function mapField(r: any): AdminFormField {
  return {
    id: r.id,
    name: r.name,
    label: r.label,
    type: r.type,
    required: r.required === true,
    placeholder: r.placeholder ?? null,
    helpText: r.help_text ?? null,
    options: Array.isArray(r.options) ? r.options : [],
    validation: r.validation && typeof r.validation === 'object' ? r.validation : {},
    mapsTo: r.maps_to ?? null,
    sortOrder: r.sort_order ?? 0,
  }
}

export function mapSummary(r: any): AdminFormSummary {
  return {
    id: r.id,
    slug: r.slug,
    kind: r.kind,
    title: r.title,
    description: r.description ?? null,
    isActive: r.is_active,
    sortOrder: r.sort_order,
    notifyEmail: r.notify_email ?? null,
    meta: r.meta && typeof r.meta === 'object' ? r.meta : {},
    fieldCount: Number(r.field_count ?? 0),
    submissionCount: Number(r.submission_count ?? 0),
    newCount: Number(r.new_count ?? 0),
    updatedAt: r.updated_at,
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export const SUMMARY_SQL = `
  SELECT f.id, f.slug, f.kind, f.title, f.description, f.is_active, f.sort_order, f.notify_email, f.meta, f.updated_at,
         (SELECT count(*) FROM form_fields x WHERE x.form_id = f.id)::int AS field_count,
         (SELECT count(*) FROM form_submissions s WHERE s.form_id = f.id)::int AS submission_count,
         (SELECT count(*) FROM form_submissions s
           WHERE s.form_id = f.id AND s.status = 'new' AND NOT s.is_archived)::int AS new_count
    FROM forms f`

export async function loadForm(id: string): Promise<AdminFormDetail | null> {
  const { rows } = await db.query(`${SUMMARY_SQL} WHERE f.id = $1`, [id])
  if (rows.length === 0) return null
  const full = await db.query(`SELECT success_message FROM forms WHERE id = $1`, [id])
  const fields = await db.query(
    `SELECT id, name, label, type, required, placeholder, help_text, options, validation, maps_to, sort_order
       FROM form_fields WHERE form_id = $1 ORDER BY sort_order, name`,
    [id]
  )
  return {
    ...mapSummary(rows[0]),
    successMessage: full.rows[0].success_message,
    fields: fields.rows.map(mapField),
  }
}

/**
 * Makes the form's fields equal to `fields` inside the caller's transaction.
 * Existing fields (with id) keep their name: renaming would orphan stored answers.
 * Fields missing from the list are deleted; answers already stored keep their label snapshot.
 */
export async function saveFields(client: PoolClient, formId: string, fields: ParsedField[]) {
  const existing = await client.query(`SELECT id, name FROM form_fields WHERE form_id = $1 FOR UPDATE`, [formId])
  const byId = new Map<string, string>(existing.rows.map((r) => [r.id as string, r.name as string]))

  for (const f of fields) {
    if (!f.id) continue
    const current = byId.get(f.id)
    if (current === undefined) throw new FormError(400, 'A field in the request does not belong to this form. Reload and try again.')
    if (current !== f.name) {
      throw new FormError(400, `Field names cannot be changed ("${current}"). Remove the field and add a new one.`)
    }
  }

  const keep = new Set(fields.filter((f) => f.id).map((f) => f.id as string))
  const remove = [...byId.keys()].filter((id) => !keep.has(id))
  if (remove.length) {
    await client.query(`DELETE FROM form_fields WHERE form_id = $1 AND id = ANY($2::uuid[])`, [formId, remove])
  }

  for (let i = 0; i < fields.length; i++) {
    const f = fields[i]
    const common = [
      f.label, f.type, f.required, f.placeholder, f.helpText,
      JSON.stringify(f.options), JSON.stringify(f.validation), f.mapsTo, i,
    ]
    if (f.id) {
      await client.query(
        `UPDATE form_fields
            SET label = $3, type = $4, required = $5, placeholder = $6, help_text = $7,
                options = $8::jsonb, validation = $9::jsonb, maps_to = $10, sort_order = $11
          WHERE id = $1 AND form_id = $2`,
        [f.id, formId, ...common]
      )
    } else {
      await client.query(
        `INSERT INTO form_fields
           (form_id, name, label, type, required, placeholder, help_text, options, validation, maps_to, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10, $11)`,
        [formId, f.name, ...common]
      )
    }
  }
}