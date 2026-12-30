// hooks/useAttention.ts
'use client'

import { useCallback, useMemo } from 'react'
import useSWR, { useSWRConfig } from 'swr'
import { fetcher } from '@/lib/swr-fetcher'
import { useAdminSession } from '@/hooks/useAdminSession'
import { ATTENTION_POLL_MS, navBadges } from '@/lib/attention-constants'
import type { AttentionSummary, ReadRequest } from '@/types/attention'

const KEY = '/api/admin/attention'

/** One shared request for Sidebar, Header and AttentionSync (SWR dedupes by key). */
export function useAttention() {
  const { admin } = useAdminSession()
  const { mutate } = useSWRConfig()
  const { data, error, isLoading } = useSWR<AttentionSummary>(admin ? KEY : null, fetcher, {
    refreshInterval: ATTENTION_POLL_MS, // SWR pauses polling while the tab is hidden or offline
    revalidateOnFocus: true,
    dedupingInterval: 5_000,
    keepPreviousData: true,
  })

  const badges = useMemo(() => navBadges(data?.sources ?? []), [data])

  const refresh = useCallback(async () => {
    try {
      await mutate(KEY, fetcher(`${KEY}?fresh=1`), { revalidate: false })
    } catch {
      /* the next poll retries */
    }
  }, [mutate])

  const markRead = useCallback(
    async (request: ReadRequest) => {
      const res = await fetch(`${KEY}/read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Could not mark as read')
      await mutate(KEY, json, { revalidate: false })
    },
    [mutate]
  )

  return { summary: data, badges, error, isLoading, refresh, markRead }
}