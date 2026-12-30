// components/layout/AttentionSync.tsx
'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useAttention } from '@/hooks/useAttention'
import { readTargets } from '@/lib/attention-constants'
import { ADMIN_MUTATION_EVENT } from '@/lib/auth-fetch'

/** Invisible. Refreshes counts after admin actions and marks opened items as read. */
export function AttentionSync() {
  const pathname = usePathname()
  const { summary, refresh, markRead } = useAttention()
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    let timer: number | undefined
    const onMutation = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void refresh(), 800)
    }
    const onVisibility = () => setVisible(document.visibilityState === 'visible')
    onVisibility()
    window.addEventListener(ADMIN_MUTATION_EVENT, onMutation)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener(ADMIN_MUTATION_EVENT, onMutation)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [refresh])

  useEffect(() => {
    // A background tab has not been "seen".
    if (!visible || !summary) return
    const targets = readTargets(pathname, summary.sources)
    if (!targets.length) return
    void (async () => {
      try {
        for (const target of targets) await markRead(target)
      } catch {
        /* stays unread; retried on the next poll */
      }
    })()
  }, [pathname, summary, visible, markRead])

  return null
}