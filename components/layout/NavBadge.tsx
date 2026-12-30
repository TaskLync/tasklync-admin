// components/layout/NavBadge.tsx
import { cn } from '@/lib/cn'
import type { AttentionSeverity } from '@/lib/attention-constants'
import type { NavBadgeData } from '@/types/attention'

export const SEVERITY_BG: Record<AttentionSeverity, string> = {
  critical: 'bg-danger',
  warning: 'bg-[#B45309]', // darker than --color-warning so white digits stay readable
  info: 'bg-info',
}

const SEVERITY_WORD: Record<AttentionSeverity, string> = {
  critical: 'urgent',
  warning: 'needs review',
  info: 'new',
}

export const countLabel = (n: number) => (n > 99 ? '99+' : String(n))

/**
 * Number = unread items, color = most urgent unread item.
 * Red dot = everything was read but urgent work is still open.
 */
export function NavBadge({ badge, collapsed = false }: { badge?: NavBadgeData; collapsed?: boolean }) {
  if (!badge) return null

  if (badge.unread > 0 && badge.severity) {
    const description = `${badge.unread} unread, ${SEVERITY_WORD[badge.severity]}`
    return (
      <span
        role="status"
        aria-label={description}
        title={description}
        className={cn(
          'flex shrink-0 items-center justify-center rounded-full font-semibold leading-none text-white tabular-nums',
          collapsed
            ? 'absolute -top-0.5 right-0 h-4 min-w-4 px-1 text-[9px]'
            : 'ml-auto h-5 min-w-5 px-1.5 text-[11px]',
          SEVERITY_BG[badge.severity]
        )}
      >
        {countLabel(badge.unread)}
      </span>
    )
  }

  if (badge.critical > 0) {
    const description = `${badge.critical} urgent still open`
    return (
      <span
        role="status"
        aria-label={description}
        title={description}
        className={cn(
          'h-2 w-2 shrink-0 rounded-full bg-danger',
          collapsed ? 'absolute right-2 top-1' : 'ml-auto'
        )}
      />
    )
  }

  return null
}