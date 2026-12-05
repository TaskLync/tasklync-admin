// hooks/useForms.ts
import useSWR from 'swr'
import { fetcher } from '@/lib/swr-fetcher'
import type { AdminFormDetail, AdminFormSummary } from '@/types/forms'

export function useForms() {
  const { data, error, isLoading, mutate } = useSWR<AdminFormSummary[]>('/api/admin/forms', fetcher, {
    refreshInterval: 60_000,
  })
  return { forms: data ?? [], isLoading, error, mutate }
}

export function useFormDetail(formId: string | null) {
  const { data, error, isLoading, mutate } = useSWR<AdminFormDetail>(
    formId ? `/api/admin/forms/${formId}` : null,
    fetcher,
    { revalidateOnFocus: false }
  )
  return { form: data, isLoading, error, mutate }
}

async function send(method: 'POST' | 'PUT' | 'PATCH', url: string, body: object) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || 'Action failed')
  return json
}

export const formActions = {
  create: (input: object) => send('POST', '/api/admin/forms', input) as Promise<{ id: string }>,
  update: (formId: string, input: object) => send('PUT', `/api/admin/forms/${formId}`, input),
  setActive: (formId: string, isActive: boolean) => send('PATCH', `/api/admin/forms/${formId}`, { isActive }),
}