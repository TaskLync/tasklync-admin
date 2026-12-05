// lib/form-schemas.ts
// Validation for everything the admin can write. Pure module (no db/redis imports) so vitest can load it.
import { z } from 'zod'
import {
  EMAIL_RE, FIELD_MAPS_TO, FIELD_NAME_RE, FIELD_TYPES, FORM_KINDS,
  MAX_FIELDS_PER_FORM, SLUG_RE,
} from '@/lib/form-constants'

// ---------- regex safety (the WEBSITE runs admin-written patterns on public input) ----------

/** Rejects the classic catastrophic-backtracking shapes such as (a+)+ and (a*)*. */
export function isUnsafePattern(p: string): boolean {
  return /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)\s*[+*{]/.test(p)
}

export function isValidPattern(p: string): boolean {
  if (isUnsafePattern(p)) return false
  try {
    new RegExp(p)
    return true
  } catch {
    return false
  }
}

// ---------- fields ----------

const validationSchema = z
  .strictObject({
    minLength: z.number().int().min(0).max(4000).optional(),
    maxLength: z.number().int().min(1).max(4000).optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    pattern: z.string().max(200).optional(),
    patternMessage: z.string().max(200).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.minLength !== undefined && v.maxLength !== undefined && v.minLength > v.maxLength) {
      ctx.addIssue({ code: 'custom', message: 'Minimum length cannot exceed maximum length' })
    }
    if (v.min !== undefined && v.max !== undefined && v.min > v.max) {
      ctx.addIssue({ code: 'custom', message: 'Minimum value cannot exceed maximum value' })
    }
    if (v.pattern && !isValidPattern(v.pattern)) {
      ctx.addIssue({ code: 'custom', message: 'The pattern is not a valid or safe regular expression' })
    }
  })

const optText = (max: number) =>
  z.string().trim().max(max).nullish().transform((v) => (v ? v : null))

export const fieldSchema = z
  .object({
    id: z.uuid().optional(),
    name: z
      .string()
      .regex(FIELD_NAME_RE, 'Field name: lowercase letters, digits and underscores, starting with a letter (max 40)'),
    label: z.string().trim().min(1, 'Every field needs a label').max(100),
    type: z.enum(FIELD_TYPES),
    required: z.boolean(),
    placeholder: optText(200),
    helpText: optText(300),
    options: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
    validation: validationSchema.default({}),
    mapsTo: z.enum(FIELD_MAPS_TO).nullish().transform((v) => v ?? null),
  })
  .superRefine((f, ctx) => {
    if (f.type === 'select') {
      if (f.options.length < 1) {
        ctx.addIssue({ code: 'custom', path: ['options'], message: `"${f.label}" needs at least one option` })
      }
      if (new Set(f.options).size !== f.options.length) {
        ctx.addIssue({ code: 'custom', path: ['options'], message: `"${f.label}" has duplicate options` })
      }
    } else if (f.options.length > 0) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: `Only dropdown fields can have options ("${f.label}")` })
    }
  })

export type ParsedField = z.output<typeof fieldSchema>

const fieldsSchema = z
  .array(fieldSchema)
  .min(1, 'Add at least one field')
  .max(MAX_FIELDS_PER_FORM, `A form can have at most ${MAX_FIELDS_PER_FORM} fields`)
  .superRefine((fields, ctx) => {
    const names = new Set<string>()
    const maps = new Set<string>()
    for (const f of fields) {
      if (names.has(f.name)) {
        ctx.addIssue({ code: 'custom', message: `Two fields use the name "${f.name}"` })
      }
      names.add(f.name)
      if (f.mapsTo) {
        if (maps.has(f.mapsTo)) {
          ctx.addIssue({ code: 'custom', message: `Only one field can be used as "${f.mapsTo}"` })
        }
        maps.add(f.mapsTo)
      }
    }
  })

// ---------- forms ----------

const metaSchema = z
  .strictObject({
    department: z.string().trim().max(100).optional(),
    location: z.string().trim().max(100).optional(),
    employmentType: z.string().trim().max(100).optional(),
  })
  .transform((m) => Object.fromEntries(Object.entries(m).filter(([, v]) => v)) as Record<string, string>)

export const formContentSchema = z.object({
  title: z.string().trim().min(2, 'Enter a title').max(120),
  description: optText(500),
  successMessage: z.string().trim().min(5, 'Enter the message shown after submitting').max(500),
  notifyEmail: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .nullish()
    .refine((v) => !v || EMAIL_RE.test(v), 'Enter a valid notification email')
    .transform((v) => (v ? v : null)),
  meta: metaSchema.default({}),
  isActive: z.boolean().default(true),
  fields: fieldsSchema,
})

export const createFormSchema = formContentSchema.extend({
  slug: z.string().trim().toLowerCase().max(60).regex(SLUG_RE, 'Slug: lowercase letters, digits and single dashes'),
  kind: z.enum(FORM_KINDS),
})

export const updateFormSchema = formContentSchema
export const activeSchema = z.object({ isActive: z.boolean() })

/** Every form needs a name and an email field so the inbox can show who wrote and the admin can reply. */
export function checkFormRequirements(fields: ParsedField[]): string | null {
  if (!fields.some((f) => f.mapsTo === 'name')) return 'One field must be used as the submitter name'
  if (!fields.some((f) => f.mapsTo === 'email')) return 'One field must be used as the submitter email'
  return null
}

// ---------- site settings ----------

/** Store links may only point to the official stores. Edit these lists if you use another store. */
export const ANDROID_HOSTS = ['play.google.com']
export const IOS_HOSTS = ['apps.apple.com', 'itunes.apple.com', 'testflight.apple.com']

/** '' stays ''. A valid https URL on an allowed host is normalised. Anything else returns null. */
export function normalizeStoreUrl(value: string, hosts: string[]): string | null {
  const v = value.trim()
  if (!v) return ''
  try {
    const u = new URL(v)
    if (u.protocol !== 'https:') return null
    if (!hosts.includes(u.hostname.toLowerCase())) return null
    if (u.username || u.password) return null
    return u.toString()
  } catch {
    return null
  }
}

const appSchema = z
  .object({
    enabled: z.boolean(),
    android: z.string().trim().max(500),
    ios: z.string().trim().max(500),
  })
  .superRefine((a, ctx) => {
    if (normalizeStoreUrl(a.android, ANDROID_HOSTS) === null) {
      ctx.addIssue({ code: 'custom', path: ['android'], message: 'Use a https://play.google.com link' })
    }
    if (normalizeStoreUrl(a.ios, IOS_HOSTS) === null) {
      ctx.addIssue({ code: 'custom', path: ['ios'], message: 'Use a https://apps.apple.com (or TestFlight) link' })
    }
    if (a.enabled && !a.android && !a.ios) {
      ctx.addIssue({ code: 'custom', path: ['enabled'], message: 'Add at least one store link before enabling the app' })
    }
  })

export const siteSettingsSchema = z.object({
  appLinks: z.object({ customerApp: appSchema, workerApp: appSchema }),
  launchMessaging: z.object({
    city: z.string().trim().min(1).max(60),
    headline: z.string().trim().min(1).max(120),
    subheadline: z.string().trim().min(1).max(300),
    availabilityNote: z.string().trim().min(1).max(400),
    unavailableNote: z.string().trim().min(1).max(400),
  }),
})

// ---------- CSV ----------

/** Quotes a cell and neutralises spreadsheet formulas (a leading = + - @ tab or CR becomes text). */
export function csvCell(v: unknown): string {
  let s = String(v ?? '')
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}