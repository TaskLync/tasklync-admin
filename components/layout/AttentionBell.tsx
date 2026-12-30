// components/layout/AttentionBell.tsx
'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Bell } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useAttention } from '@/hooks/useAttention'
import { SOURCE_CONFIG, maxSeverity, type AttentionSeverity } from '@/lib/attention-constants'
import { SEVERITY_BG, countLabel } from './NavBadge'
import type { ReadRequest } from '@/types/attention'

export function AttentionBell() {
  const { summary, error, markRead } = useAttention()
  const [open, setOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const sources = summary?.sources ?? []
  const rows = sources.filter((s) => s.pending > 0)
  const unread = sources.reduce((n, s) => n + s.unread, 0)
  const severity = sources.reduce<AttentionSeverity | null>(
    (acc, s) => maxSeverity(acc, s.unreadSeverity),
    null
  )

  async function read(request: ReadRequest) {
    setActionError(null)
    try {
      await markRead(request)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not mark as read')
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        title="Notifications"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-gray-500 transition-colors duration-150 hover:bg-gray-50"
      >
        <Bell size={16} />
        {unread > 0 && severity && (
          <span
            className={cn(
              'absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-semibold leading-none text-white tabular-nums',
              SEVERITY_BG[severity]
            )}
          >
            {countLabel(unread)}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-10 z-50 w-80 rounded-lg border border-gray-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-2.5">
            <span className="text-sm font-semibold text-gray-900">Needs attention</span>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => read({ all: true, upTo: summary?.generatedAt })}
                className="cursor-pointer text-xs font-medium text-accent hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto">
            {actionError && <p className="px-4 py-2 text-sm text-red-600">{actionError}</p>}
            {error && <p className="px-4 py-3 text-sm text-red-600">Couldn’t load notifications.</p>}
            {!error && !summary && <div className="m-4 h-9 animate-pulse rounded bg-gray-100" />}
            {summary && rows.length === 0 && summary.unavailable.length === 0 && (
              <p className="px-4 py-6 text-sm text-gray-400">Nothing is waiting for you.</p>
            )}

            {rows.map((s) => {
              const config = SOURCE_CONFIG[s.source]
              return (
                <div key={s.source} className="flex items-center gap-3 border-b border-gray-50 px-4 py-2.5">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'h-2 w-2 shrink-0 rounded-full',
                      s.unreadSeverity ? SEVERITY_BG[s.unreadSeverity] : 'bg-gray-300'
                    )}
                  />
                  <Link href={config.href} onClick={() => setOpen(false)} className="min-w-0 flex-1 hover:underline">
                    <span className={cn('block truncate text-sm text-gray-800', s.unread > 0 && 'font-semibold')}>
                      {config.label}
                    </span>
                    <span className="block text-xs text-gray-500">
                      {s.unread} unread, {s.pending} open
                      {s.critical > 0 && <span className="text-red-600">, {s.critical} urgent</span>}
                    </span>
                  </Link>
                  {s.unread > 0 && (
                    <button
                      type="button"
                      onClick={() => read({ source: s.source, upTo: summary?.generatedAt })}
                      className="cursor-pointer text-xs text-gray-500 hover:text-gray-800"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              )
            })}

            {summary && summary.unavailable.length > 0 && (
              <p className="px-4 py-2.5 text-xs text-amber-700">
                Not loaded: {summary.unavailable.map((s) => SOURCE_CONFIG[s].label).join(', ')}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}