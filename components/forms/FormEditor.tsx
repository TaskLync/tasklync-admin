// components/forms/FormEditor.tsx
'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { usePermission } from '@/hooks/usePermission'
import { formActions, useFormDetail } from '@/hooks/useForms'
import {
  FIELD_MAPS_TO, FIELD_TYPES, FIELD_TYPE_LABEL, FORM_KINDS, KIND_LABEL, MAX_FIELDS_PER_FORM,
  type FieldMapsTo, type FieldType, type FormKind,
} from '@/lib/form-constants'
import type { AdminFormDetail } from '@/types/forms'

interface DraftField {
  key: string
  id?: string
  name: string
  nameTouched: boolean
  label: string
  type: FieldType
  required: boolean
  placeholder: string
  helpText: string
  optionsText: string
  minLength: string
  maxLength: string
  min: string
  max: string
  pattern: string
  patternMessage: string
  mapsTo: '' | FieldMapsTo
}

interface Draft {
  slug: string
  slugTouched: boolean
  kind: FormKind
  title: string
  description: string
  successMessage: string
  notifyEmail: string
  department: string
  location: string
  employmentType: string
  isActive: boolean
  fields: DraftField[]
}

const SELECT = 'h-9 w-full rounded-md border border-gray-300 bg-white px-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1F6F5F]'
let counter = 0
const nextKey = () => `f${++counter}`

const toSnake = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^[0-9]+/, '').slice(0, 40)
const toSlug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)

function blankField(): DraftField {
  return {
    key: nextKey(), name: '', nameTouched: false, label: '', type: 'text', required: false,
    placeholder: '', helpText: '', optionsText: '', minLength: '', maxLength: '', min: '', max: '',
    pattern: '', patternMessage: '', mapsTo: '',
  }
}

function fromDetail(f: AdminFormDetail): Draft {
  return {
    slug: f.slug, slugTouched: true, kind: f.kind, title: f.title, description: f.description ?? '',
    successMessage: f.successMessage, notifyEmail: f.notifyEmail ?? '',
    department: f.meta.department ?? '', location: f.meta.location ?? '', employmentType: f.meta.employmentType ?? '',
    isActive: f.isActive,
    fields: f.fields.map((x) => ({
      key: nextKey(), id: x.id, name: x.name, nameTouched: true, label: x.label, type: x.type, required: x.required,
      placeholder: x.placeholder ?? '', helpText: x.helpText ?? '', optionsText: x.options.join('\n'),
      minLength: x.validation.minLength?.toString() ?? '', maxLength: x.validation.maxLength?.toString() ?? '',
      min: x.validation.min?.toString() ?? '', max: x.validation.max?.toString() ?? '',
      pattern: x.validation.pattern ?? '', patternMessage: x.validation.patternMessage ?? '',
      mapsTo: x.mapsTo ?? '',
    })),
  }
}

function newDraft(): Draft {
  const f = (name: string, label: string, type: FieldType, mapsTo: '' | FieldMapsTo, required = true): DraftField => ({
    ...blankField(), name, nameTouched: true, label, type, mapsTo, required,
  })
  return {
    slug: '', slugTouched: false, kind: 'careers', title: '', description: '',
    successMessage: 'Thank you. We have received your application and will get in touch if there is a fit.',
    notifyEmail: '', department: '', location: '', employmentType: '', isActive: true,
    fields: [
      f('full_name', 'Full name', 'text', 'name'),
      f('email', 'Email address', 'email', 'email'),
      f('introduction', 'Why do you want to join TaskLync?', 'textarea', ''),
    ],
  }
}

const num = (s: string) => (s.trim() === '' ? undefined : Number(s))

