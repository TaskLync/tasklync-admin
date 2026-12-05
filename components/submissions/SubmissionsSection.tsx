// components/submissions/SubmissionsSection.tsx
'use client'

import { useRouter } from 'next/navigation'
import { Download } from 'lucide-react'
import DataTable, { type DataTableColumn } from '@/components/shared/DataTable'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { cn } from '@/lib/cn'
import { usePermission } from '@/hooks/usePermission'
import {
  OPEN_STATUSES, STATUS_LABEL, STATUS_TONE, statusesForScope, type SubmissionScope,
} from '@/lib/form-constants'
import {
  submissionQuery, useSubmissionCounts, useSubmissionFilters, useSubmissionList,
} from '@/hooks/useSubmissions'
import type { SubmissionListItem } from '@/types/forms'
import { Field, Pager, SELECT_CLASS, ageTone, formatAge, formatDateTime } from './submission-ui'

const COPY: Record<SubmissionScope, { empty: string; hint: string }> = {
  support: {
    empty: 'Nothing in this view. New messages from the website appear here automatically.',
    hint: 'Every support and enquiry form on the website lands here. Rows turn amber after 48 hours while still open.',
  },
  careers: {
    empty: 'No applications in this view.',
    hint: 'Applications from every careers form. Candidate details are personal data: only open them when you need to.',
  },
}

export default function SubmissionsSection({ scope }: { scope: SubmissionScope }) {
  const router = useRouter()
  const { filters, update, reset } = useSubmissionFilters()
  const { submissions, isLoading, error, mutate } = useSubmissionList(scope, filters)
  const { counts } = useSubmissionCounts(scope)
  const canExport = usePermission(`${scope}:export`)

  const statuses = statusesForScope(scope)
  const activeTab = filters.archived === 'only' ? 'archived' : filters.status

  const tabs: { key: string; label: string; count: number | undefined; patch: Partial<typeof filters> }[] = [
    { key: 'open', label: 'Unresolved', count: counts?.open, patch: { status: 'open', archived: 'exclude' } },
    ...statuses.map((s) => ({
      key: s, label: STATUS_LABEL[s], count: counts?.byStatus[s] ?? 0,
      patch: { status: s, archived: 'exclude' as const },
    })),
    { key: 'all', label: 'All', count: counts?.total, patch: { status: 'all', archived: 'exclude' } },
    { key: 'archived', label: 'Archived', count: counts?.archived, patch: { status: 'all', archived: 'only' } },
  ]

  const open = OPEN_STATUSES[scope]
  const columns: DataTableColumn<SubmissionListItem>[] = [
    {
      key: 'date', header: 'Submitted',
      render: (s) => (
        <div className="leading-tight">
          <span>{formatDateTime(s.createdAt)}</span>
          {open.includes(s.status) && (
            <span className="mt-0.5 block">
              <Badge tone={ageTone(s.createdAt)}>{formatAge(s.createdAt)} ago</Badge>
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'from', header: 'From',
      render: (s) => (
        <div className="leading-tight">
          <span className="font-medium text-gray-900">{s.submitterName ?? 'Unknown'}</span>
          <span className="block text-[11px] text-gray-400">{s.submitterEmail ?? s.submitterPhone ?? '—'}</span>
        </div>
      ),
    },
    {
      key: 'about', header: scope === 'careers' ? 'Interest' : 'Subject',
      render: (s) => (
        <div className="max-w-[320px] leading-tight">
          <span className="block truncate text-gray-800">{s.subject ?? s.category ?? s.preview ?? '—'}</span>
          {s.subject && s.preview && <span className="block truncate text-[11px] text-gray-400">{s.preview}</span>}
        </div>
      ),
    },
    { key: 'form', header: 'Form', render: (s) => s.formTitle },
    { key: 'category', header: 'Category', render: (s) => s.category ?? '—' },
    { key: 'status', header: 'Status', render: (s) => <Badge tone={STATUS_TONE[s.status]}>{STATUS_LABEL[s.status]}</Badge> },
  ]

  const exportHref = `/api/admin/submissions/export?${submissionQuery(scope, filters)}`

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-xs text-gray-500">{COPY[scope].hint}</p>
        {canExport && (
          <a
            href={exportHref}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <Download size={14} /> Export CSV
          </a>
        )}
      </div>

      {counts && counts.overdue > 0 && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {counts.overdue} unresolved item{counts.overdue > 1 ? 's are' : ' is'} older than 48 hours.
        </div>
      )}

      <div className="flex flex-wrap gap-1 border-b border-gray-200">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => update(t.patch)}
            className={cn(
              'flex items-center gap-2 border-b-2 px-3 py-2 text-sm transition-colors duration-150',
              activeTab === t.key
                ? 'border-[#1F6F5F] font-medium text-[#1F6F5F]'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            )}
          >
            {t.label}
            <span className="rounded-full bg-gray-100 px-1.5 text-xs text-gray-600">
              {t.count === undefined ? '–' : t.count.toLocaleString('en-PK')}
            </span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3">
        <div className="min-w-[240px] flex-1">
          <label className="mb-1 block text-xs font-medium text-gray-700">Search</label>
          <Input
            placeholder="Name, email, subject or anything they wrote"
            value={filters.search}
            onChange={(e) => update({ search: e.target.value })}
          />
        </div>
        <Field label="Form">
          <select className={SELECT_CLASS} value={filters.formId} onChange={(e) => update({ formId: e.target.value })}>
            <option value="all">All forms</option>
            {(counts?.forms ?? []).map((f) => (
              <option key={f.id} value={f.id}>{f.title}</option>
            ))}
          </select>
        </Field>
        <Field label="Category">
          <select className={SELECT_CLASS} value={filters.category} onChange={(e) => update({ category: e.target.value })}>
            <option value="all">All categories</option>
            {(counts?.categories ?? []).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="From">
          <Input type="date" value={filters.dateFrom ?? ''} onChange={(e) => update({ dateFrom: e.target.value || null })} />
        </Field>
        <Field label="To">
          <Input type="date" value={filters.dateTo ?? ''} onChange={(e) => update({ dateTo: e.target.value || null })} />
        </Field>
        <button onClick={reset} className="h-9 px-3 text-sm text-gray-500 hover:text-gray-700">
          Clear filters
        </button>
      </div>

      <DataTable
        columns={columns}
        rows={submissions?.data ?? []}
        rowKey={(s) => s.id}
        isLoading={isLoading}
        error={error}
        onRetry={() => mutate()}
        emptyMessage={COPY[scope].empty}
        onRowClick={(s) => router.push(`/${scope}/${s.id}`)}
        rowClassName={(s) =>
          open.includes(s.status) && ageTone(s.createdAt) === 'danger'
            ? 'bg-red-50! even:bg-red-50! hover:bg-red-100!'
            : open.includes(s.status) && ageTone(s.createdAt) === 'warning'
              ? 'bg-amber-50! even:bg-amber-50! hover:bg-amber-100!'
              : ''
        }
      />

      {submissions && (
        <Pager page={filters.page} pageSize={filters.pageSize} total={submissions.total} onPage={(page) => update({ page })} />
      )}
    </div>
  )
}