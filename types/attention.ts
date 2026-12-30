// types/attention.ts
import type { AttentionSeverity, AttentionSource } from '@/lib/attention-constants'

/** One actionable record, derived from a source table. */
export interface AttentionItem {
  id: string
  /** ISO time the item started needing attention (or got a new event, e.g. a new report) */
  eventAt: string
  severity: AttentionSeverity
}

export interface SourceSnapshot {
  /** newest first, capped at SNAPSHOT_LIMIT */
  items: AttentionItem[]
  /** all matching records, not capped */
  total: number
  criticalTotal: number
}

export type AttentionSnapshot = Partial<Record<AttentionSource, SourceSnapshot>>

export interface SourceSummary {
  source: AttentionSource
  pending: number
  critical: number
  unread: number
  /** highest severity among unread items */
  unreadSeverity: AttentionSeverity | null
  unreadIds: string[]
}

export interface AttentionSummary {
  generatedAt: string
  sources: SourceSummary[]
  /** sources that could not be loaded: never shown as "0" */
  unavailable: AttentionSource[]
}

export type ReadRequest =
  | { all: true; upTo?: string }
  | { source: AttentionSource; itemId?: string; upTo?: string }

export interface NavBadgeData {
  unread: number
  severity: AttentionSeverity | null
  pending: number
  critical: number
}