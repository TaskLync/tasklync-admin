// lib/attention-api.ts  (server only)
// The ONLY definition of "what needs an admin". Sidebar, bell and read receipts all come from here.
import { db } from '@/lib/db'
import { redis } from '@/lib/redis'
import { QUEUE_BASE_CTE, TAB_SQL } from '@/lib/verification-api'
import { ACTIVE_SQL } from '@/lib/disputes-api'
import { SLA_AMBER_HOURS, SLA_RED_HOURS } from '@/lib/verification-constants'
import { DISPUTE_SLA_RED_HOURS, RESPONSE_WINDOW_HOURS } from '@/lib/dispute-constants'
import { OPEN_STATUSES, OVERDUE_HOURS, SCOPE_KINDS } from '@/lib/form-constants'
import { NEEDS_ASSIGNMENT } from '@/lib/booking-constants'
import {
  ATTENTION_SOURCES,
  SNAPSHOT_LIMIT,
  itemsToMark,
  sourcesForRole,
  summarizeSource,
  type AttentionSource,
} from '@/lib/attention-constants'
import type { AttentionSnapshot, AttentionSummary, ReadRequest, SourceSnapshot } from '@/types/attention'
import type { AdminRole } from '@/types/auth'

const CACHE_KEY = 'admin:attention:v1'
const CACHE_TTL_SECONDS = 10
/** The pool has 10 connections; never take more than this for one snapshot. */
const CONCURRENCY = 3

// Only code constants are interpolated below, never request input.
const list = (values: readonly string[]) => values.map((v) => `'${v}'`).join(', ')
const olderThan = (column: string, hours: number) => `${column} < now() - interval '${hours} hours'`

const JOB_END_SQL = `COALESCE(b.scheduled_end_at, b.scheduled_at + b.duration_hours * interval '1 hour')`

/** Every query returns: item_id text, event_at timestamptz, severity 'info' | 'warning' | 'critical'. */
export const SOURCE_SQL: Record<AttentionSource, () => string> = {
  verification: () => `
    ${QUEUE_BASE_CTE}
    SELECT id::text AS item_id, submitted_at AS event_at,
           CASE WHEN ${olderThan('submitted_at', SLA_RED_HOURS)} THEN 'critical'
                WHEN ${olderThan('submitted_at', SLA_AMBER_HOURS)} THEN 'warning'
                ELSE 'info' END AS severity
      FROM q
     WHERE (${TAB_SQL.pending}) OR (${TAB_SQL.resubmitted})`,

  // GREATEST ignores NULL, so an escalation makes the dispute unread again.
  disputes: () => `
    SELECT d.id::text AS item_id, GREATEST(d.created_at, d.escalated_at) AS event_at,
           CASE WHEN d.is_escalated OR ${olderThan('d.created_at', DISPUTE_SLA_RED_HOURS)} THEN 'critical'
                WHEN ${olderThan('d.created_at', RESPONSE_WINDOW_HOURS)} THEN 'warning'
                ELSE 'info' END AS severity
      FROM disputes d
     WHERE ${ACTIVE_SQL}`,

  // Same three problems the dashboard reports: no worker, missed response deadline, overrunning job.
  bookings: () => `
    SELECT b.id::text AS item_id,
           COALESCE((SELECT max(h.changed_at) FROM booking_status_history h
                      WHERE h.booking_id = b.id AND h.to_status = b.status::text), b.updated_at) AS event_at,
           'critical' AS severity
      FROM bookings b
     WHERE b.status::text IN (${list(NEEDS_ASSIGNMENT)})
    UNION ALL
    SELECT b.id::text, b.expires_at, 'warning'
      FROM bookings b
     WHERE b.status::text = 'PENDING' AND b.expires_at < now()
    UNION ALL
    SELECT b.id::text, ${JOB_END_SQL} + interval '6 hours', 'warning'
      FROM bookings b
     WHERE b.status::text = 'IN_PROGRESS' AND ${JOB_END_SQL} < now() - interval '6 hours'`,

  failed_payments: () => `
    SELECT p.id::text AS item_id, p.created_at AS event_at, 'critical' AS severity
      FROM payments p
     WHERE p.status::text = 'FAILED'`,

  failed_payouts: () => `
    SELECT po.id::text AS item_id, po.initiated_at AS event_at, 'critical' AS severity
      FROM worker_payouts po
     WHERE po.status::text = 'FAILED'`,

  // ':failed' makes a stuck refund that later fails show up as new again.
  refunds: () => `
    SELECT r.id::text || ':failed' AS item_id, r.initiated_at AS event_at, 'critical' AS severity
      FROM refunds r
     WHERE r.status::text = 'FAILED'
    UNION ALL
    SELECT r.id::text, r.created_at + interval '24 hours', 'warning'
      FROM refunds r
     WHERE r.status::text IN ('PENDING', 'PROCESSING') AND ${olderThan('r.created_at', 24)}`,

  // A new report on the same review makes it unread again.
  reviews: () => `
    SELECT r.id::text AS item_id, max(rr.created_at) AS event_at,
           CASE WHEN r.moderation_status::text = 'AUTO_HIDDEN' THEN 'warning' ELSE 'info' END AS severity
      FROM review_reports rr
      JOIN reviews r ON r.id = rr.review_id
     WHERE rr.resolved_at IS NULL
     GROUP BY r.id, r.moderation_status`,

  support: () => `
    SELECT s.id::text AS item_id, s.created_at AS event_at,
           CASE WHEN ${olderThan('s.created_at', OVERDUE_HOURS)} THEN 'warning' ELSE 'info' END AS severity
      FROM form_submissions s
      JOIN forms f ON f.id = s.form_id
     WHERE NOT s.is_archived
       AND f.kind IN (${list(SCOPE_KINDS.support)})
       AND s.status IN (${list(OPEN_STATUSES.support)})`,

  careers: () => `
    SELECT s.id::text AS item_id, s.created_at AS event_at, 'info' AS severity
      FROM form_submissions s
      JOIN forms f ON f.id = s.form_id
     WHERE NOT s.is_archived
       AND f.kind IN (${list(SCOPE_KINDS.careers)})
       AND s.status = 'new'`,
}

