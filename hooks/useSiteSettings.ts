// hooks/useSiteSettings.ts
import useSWR from 'swr'
import { fetcher } from '@/lib/swr-fetcher'
import type { SiteSettings, SiteSettingsResponse } from '@/types/forms'

export function useSiteSettings() {
  const { data, error, isLoading, mutate } = useSWR<SiteSettingsResponse>('/api/admin/site-settings', fetcher, {
    revalidateOnFocus: false,
  })
  return { settings: data, isLoading, error, mutate }
}

export const siteSettingsActions = {
  async save(input: SiteSettings): Promise<SiteSettingsResponse> {
    const res = await fetch('/api/admin/site-settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(json.error || 'Could not save')
    return json
  },
}