// components/submissions/SubmissionDetailView.tsx
'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Mail } from 'lucide-react'
import { toast } from 'sonner'
import { useSWRConfig } from 'swr'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { usePermission } from '@/hooks/usePermission'
import { submissionActions, useSubmissionDetail } from '@/hooks/useSubmissions'
import {
  NOTE_MAX, STATUS_LABEL, STATUS_TONE, kindScope, statusesForKind, type SubmissionScope,
} from '@/lib/form-constants'
import type { SubmissionAnswer } from '@/types/forms'
import { ACTIVITY_LABEL, SELECT_CLASS, formatAge, formatDateTime, timeAgo } from './submission-ui'

const HTTP_RE = /^https?:\/\//i

/** Values come from the public internet: links are only made for http(s), tel and mailto-safe values. */
function AnswerValue({ a }: { a: SubmissionAnswer }) {
  if (a.type === 'url' && HTTP_RE.test(a.value)) {
    return (
      <a href={a.value} target="_blank" rel="noopener noreferrer" className="break-all text-[#1F6F5F] hover:underline">
        {a.value}
      </a>
    )
  }
  if (a.type === 'email' && /^[^\s@]+@[^\s@]+$/.test(a.value)) {
    return <a href={`mailto:${a.value}`} className="break-all text-[#1F6F5F] hover:underline">{a.value}</a>
  }
  if (a.type === 'tel' && /^[+()\d\s-]+$/.test(a.value)) {
    return <a href={`tel:${a.value.replace(/[^\d+]/g, '')}`} className="text-[#1F6F5F] hover:underline">{a.value}</a>
  }
  return <p className="whitespace-pre-wrap break-words text-sm text-gray-800">{a.value}</p>
}