function toPayload(d: Draft, creating: boolean) {
  const fields = d.fields.map((f) => {
    const validation: Record<string, unknown> = {}
    if (num(f.minLength) !== undefined) validation.minLength = num(f.minLength)
    if (num(f.maxLength) !== undefined) validation.maxLength = num(f.maxLength)
    if (num(f.min) !== undefined) validation.min = num(f.min)
    if (num(f.max) !== undefined) validation.max = num(f.max)
    if (f.pattern.trim()) validation.pattern = f.pattern.trim()
    if (f.pattern.trim() && f.patternMessage.trim()) validation.patternMessage = f.patternMessage.trim()
    return {
      ...(f.id ? { id: f.id } : {}),
      name: f.name,
      label: f.label,
      type: f.type,
      required: f.required,
      placeholder: f.placeholder,
      helpText: f.helpText,
      options: f.type === 'select' ? f.optionsText.split('\n').map((o) => o.trim()).filter(Boolean) : [],
      validation,
      mapsTo: f.mapsTo || null,
    }
  })
  return {
    ...(creating ? { slug: d.slug, kind: d.kind } : {}),
    title: d.title,
    description: d.description,
    successMessage: d.successMessage,
    notifyEmail: d.notifyEmail,
    meta: d.kind === 'careers' ? { department: d.department, location: d.location, employmentType: d.employmentType } : {},
    isActive: d.isActive,
    fields,
  }
}

