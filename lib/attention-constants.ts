// lib/attention-constants.ts
// Shared by server routes AND client components. No server-only imports here.
import { hasPermission, type AdminRole } from '@/lib/auth/rbac'
import type {
  AttentionSnapshot,
  NavBadgeData,
  ReadRequest,
  SourceSnapshot,
  SourceSummary,
} from '@/types/attention'

export const ATTENTION_SOURCES = [
  'verification',
  'disputes',
  'bookings',
  'failed_payments',
  'failed_payouts',
  'refunds',
  'reviews',
  'support',
  'careers',
] as const
export type AttentionSource = (typeof ATTENTION_SOURCES)[number]

export type AttentionSeverity = 'info' | 'warning' | 'critical'

const RANK: Record<AttentionSeverity, number> = { info: 1, warning: 2, critical: 3 }

export function maxSeverity(
  a: AttentionSeverity | null,
  b: AttentionSeverity | null
): AttentionSeverity | null {
  if (!a) return b
  if (!b) return a
  return RANK[a] >= RANK[b] ? a : b
}

export interface SourceConfig {
  label: string
  /** sidebar item (lib/nav-config.ts) that carries the badge */
  href: string
  permission: string
  /** true: opening `${href}/<id>` marks that item read. false: opening `href` marks the whole source. */
  hasDetailPage: boolean
}

export const SOURCE_CONFIG: Record<AttentionSource, SourceConfig> = {
  verification: { label: 'Worker verification', href: '/workers/verification', permission: 'workers:verify', hasDetailPage: true },
  disputes: { label: 'Disputes', href: '/disputes', permission: 'disputes:view', hasDetailPage: true },
  bookings: { label: 'Bookings needing action', href: '/bookings', permission: 'bookings:view', hasDetailPage: true },
  failed_payments: { label: 'Failed payments', href: '/payments', permission: 'payments:view', hasDetailPage: false },
  failed_payouts: { label: 'Failed payouts', href: '/payments', permission: 'payments:view', hasDetailPage: false },
  refunds: { label: 'Failed or stuck refunds', href: '/payments', permission: 'payments:view', hasDetailPage: false },
  reviews: { label: 'Reported reviews', href: '/reviews', permission: 'reviews:view', hasDetailPage: true },
  support: { label: 'Support inbox', href: '/support', permission: 'support:view', hasDetailPage: true },
  careers: { label: 'New job applications', href: '/careers', permission: 'careers:view', hasDetailPage: true },
}

export const ATTENTION_POLL_MS = 15_000
export const SNAPSHOT_LIMIT = 500

export function sourcesForRole(role: AdminRole): AttentionSource[] {
  return ATTENTION_SOURCES.filter((s) => hasPermission(role, SOURCE_CONFIG[s].permission))
}

/** reads: item id -> newest event time (epoch ms) this admin has seen. */
export function summarizeSource(
  source: AttentionSource,
  snapshot: SourceSnapshot,
  reads: Map<string, number>
): SourceSummary {
  let severity: AttentionSeverity | null = null
  const unreadIds: string[] = []
  for (const item of snapshot.items) {
    const seen = reads.get(item.id)
    if (seen !== undefined && seen >= Date.parse(item.eventAt)) continue
    unreadIds.push(item.id)
    severity = maxSeverity(severity, item.severity)
  }
  return {
    source,
    pending: snapshot.total,
    critical: snapshot.criticalTotal,
    unread: unreadIds.length,
    unreadSeverity: severity,
    unreadIds,
  }
}

/** Sums the sources that share one sidebar item (Payments has three). */
export function navBadges(sources: SourceSummary[]): Record<string, NavBadgeData> {
  const out: Record<string, NavBadgeData> = {}
  for (const s of sources) {
    const href = SOURCE_CONFIG[s.source].href
    const b = (out[href] ??= { unread: 0, severity: null, pending: 0, critical: 0 })
    b.unread += s.unread
    b.pending += s.pending
    b.critical += s.critical
    b.severity = maxSeverity(b.severity, s.unreadSeverity)
  }
  return out
}

/** What should be marked read because the admin is looking at `pathname`. */
export function readTargets(pathname: string, sources: SourceSummary[]): ReadRequest[] {
  const targets: ReadRequest[] = []
  for (const s of sources) {
    const { href, hasDetailPage } = SOURCE_CONFIG[s.source]
    if (!s.unread) continue
    if (!hasDetailPage) {
      if (pathname === href) targets.push({ source: s.source })
      continue
    }
    if (!pathname.startsWith(href + '/')) continue
    const id = pathname.slice(href.length + 1)
    if (s.unreadIds.includes(id)) targets.push({ source: s.source, itemId: id })
  }
  return targets
}

export function parseReadRequest(body: unknown): ReadRequest | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  const upTo = typeof b.upTo === 'string' && !Number.isNaN(Date.parse(b.upTo)) ? b.upTo : undefined
  if (b.all === true) return { all: true, upTo }
  const source = ATTENTION_SOURCES.find((s) => s === b.source)
  if (!source) return null
  if (b.itemId === undefined) return { source, upTo }
  if (typeof b.itemId !== 'string' || !b.itemId || b.itemId.length > 60) return null
  return { source, itemId: b.itemId, upTo }
}

/** Which snapshot items a read request covers. */
export function itemsToMark(
  request: ReadRequest,
  allowed: AttentionSource[],
  snapshot: AttentionSnapshot
): { source: AttentionSource; itemId: string; eventAt: string }[] {
  const sources = 'all' in request ? allowed : allowed.filter((s) => s === request.source)
  const limit = request.upTo ? Date.parse(request.upTo) : Infinity
  const itemId = 'all' in request ? undefined : request.itemId

  return sources.flatMap((source) =>
    (snapshot[source]?.items ?? [])
      .filter((i) => (itemId ? i.id === itemId : Date.parse(i.eventAt) <= limit))
      .map((i) => ({ source, itemId: i.id, eventAt: i.eventAt }))
  )
}