export default function SubmissionDetailView({ scope, submissionId }: { scope: SubmissionScope; submissionId: string }) {
  const { submission, isLoading, error, mutate } = useSubmissionDetail(submissionId)
  const { mutate: globalMutate } = useSWRConfig()
  const canManage = usePermission(`${scope}:manage`)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  function refreshAll() {
    mutate()
    globalMutate((key) => typeof key === 'string' && key.startsWith('/api/admin/submissions'))
  }

  async function patch(p: { status?: string; isArchived?: boolean }, ok: string) {
    setBusy(true)
    try {
      await submissionActions.update(submissionId, p)
      toast.success(ok)
      refreshAll()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function addNote() {
    if (!note.trim()) return
    setBusy(true)
    try {
      await submissionActions.addNote(submissionId, note.trim())
      setNote('')
      toast.success('Note added')
      refreshAll()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const back = (
    <Link href={`/${scope}`} className="mb-4 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
      <ArrowLeft size={16} /> Back to {scope === 'careers' ? 'Careers' : 'Support Inbox'}
    </Link>
  )

  if (error) {
    return (
      <div>
        {back}
        <div className="rounded-lg border border-gray-200 bg-white py-10 text-center text-sm text-gray-500">
          Couldn&apos;t load this item ({(error as Error).message}).{' '}
          <button onClick={() => mutate()} className="text-[#1F6F5F] hover:underline">Retry</button>
        </div>
      </div>
    )
  }
  if (isLoading || !submission) {
    return (
      <div>
        {back}
        <div className="h-64 animate-pulse rounded-lg bg-gray-100" />
      </div>
    )
  }
  if (kindScope(submission.formKind) !== scope) {
    return (
      <div>
        {back}
        <div className="rounded-lg border border-gray-200 bg-white py-10 text-center text-sm text-gray-500">
          This item belongs to{' '}
          <Link className="text-[#1F6F5F] hover:underline" href={`/${kindScope(submission.formKind)}/${submission.id}`}>
            the other inbox
          </Link>.
        </div>
      </div>
    )
  }

  const s = submission
  const mailto = s.submitterEmail
    ? `mailto:${s.submitterEmail}?subject=${encodeURIComponent(s.subject ? `Re: ${s.subject}` : `Re: ${s.formTitle}`)}`
    : null

  return (
    <div>
      {back}

      <Card className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-gray-900">{s.submitterName ?? 'Unknown sender'}</h1>
              <Badge tone={STATUS_TONE[s.status]}>{STATUS_LABEL[s.status]}</Badge>
              {s.isArchived && <Badge tone="neutral">Archived</Badge>}
            </div>
            <p className="mt-1 text-sm text-gray-500">
              {s.formTitle}
              {s.category && ` · ${s.category}`} · {formatDateTime(s.createdAt)} ({formatAge(s.createdAt)} ago)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mailto && (
              <a
                href={mailto}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <Mail size={14} /> Reply by email
              </a>
            )}
            {canManage && (
              <>
                <select
                  aria-label="Status"
                  className={SELECT_CLASS}
                  value={s.status}
                  disabled={busy}
                  onChange={(e) => patch({ status: e.target.value }, 'Status updated')}
                >
                  {statusesForKind(s.formKind).map((st) => (
                    <option key={st} value={st}>{STATUS_LABEL[st]}</option>
                  ))}
                </select>
                <Button
                  variant="secondary"
                  loading={busy}
                  onClick={() => patch({ isArchived: !s.isArchived }, s.isArchived ? 'Restored' : 'Archived')}
                >
                  {s.isArchived ? 'Restore' : 'Archive'}
                </Button>
              </>
            )}
          </div>
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
              {scope === 'careers' ? 'Application' : 'Message'}
            </h2>
            <dl className="flex flex-col divide-y divide-gray-100">
              {s.answers.map((a) => (
                <div key={a.name} className="py-3">
                  <dt className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-400">{a.label}</dt>
                  <dd><AnswerValue a={a} /></dd>
                </div>
              ))}
              {s.answers.length === 0 && <p className="py-2 text-sm text-gray-500">No answers were stored.</p>}
            </dl>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Sender</h2>
            <dl className="flex flex-col gap-1.5 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-gray-500">Name</dt><dd className="text-right text-gray-900">{s.submitterName ?? '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-gray-500">Email</dt><dd className="break-all text-right text-gray-900">{s.submitterEmail ?? '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-gray-500">Phone</dt><dd className="text-right text-gray-900">{s.submitterPhone ?? '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-gray-500">IP</dt><dd className="font-mono text-xs text-gray-600">{s.ipAddress ?? '—'}</dd></div>
            </dl>
            {s.statusChangedAt && (
              <p className="mt-3 text-[11px] text-gray-400">Status last changed {timeAgo(s.statusChangedAt)}.</p>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-gray-500">Internal notes</h2>
            <p className="mb-3 text-xs text-gray-400">Only admins can see these.</p>
            {canManage && (
              <div className="mb-4">
                <textarea
                  className="h-20 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1F6F5F]"
                  value={note}
                  maxLength={NOTE_MAX}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Called the customer, waiting for photos."
                />
                <div className="mt-2 flex justify-end">
                  <Button size="sm" loading={busy} disabled={!note.trim()} onClick={addNote}>Add note</Button>
                </div>
              </div>
            )}
            {s.notes.length === 0 ? (
              <p className="text-sm text-gray-500">No notes yet.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {s.notes.map((n) => (
                  <li key={n.id} className="rounded-md bg-gray-50 px-3 py-2">
                    <p className="whitespace-pre-wrap break-words text-sm text-gray-800">{n.note}</p>
                    <p className="mt-1 text-[11px] text-gray-400">{n.adminEmail} · {formatDateTime(n.createdAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Audit trail</h2>
            {s.activity.length === 0 ? (
              <p className="text-sm text-gray-500">No admin activity yet.</p>
            ) : (
              <ul className="flex max-h-60 flex-col gap-2 overflow-y-auto pr-1">
                {s.activity.map((a) => (
                  <li key={a.id} className="text-xs text-gray-600">
                    <span className="font-medium text-gray-800">{a.adminEmail ?? 'System'}</span>{' '}
                    {ACTIVITY_LABEL[a.action] ?? a.action}
                    <span className="ml-1 text-gray-400">{timeAgo(a.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}