export default function FormEditor({ formId }: { formId?: string }) {
  const router = useRouter()
  const creating = !formId
  const canManage = usePermission('forms:manage')
  const { form, isLoading, error, mutate } = useFormDetail(formId ?? null)
  const [draft, setDraft] = useState<Draft | null>(creating ? newDraft() : null)
  const [open, setOpen] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (form) setDraft(fromDetail(form))
  }, [form])

  if (!creating && error) {
    return (
      <p className="text-sm text-gray-500">
        Couldn&apos;t load this form ({(error as Error).message}).{' '}
        <button onClick={() => mutate()} className="text-[#1F6F5F] hover:underline">Retry</button>
      </p>
    )
  }
  if (!draft || (!creating && isLoading)) return <div className="h-64 animate-pulse rounded-lg bg-gray-100" />

  const d = draft
  const readOnly = !canManage
  const set = (patch: Partial<Draft>) => setDraft({ ...d, ...patch })
  const setField = (key: string, patch: Partial<DraftField>) =>
    setDraft({ ...d, fields: d.fields.map((f) => (f.key === key ? { ...f, ...patch } : f)) })
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir
    if (j < 0 || j >= d.fields.length) return
    const fields = [...d.fields]
    ;[fields[i], fields[j]] = [fields[j], fields[i]]
    set({ fields })
  }

  async function save() {
    setSaving(true)
    try {
      if (creating) {
        const r = await formActions.create(toPayload(d, true))
        toast.success('Form created')
        router.replace(`/forms/${r.id}`)
      } else {
        await formActions.update(formId as string, toPayload(d, false))
        toast.success('Saved. The website shows this within about a minute.')
        await mutate()
      }
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Link href="/forms" className="text-sm text-gray-500 hover:text-gray-700">← All forms</Link>

      <Card className="p-4">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Form details</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Title"
            value={d.title}
            maxLength={120}
            disabled={readOnly}
            onChange={(e) => set({ title: e.target.value, ...(creating && !d.slugTouched ? { slug: toSlug(e.target.value) } : {}) })}
          />
          <Input
            label="Slug (public URL, cannot be changed later)"
            value={d.slug}
            disabled={!creating || readOnly}
            maxLength={60}
            onChange={(e) => set({ slug: toSlug(e.target.value), slugTouched: true })}
            helperText={d.kind === 'careers' ? `Page: /careers/${d.slug || '…'}` : undefined}
          />
          <label className="flex flex-col gap-1 text-xs font-medium text-gray-700">
            Type {creating ? '' : '(cannot be changed)'}
            <select className={SELECT} value={d.kind} disabled={!creating || readOnly} onChange={(e) => set({ kind: e.target.value as FormKind })}>
              {FORM_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
          </label>
          <Input
            label="Send an email alert to (optional)"
            type="email"
            value={d.notifyEmail}
            disabled={readOnly}
            placeholder="Leave empty to use the default address"
            onChange={(e) => set({ notifyEmail: e.target.value })}
            helperText="Email is only a notification. The admin panel is the system of record."
          />
          <label className="block text-xs font-medium text-gray-700 sm:col-span-2">
            Description (shown to visitors)
            <textarea
              className="mt-1 h-16 w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-[#1F6F5F] disabled:bg-gray-50"
              maxLength={500} value={d.description} disabled={readOnly}
              onChange={(e) => set({ description: e.target.value })}
            />
          </label>
          <label className="block text-xs font-medium text-gray-700 sm:col-span-2">
            Message after submitting
            <textarea
              className="mt-1 h-16 w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-[#1F6F5F] disabled:bg-gray-50"
              maxLength={500} value={d.successMessage} disabled={readOnly}
              onChange={(e) => set({ successMessage: e.target.value })}
            />
          </label>
          {d.kind === 'careers' && (
            <>
              <Input label="Department (optional)" value={d.department} disabled={readOnly} onChange={(e) => set({ department: e.target.value })} />
              <Input label="Location (optional)" value={d.location} disabled={readOnly} onChange={(e) => set({ location: e.target.value })} />
              <Input label="Employment type (optional)" value={d.employmentType} disabled={readOnly} onChange={(e) => set({ employmentType: e.target.value })} />
            </>
          )}
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={d.isActive} disabled={readOnly} onChange={(e) => set({ isActive: e.target.checked })} className="accent-[#1F6F5F]" />
            Active (visible on the website and accepting submissions)
          </label>
        </div>
      </Card>

      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Fields ({d.fields.length}/{MAX_FIELDS_PER_FORM})</h2>
          {!readOnly && (
            <Button size="sm" variant="secondary" disabled={d.fields.length >= MAX_FIELDS_PER_FORM}
              onClick={() => { const f = blankField(); set({ fields: [...d.fields, f] }); setOpen(f.key) }}>
              <Plus size={14} /> Add field
            </Button>
          )}
        </div>
        <p className="mb-3 text-xs text-gray-500">
          One field must be used as <strong>name</strong> and one as <strong>email</strong>. &ldquo;Use as&rdquo; tells the inbox where to show a value
          (sender, subject, category). Existing field names cannot change, because saved answers use them.
        </p>

        <ul className="flex flex-col gap-2">
          {d.fields.map((f, i) => {
            const expanded = open === f.key
            return (
              <li key={f.key} className="rounded-md border border-gray-200">
                <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                  <button type="button" onClick={() => setOpen(expanded ? null : f.key)} className="flex-1 text-left text-sm">
                    <span className="font-medium text-gray-900">{f.label || 'New field'}</span>
                    <span className="ml-2 font-mono text-[11px] text-gray-400">{f.name || 'name'}</span>
                    <span className="ml-2 text-[11px] text-gray-500">
                      {FIELD_TYPE_LABEL[f.type]}{f.required ? ' · required' : ''}{f.mapsTo ? ` · ${f.mapsTo}` : ''}
                    </span>
                  </button>
                  {!readOnly && (
                    <div className="flex items-center gap-1">
                      <button type="button" aria-label="Move up" onClick={() => move(i, -1)} className="rounded p-1 text-gray-500 hover:bg-gray-100"><ArrowUp size={14} /></button>
                      <button type="button" aria-label="Move down" onClick={() => move(i, 1)} className="rounded p-1 text-gray-500 hover:bg-gray-100"><ArrowDown size={14} /></button>
                      <button type="button" aria-label="Remove field" onClick={() => set({ fields: d.fields.filter((x) => x.key !== f.key) })} className="rounded p-1 text-red-600 hover:bg-red-50"><Trash2 size={14} /></button>
                    </div>
                  )}
                </div>

                {expanded && (
                  <div className="grid gap-3 border-t border-gray-100 p-3 sm:grid-cols-2">
                    <Input
                      label="Label"
                      value={f.label}
                      maxLength={100}
                      disabled={readOnly}
                      onChange={(e) => setField(f.key, { label: e.target.value, ...(!f.id && !f.nameTouched ? { name: toSnake(e.target.value) } : {}) })}
                    />
                    <Input
                      label="Field name (lowercase, underscores)"
                      value={f.name}
                      disabled={Boolean(f.id) || readOnly}
                      maxLength={40}
                      onChange={(e) => setField(f.key, { name: toSnake(e.target.value), nameTouched: true })}
                      helperText={f.id ? 'Locked: saved answers use this name.' : undefined}
                    />
                    <label className="flex flex-col gap-1 text-xs font-medium text-gray-700">
                      Type
                      <select className={SELECT} value={f.type} disabled={readOnly} onChange={(e) => setField(f.key, { type: e.target.value as FieldType })}>
                        {FIELD_TYPES.map((t) => <option key={t} value={t}>{FIELD_TYPE_LABEL[t]}</option>)}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium text-gray-700">
                      Use as
                      <select className={SELECT} value={f.mapsTo} disabled={readOnly} onChange={(e) => setField(f.key, { mapsTo: e.target.value as '' | FieldMapsTo })}>
                        <option value="">(nothing special)</option>
                        {FIELD_MAPS_TO.map((m) => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </label>
                    <Input label="Placeholder" value={f.placeholder} maxLength={200} disabled={readOnly} onChange={(e) => setField(f.key, { placeholder: e.target.value })} />
                    <Input label="Help text" value={f.helpText} maxLength={300} disabled={readOnly} onChange={(e) => setField(f.key, { helpText: e.target.value })} />
                    <label className="flex items-center gap-2 text-sm text-gray-700">
                      <input type="checkbox" checked={f.required} disabled={readOnly} onChange={(e) => setField(f.key, { required: e.target.checked })} className="accent-[#1F6F5F]" />
                      Required
                    </label>

                    {f.type === 'select' && (
                      <label className="block text-xs font-medium text-gray-700 sm:col-span-2">
                        Options (one per line)
                        <textarea
                          className="mt-1 h-24 w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-[#1F6F5F] disabled:bg-gray-50"
                          value={f.optionsText} disabled={readOnly}
                          onChange={(e) => setField(f.key, { optionsText: e.target.value })}
                        />
                      </label>
                    )}

                    {(f.type === 'text' || f.type === 'textarea' || f.type === 'url' || f.type === 'email' || f.type === 'tel') && (
                      <>
                        <Input label="Minimum length" type="number" min={0} value={f.minLength} disabled={readOnly} onChange={(e) => setField(f.key, { minLength: e.target.value })} />
                        <Input label="Maximum length" type="number" min={1} value={f.maxLength} disabled={readOnly} onChange={(e) => setField(f.key, { maxLength: e.target.value })} />
                      </>
                    )}
                    {f.type === 'number' && (
                      <>
                        <Input label="Minimum value" type="number" value={f.min} disabled={readOnly} onChange={(e) => setField(f.key, { min: e.target.value })} />
                        <Input label="Maximum value" type="number" value={f.max} disabled={readOnly} onChange={(e) => setField(f.key, { max: e.target.value })} />
                      </>
                    )}
                    {(f.type === 'text' || f.type === 'textarea') && (
                      <>
                        <Input label="Pattern (regular expression, optional)" value={f.pattern} maxLength={200} disabled={readOnly}
                          onChange={(e) => setField(f.key, { pattern: e.target.value })}
                          helperText="Advanced. Unsafe or invalid patterns are rejected." />
                        <Input label="Message when the pattern does not match" value={f.patternMessage} maxLength={200} disabled={readOnly}
                          onChange={(e) => setField(f.key, { patternMessage: e.target.value })} />
                      </>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </Card>

      {!readOnly && (
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => router.push('/forms')} disabled={saving}>Cancel</Button>
          <Button loading={saving} onClick={save}>{creating ? 'Create form' : 'Save changes'}</Button>
        </div>
      )}
    </div>
  )
}