async function loadSource(source: AttentionSource): Promise<SourceSnapshot> {
  const { rows } = await db.query(
    `SELECT item_id, event_at, severity,
            (count(*) OVER ())::int AS total,
            (count(*) FILTER (WHERE severity = 'critical') OVER ())::int AS critical_total
       FROM (${SOURCE_SQL[source]()}) s
      ORDER BY event_at DESC NULLS LAST
      LIMIT ${SNAPSHOT_LIMIT}`
  )
  return {
    items: rows.map((r) => ({
      id: r.item_id,
      eventAt: new Date(r.event_at ?? 0).toISOString(),
      severity: r.severity,
    })),
    total: rows[0]?.total ?? 0,
    criticalTotal: rows[0]?.critical_total ?? 0,
  }
}

async function buildSnapshot(): Promise<AttentionSnapshot> {
  const snapshot: AttentionSnapshot = {}
  for (let i = 0; i < ATTENTION_SOURCES.length; i += CONCURRENCY) {
    await Promise.all(
      ATTENTION_SOURCES.slice(i, i + CONCURRENCY).map(async (source) => {
        try {
          snapshot[source] = await loadSource(source)
        } catch (err) {
          // One broken source (e.g. a missing table) must not hide the others.
          console.error('[attention] source failed:', source, err instanceof Error ? err.message : err)
        }
      })
    )
  }
  return snapshot
}

let inFlight: Promise<AttentionSnapshot> | null = null

/** Shared by all admins and cached briefly, so polling cost does not grow with the number of tabs. */
export async function getSnapshot(fresh = false): Promise<AttentionSnapshot> {
  if (!fresh) {
    try {
      const cached = await redis.get(CACHE_KEY)
      if (cached) return JSON.parse(cached) as AttentionSnapshot
    } catch (err) {
      console.warn('[attention] cache read failed', err instanceof Error ? err.message : err)
    }
    if (inFlight) return inFlight
  }

  const run = buildSnapshot()
    .then(async (snapshot) => {
      try {
        await redis.set(CACHE_KEY, JSON.stringify(snapshot), 'EX', CACHE_TTL_SECONDS)
      } catch (err) {
        console.warn('[attention] cache write failed', err instanceof Error ? err.message : err)
      }
      return snapshot
    })
    .finally(() => {
      if (inFlight === run) inFlight = null
    })
  inFlight = run
  return run
}

async function getReads(adminId: string) {
  const { rows } = await db.query(
    'SELECT source, item_id, event_at FROM admin_attention_reads WHERE admin_id = $1',
    [adminId]
  )
  const reads = new Map<string, Map<string, number>>()
  for (const r of rows) {
    if (!reads.has(r.source)) reads.set(r.source, new Map())
    reads.get(r.source)!.set(r.item_id, new Date(r.event_at).getTime())
  }
  return reads
}

export async function getSummary(
  admin: { adminId: string; role: AdminRole },
  snapshot: AttentionSnapshot
): Promise<AttentionSummary> {
  const reads = await getReads(admin.adminId)
  const summary: AttentionSummary = {
    generatedAt: new Date().toISOString(),
    sources: [],
    unavailable: [],
  }
  for (const source of sourcesForRole(admin.role)) {
    const data = snapshot[source]
    if (data) summary.sources.push(summarizeSource(source, data, reads.get(source) ?? new Map()))
    else summary.unavailable.push(source)
  }
  return summary
}

export async function markRead(
  admin: { adminId: string; role: AdminRole },
  request: ReadRequest,
  snapshot: AttentionSnapshot
): Promise<void> {
  const allowed = sourcesForRole(admin.role)
  const items = itemsToMark(request, allowed, snapshot)

  if (items.length) {
    await db.query(
      `INSERT INTO admin_attention_reads (admin_id, source, item_id, event_at)
       SELECT $1::uuid, x.source, x.item_id, x.event_at
         FROM unnest($2::text[], $3::text[], $4::timestamptz[]) AS x(source, item_id, event_at)
       ON CONFLICT (admin_id, source, item_id)
       DO UPDATE SET event_at = GREATEST(admin_attention_reads.event_at, EXCLUDED.event_at), read_at = now()`,
      [admin.adminId, items.map((i) => i.source), items.map((i) => i.itemId), items.map((i) => i.eventAt)]
    )
  }

  // Housekeeping on "mark all": drop receipts of items that are resolved.
  if ('all' in request) {
    for (const source of allowed) {
      const data = snapshot[source]
      if (!data || data.total > data.items.length) continue // unknown or truncated: keep
      await db.query(
        `DELETE FROM admin_attention_reads
          WHERE admin_id = $1 AND source = $2 AND NOT (item_id = ANY($3::text[]))`,
        [admin.adminId, source, data.items.map((i) => i.id)]
      )
    }
  }
}

export function attentionError(err: unknown, tag: string): { error: string; status: number } {
  console.error(tag, err)
  if ((err as { code?: string } | null)?.code === '42P01') {
    return { error: 'Run migration 021_admin_attention.sql', status: 503 }
  }
  return { error: 'Failed to load attention items', status: 500 }
}