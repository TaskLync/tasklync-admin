// app/api/admin/site-settings/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requirePermission } from '@/lib/rbac-guard'
import { logAdminAction, getClientIp } from '@/lib/audit'
import { withTx } from '@/lib/bookings-api'
import { DEFAULT_SITE_SETTINGS } from '@/lib/form-constants'
import {
  ANDROID_HOSTS, IOS_HOSTS, normalizeStoreUrl, siteSettingsSchema,
} from '@/lib/form-schemas'
import { formsErrorResponse, zodResponse } from '@/lib/forms-api'
import type { AppLinkSetting, SiteSettings, SiteSettingsResponse } from '@/types/forms'

export const dynamic = 'force-dynamic'

const KEYS = ['app_links', 'launch_messaging'] as const

function str(v: unknown, fallback: string) {
  return typeof v === 'string' && v.trim() ? v : fallback
}

function app(raw: unknown): AppLinkSetting {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    enabled: r.enabled === true,
    android: typeof r.android === 'string' ? r.android : '',
    ios: typeof r.ios === 'string' ? r.ios : '',
  }
}

async function load(): Promise<SiteSettingsResponse> {
  const { rows } = await db.query(`SELECT key, value, updated_at FROM site_settings WHERE key = ANY($1::text[])`, [KEYS])
  const byKey = new Map(rows.map((r) => [r.key as string, r]))
  const links = (byKey.get('app_links')?.value ?? {}) as Record<string, unknown>
  const launch = (byKey.get('launch_messaging')?.value ?? {}) as Record<string, unknown>
  const d = DEFAULT_SITE_SETTINGS.launchMessaging
  const updated = rows.map((r) => new Date(r.updated_at).getTime())

  return {
    appLinks: { customerApp: app(links.customerApp), workerApp: app(links.workerApp) },
    launchMessaging: {
      city: str(launch.city, d.city),
      headline: str(launch.headline, d.headline),
      subheadline: str(launch.subheadline, d.subheadline),
      availabilityNote: str(launch.availabilityNote, d.availabilityNote),
      unavailableNote: str(launch.unavailableNote, d.unavailableNote),
    },
    updatedAt: updated.length ? new Date(Math.max(...updated)).toISOString() : null,
  }
}

export async function GET() {
  const guard = await requirePermission('site:view')
  if (!guard.ok) return guard.response
  try {
    return NextResponse.json(await load())
  } catch (err) {
    return formsErrorResponse(err, '[GET site-settings]')
  }
}

export async function PUT(req: NextRequest) {
  const guard = await requirePermission('site:edit') // SUPER_ADMIN only
  if (!guard.ok) return guard.response

  const body = await req.json().catch(() => null)
  const parsed = siteSettingsSchema.safeParse(body)
  if (!parsed.success) return zodResponse(parsed.error)

  const norm = (a: AppLinkSetting): AppLinkSetting => ({
    enabled: a.enabled,
    android: normalizeStoreUrl(a.android, ANDROID_HOSTS) ?? '',
    ios: normalizeStoreUrl(a.ios, IOS_HOSTS) ?? '',
  })
  const next: SiteSettings = {
    appLinks: {
      customerApp: norm(parsed.data.appLinks.customerApp),
      workerApp: norm(parsed.data.appLinks.workerApp),
    },
    launchMessaging: parsed.data.launchMessaging,
  }

  try {
    const before = await load()
    const changed: string[] = []
    if (JSON.stringify(before.appLinks) !== JSON.stringify(next.appLinks)) changed.push('app_links')
    if (JSON.stringify(before.launchMessaging) !== JSON.stringify(next.launchMessaging)) changed.push('launch_messaging')

    if (changed.length === 0) return NextResponse.json(before)

    await withTx(async (client) => {
      const upsert = `INSERT INTO site_settings (key, value, updated_by, updated_at)
                      VALUES ($1, $2::jsonb, $3, now())
                      ON CONFLICT (key) DO UPDATE
                        SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`
      if (changed.includes('app_links')) {
        await client.query(upsert, ['app_links', JSON.stringify(next.appLinks), guard.admin.adminId])
      }
      if (changed.includes('launch_messaging')) {
        await client.query(upsert, ['launch_messaging', JSON.stringify(next.launchMessaging), guard.admin.adminId])
      }
    })

    await logAdminAction({
      adminId: guard.admin.adminId,
      adminEmail: guard.admin.adminEmail,
      action: 'site_settings.updated',
      resourceType: 'site_settings',
      resourceId: changed.join(','),
      oldValue: { appLinks: before.appLinks, launchMessaging: before.launchMessaging },
      newValue: next,
      notes: `Changed: ${changed.join(', ')}. The website shows this within about a minute.`,
      ip: getClientIp(req),
      userAgent: req.headers.get('user-agent') ?? undefined,
    })

    return NextResponse.json(await load())
  } catch (err) {
    return formsErrorResponse(err, '[PUT site-settings]')
  }
}