// components/forms/FormsSection.tsx
'use client'

import Link from 'next/link'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/Badge'
import DataTable, { type DataTableColumn } from '@/components/shared/DataTable'
import { usePermission } from '@/hooks/usePermission'
import { formActions, useForms } from '@/hooks/useForms'
import { KIND_LABEL } from '@/lib/form-constants'
import type { AdminFormSummary } from '@/types/forms'

export default function FormsSection() {
  const { forms, isLoading, error, mutate } = useForms()
  const canManage = usePermission('forms:manage')
  const [busyId, setBusyId] = useState<string | null>(null)

  async function toggle(f: AdminFormSummary) {
    setBusyId(f.id)
    try {
      await formActions.setActive(f.id, !f.isActive)
      toast.success(f.isActive ? 'Form deactivated. It no longer accepts submissions.' : 'Form activated')
      await mutate()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  const columns: DataTableColumn<AdminFormSummary>[] = [
    {
      key: 'title', header: 'Form',
      render: (f) => (
        <div className="leading-tight">
          <Link href={`/forms/${f.id}`} className="font-medium text-gray-900 hover:text-[#1F6F5F] hover:underline">{f.title}</Link>
          <span className="block font-mono text-[11px] text-gray-400">{f.slug}</span>
        </div>
      ),
    },
    { key: 'kind', header: 'Type', render: (f) => <Badge tone="neutral">{KIND_LABEL[f.kind]}</Badge> },
    { key: 'fields', header: 'Fields', render: (f) => f.fieldCount },
    {
      key: 'subs', header: 'Submissions',
      render: (f) => (
        <span>
          {f.submissionCount.toLocaleString('en-PK')}
          {f.newCount > 0 && <span className="ml-1 text-xs text-[#1F6F5F]">({f.newCount} new)</span>}
        </span>
      ),
    },
    { key: 'notify', header: 'Email alert to', render: (f) => <span className="text-xs text-gray-500">{f.notifyEmail ?? 'hello@ (default)'}</span> },
    {
      key: 'active', header: 'Status',
      render: (f) => <Badge tone={f.isActive ? 'success' : 'neutral'}>{f.isActive ? 'Active' : 'Inactive'}</Badge>,
    },
    {
      key: 'actions', header: '', className: 'text-right',
      render: (f) => (
        <div className="flex justify-end gap-3 text-xs">
          <Link href={`/forms/${f.id}`} className="text-[#1F6F5F] hover:underline">{canManage ? 'Edit' : 'View'}</Link>
          {canManage && (
            <button disabled={busyId === f.id} onClick={() => toggle(f)} className="cursor-pointer text-gray-600 hover:underline disabled:opacity-50">
              {f.isActive ? 'Deactivate' : 'Activate'}
            </button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-xs text-gray-500">
          These forms drive the website: contact tabs, support, enquiries and the Careers page. Changes appear on the website within about a minute.
          Deactivating a form stops new submissions immediately; existing submissions are kept.
        </p>
        {canManage && (
          <Link href="/forms/new" className="inline-flex h-9 items-center rounded-md bg-[#1F6F5F] px-3 text-sm font-medium text-white hover:bg-[#195c4f]">
            New form
          </Link>
        )}
      </div>
      <DataTable
        columns={columns}
        rows={forms}
        rowKey={(f) => f.id}
        isLoading={isLoading}
        error={error}
        onRetry={() => mutate()}
        emptyMessage="No forms yet."
      />
    </div>
  )
}