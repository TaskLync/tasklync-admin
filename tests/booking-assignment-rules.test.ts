import { describe, it, expect } from 'vitest'
import {
  BOARD_COLUMNS,
  BOOKING_STATUSES,
  CANCELLABLE_BY_ADMIN,
  NEEDS_ASSIGNMENT,
  OVERRIDE_TARGETS,
  REASSIGNABLE,
  STATUS_LABEL,
  standardRefundPercent,
} from '@/lib/booking-constants'
import { STATUS_TONE, stuckLevel } from '@/components/bookings/booking-ui'

// Mirrors booking-service (state-machine ADMIN_REASSIGNABLE / ADMIN_TRANSITIONS); the server enforces them.
describe('admin booking rules for expired / declined bookings', () => {
  it('knows the EXPIRED status everywhere a status is rendered', () => {
    expect(BOOKING_STATUSES).toContain('EXPIRED')
    expect(STATUS_LABEL.EXPIRED).toBeTruthy()
    expect(STATUS_TONE.EXPIRED).toBeTruthy()
  })

  it('expired and declined bookings can be reassigned or cancelled by an admin, never overridden', () => {
    expect(NEEDS_ASSIGNMENT).toEqual(['EXPIRED', 'REJECTED'])
    for (const s of NEEDS_ASSIGNMENT) {
      expect(REASSIGNABLE).toContain(s)
      expect(CANCELLABLE_BY_ADMIN).toContain(s)
      expect(OVERRIDE_TARGETS[s]).toBeUndefined()
      expect(standardRefundPercent(s, new Date())).toBe(100)
    }
    for (const s of ['IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'DISPUTED'] as const) {
      expect(REASSIGNABLE).not.toContain(s)
    }
  })

  it('the board has a "needs assignment" column first, and these bookings are always highlighted', () => {
    expect(BOARD_COLUMNS[0]).toBe('needs_assignment')
    const now = Date.now()
    const base = { createdAt: new Date(now).toISOString(), scheduledAt: new Date(now).toISOString(), startedAt: null, durationHours: 1 }
    expect(stuckLevel({ ...base, status: 'EXPIRED', updatedAt: new Date(now - 5 * 60_000).toISOString() }, now)).toBe('amber')
    expect(stuckLevel({ ...base, status: 'REJECTED', updatedAt: new Date(now - 90 * 60_000).toISOString() }, now)).toBe('red')
  })

  it('a PENDING booking is judged by its own deadline, whatever the response window is set to', () => {
    const now = Date.now()
    const min = 60_000
    const pending = (windowMin: number, ageMin: number) => ({
      status: 'PENDING' as const,
      createdAt: new Date(now - ageMin * min).toISOString(),
      updatedAt: new Date(now - ageMin * min).toISOString(),
      expiresAt: new Date(now - ageMin * min + windowMin * min).toISOString(),
      scheduledAt: new Date(now + 5 * 60 * min).toISOString(),
      startedAt: null,
      durationHours: 1,
    })
    expect(stuckLevel(pending(30, 10), now)).toBe('ok')
    expect(stuckLevel(pending(30, 25), now)).toBe('amber')
    expect(stuckLevel(pending(30, 31), now)).toBe('red')
    expect(stuckLevel(pending(120, 31), now)).toBe('ok')     // a longer window is not "stuck" at 30 min
    expect(stuckLevel(pending(120, 100), now)).toBe('amber')
  })
})
