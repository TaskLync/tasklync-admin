// components/website/WebsiteSettingsForm.tsx
'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { usePermission } from '@/hooks/usePermission'
import { siteSettingsActions, useSiteSettings } from '@/hooks/useSiteSettings'
import { ANDROID_HOSTS, IOS_HOSTS, normalizeStoreUrl } from '@/lib/form-schemas'
import type { AppLinkSetting, SiteSettings } from '@/types/forms'

function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${on ? 'bg-[#1F6F5F]' : 'bg-gray-300'}`}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : 'translate-x-0.5'}`} />
    </button>
  )
}

function AppCard({
  title, hint, value, onChange, disabled,
}: { title: string; hint: string; value: AppLinkSetting; onChange: (v: AppLinkSetting) => void; disabled: boolean }) {
  const androidBad = normalizeStoreUrl(value.android, ANDROID_HOSTS) === null
  const iosBad = normalizeStoreUrl(value.ios, IOS_HOSTS) === null
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
          <p className="mt-0.5 text-xs text-gray-500">{hint}</p>
        </div>
        <Toggle on={value.enabled} onChange={(enabled) => onChange({ ...value, enabled })} label={`${title} available`} disabled={disabled} />
      </div>
      <div className="mt-3 grid gap-3">
        <Input
          label="Google Play link"
          placeholder="https://play.google.com/store/apps/details?id=..."
          value={value.android}
          disabled={disabled}
          error={androidBad ? 'Must be a https://play.google.com link' : undefined}
          onChange={(e) => onChange({ ...value, android: e.target.value })}
        />
        <Input
          label="App Store link"
          placeholder="https://apps.apple.com/pk/app/..."
          value={value.ios}
          disabled={disabled}
          error={iosBad ? 'Must be a https://apps.apple.com (or TestFlight) link' : undefined}
          onChange={(e) => onChange({ ...value, ios: e.target.value })}
        />
      </div>
      <p className="mt-2 text-xs text-gray-400">
        Leave a store empty if the app is not published there. The website shows &ldquo;Coming soon&rdquo; for empty links or when the switch is off.
      </p>
    </Card>
  )
}

export default function WebsiteSettingsForm() {
  const { settings, isLoading, error, mutate } = useSiteSettings()
  const canEdit = usePermission('site:edit')
  const [form, setForm] = useState<SiteSettings | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (settings) setForm({ appLinks: settings.appLinks, launchMessaging: settings.launchMessaging })
  }, [settings])

  const dirty = useMemo(
    () => (settings && form ? JSON.stringify({ appLinks: settings.appLinks, launchMessaging: settings.launchMessaging }) !== JSON.stringify(form) : false),
    [settings, form]
  )

  if (error) {
    return (
      <p className="text-sm text-gray-500">
        Couldn&apos;t load website settings.{' '}
        <button onClick={() => mutate()} className="text-[#1F6F5F] hover:underline">Retry</button>
      </p>
    )
  }
  if (isLoading || !form) return <div className="h-64 animate-pulse rounded-lg bg-gray-100" />

  const set = (patch: Partial<SiteSettings>) => setForm({ ...form, ...patch })
  const lm = form.launchMessaging
  const setLm = (patch: Partial<typeof lm>) => set({ launchMessaging: { ...lm, ...patch } })

  async function save() {
    if (!form) return
    setSaving(true)
    try {
      await siteSettingsActions.save(form)
      toast.success('Saved. The website shows this within about a minute.')
      await mutate()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {!canEdit && (
        <p className="rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-600">
          You can view these settings. Only a Super Admin can change them.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <AppCard
          title="Customer app"
          hint="Download buttons for customers (homepage, /download, blog, footer)."
          value={form.appLinks.customerApp}
          disabled={!canEdit}
          onChange={(customerApp) => set({ appLinks: { ...form.appLinks, customerApp } })}
        />
        <AppCard
          title="Worker app"
          hint="Download buttons for professionals (For Professionals page, /download)."
          value={form.appLinks.workerApp}
          disabled={!canEdit}
          onChange={(workerApp) => set({ appLinks: { ...form.appLinks, workerApp } })}
        />
      </div>

      <Card className="p-4">
        <h3 className="text-sm font-semibold text-gray-900">Launch messaging</h3>
        <p className="mt-0.5 text-xs text-gray-500">
          Keep it honest: availability depends on location, category and time while professionals are onboarded gradually. Never promise every service everywhere.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Input label="City" value={lm.city} maxLength={60} disabled={!canEdit} onChange={(e) => setLm({ city: e.target.value })} />
          <Input label="Headline" value={lm.headline} maxLength={120} disabled={!canEdit} onChange={(e) => setLm({ headline: e.target.value })} />
          <div className="sm:col-span-2">
            <Input label="Sub headline" value={lm.subheadline} maxLength={300} disabled={!canEdit} onChange={(e) => setLm({ subheadline: e.target.value })} />
          </div>
          <label className="block text-xs font-medium text-gray-700 sm:col-span-2">
            Availability note
            <textarea
              className="mt-1 h-16 w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-[#1F6F5F] disabled:bg-gray-50"
              maxLength={400} value={lm.availabilityNote} disabled={!canEdit}
              onChange={(e) => setLm({ availabilityNote: e.target.value })}
            />
          </label>
          <label className="block text-xs font-medium text-gray-700 sm:col-span-2">
            When no professionals are available
            <textarea
              className="mt-1 h-16 w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-[#1F6F5F] disabled:bg-gray-50"
              maxLength={400} value={lm.unavailableNote} disabled={!canEdit}
              onChange={(e) => setLm({ unavailableNote: e.target.value })}
            />
          </label>
        </div>
      </Card>

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-gray-400">
          {settings?.updatedAt ? `Last saved ${new Date(settings.updatedAt).toLocaleString('en-GB')}.` : 'Using defaults until first save.'}
          {' '}Preview on{' '}
          <a href="https://tasklync.pk/download" target="_blank" rel="noopener noreferrer" className="text-[#1F6F5F] hover:underline">tasklync.pk/download</a>.
        </p>
        {canEdit && (
          <Button loading={saving} disabled={!dirty} onClick={save}>Save changes</Button>
        )}
      </div>
    </div>
  )
}