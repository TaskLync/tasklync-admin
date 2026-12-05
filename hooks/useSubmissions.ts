// hooks/useSubmissions.ts
import useSWR from 'swr'
import { useState } from 'react'
import { fetcher } from '@/lib/swr-fetcher'
import type { SubmissionScope } from '@/lib/form-constants'
import type {
  SubmissionCounts, SubmissionDetail, SubmissionFilters, SubmissionListResponse, SubmissionNote,
} from '@/types/forms'

export const DEFAULT_SUBMISSION_FILTERS: SubmissionFilters = {
  status: 'open',
  archived: 'exclude',
  search: '',
  formId: 'all',
  category: 'all',
  dateFrom: null,
  dateTo: null,
  page: 1,
  pageSize: 25,
}

export function submissionQuery(scope: SubmissionScope, filters: SubmissionFilters): string {
  const qs = new URLSearchParams({ scope })
  for (const [k, v] of Object.entries(filters)) {
    if (v === null || v === undefined || v === '' || v === 'all') continue
    qs.set(k, String(v))
  }
  return qs.toString()
}

export function useSubmissionFilters() {
  const [filters, setFilters] = useState<SubmissionFilters>(DEFAULT_SUBMISSION_FILTERS)

  function update(patch: Partial<SubmissionFilters>) {
    const resetsPage = Object.keys(patch).some((k) => k !== 'page')
    setFilters((prev) => ({ ...prev, ...patch, page: resetsPage ? 1 : (patch.page ?? prev.page) }))
  }
  function reset() {
    setFilters(DEFAULT_SUBMISSION_FILTERS)
  }
  return { filters, update, reset }
}

export function useSubmissionList(scope: SubmissionScope, filters: SubmissionFilters) {
  const { data, error, isLoading, mutate } = useSWR<SubmissionListResponse>(
    `/api/admin/submissions?${submissionQuery(scope, filters)}`,
    fetcher,
    { keepPreviousData: true, refreshInterval: 30_000 }
  )
  return { submissions: data, isLoading, error, mutate }
}

export function useSubmissionCounts(scope: SubmissionScope) {
  const { data, error, mutate } = useSWR<SubmissionCounts>(`/api/admin/submissions/counts?scope=${scope}`, fetcher, {
    refreshInterval: 30_000,
  })
  return { counts: data, error, mutate }
}

export function useSubmissionDetail(submissionId: string) {
  const { data, error, isLoading, mutate } = useSWR<SubmissionDetail>(
    submissionId ? `/api/admin/submissions/${submissionId}` : null,
    fetcher,
    { refreshInterval: 30_000 }
  )
  return { submission: data, isLoading, error, mutate }
}

async function send(method: 'PATCH' | 'POST', url: string, body: object) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || 'Action failed')
  return json
}

export const submissionActions = {
  update: (id: string, patch: { status?: string; isArchived?: boolean }) =>
    send('PATCH', `/api/admin/submissions/${id}`, patch),
  addNote: (id: string, note: string) =>
    send('POST', `/api/admin/submissions/${id}/notes`, { note }) as Promise<SubmissionNote>,
}