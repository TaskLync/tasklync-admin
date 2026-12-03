// lib/services/booking.ts  (server only)
import { callService, type ServiceTarget } from '@/lib/internal-client'

export interface AdminIdentity {
  id: string
  email: string
}

const target = (): ServiceTarget => ({
  name: 'booking-service',
  url: process.env.BOOKING_SERVICE_URL,
  key: process.env.BOOKING_SERVICE_INTERNAL_KEY ?? process.env.INTERNAL_API_KEY,
})

const who = (a: AdminIdentity) => ({ admin_id: a.id, admin_email: a.email })

export interface ServiceReassignCandidate {
  id: string
  name: string | null
  phone: string | null
  city: string | null
  avg_rating: number
  total_reviews: number
  provider_type: string
  is_on_job: boolean
  last_seen_at: string | null
  distance_km: number
  previously_assigned: boolean
  is_current_worker: boolean
}

export interface ServiceAssignmentRow {
  id: string
  worker_id: string
  worker_name: string | null
  assigned_at: string
  assigned_by_type: 'CUSTOMER' | 'ADMIN' | 'SYSTEM'
  assigned_by_label: string | null
  reason: string | null
  response_deadline: string | null
  outcome: 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'WITHDRAWN' | null
  outcome_at: string | null
  unassigned_at: string | null
  unassign_reason: string | null
  is_backfilled: boolean
}

export const bookingSvc = {
  /** Pricing switches set in booking-service's environment (read-only here). Short timeout: display only. */
  pricingStatus: () =>
    callService<{ demand_surge_enabled: boolean }>(target(), 'GET', '/internal/admin/pricing-status', { timeoutMs: 3_000 }),
  cancel: (bookingId: string, admin: AdminIdentity, input: { reason: string; refundPercent: number }) =>
    callService<{ refund_amount: number; refund_percentage: number }>(
      target(), 'POST', `/internal/admin/bookings/${bookingId}/cancel`,
      { body: { ...who(admin), reason: input.reason, refund_percent: input.refundPercent } }
    ),

  overrideStatus: (bookingId: string, admin: AdminIdentity, input: { toStatus: string; reason: string }) =>
    callService(target(), 'POST', `/internal/admin/bookings/${bookingId}/override-status`, {
      body: { ...who(admin), to_status: input.toStatus, reason: input.reason },
    }),

  /**
   * expectedWorkerId = the worker the admin saw on the booking: booking-service refuses (409 BOOKING_CHANGED)
   * if someone else changed it meanwhile. requestKey makes a double submit / retry a no-op.
   */
  reassign: (
    bookingId: string,
    admin: AdminIdentity,
    input: { newWorkerId: string; reason: string; expectedWorkerId: string; requestKey?: string }
  ) =>
    callService<{ id: string; status: string; worker_id: string; expires_at: string }>(
      target(), 'POST', `/internal/admin/bookings/${bookingId}/reassign`, {
        body: {
          ...who(admin),
          new_worker_id: input.newWorkerId,
          reason: input.reason,
          expected_worker_id: input.expectedWorkerId,
          request_key: input.requestKey,
        },
      }),

  /** Workers this booking may be given to. The eligibility rules live in booking-service only. */
  reassignCandidates: (bookingId: string, query: { search?: string; limit?: number }) =>
    callService<{ booking_status: string; category_id: string; candidates: ServiceReassignCandidate[] }>(
      target(), 'GET', `/internal/admin/bookings/${bookingId}/reassign-candidates`, { query }),

  assignments: (bookingId: string) =>
    callService<ServiceAssignmentRow[]>(target(), 'GET', `/internal/admin/bookings/${bookingId}/assignments`),

  escalate: (bookingId: string, admin: AdminIdentity, reason: string) =>
    callService<{ id: string }>(target(), 'POST', `/internal/admin/bookings/${bookingId}/escalate`, {
      body: { ...who(admin), reason },
    }),

  resolveDispute: (
    disputeId: string,
    admin: AdminIdentity,
    input: { resolution: string; note: string; refundAmount?: number }
  ) =>
    callService(target(), 'POST', `/internal/admin/disputes/${disputeId}/resolve`, {
      body: { ...who(admin), resolution: input.resolution, note: input.note, refund_amount: input.refundAmount },
    }),
}

export const couponSvc = {
  list: (query: Record<string, string | number | undefined>) =>
    callService<{ items: unknown[]; total: number; page: number; page_size: number }>(
      target(), 'GET', '/internal/admin/coupons', { query }),
  get: (id: string) => callService(target(), 'GET', `/internal/admin/coupons/${id}`),
  redemptions: (id: string, query: Record<string, string | number | undefined>) =>
    callService(target(), 'GET', `/internal/admin/coupons/${id}/redemptions`, { query }),
  create: (admin: AdminIdentity, body: object) =>
    callService(target(), 'POST', '/internal/admin/coupons', { body: { ...who(admin), ...body } }),
  batch: (admin: AdminIdentity, body: object) =>
    callService<{ batch_id: string; count: number; codes: string[] }>(
      target(), 'POST', '/internal/admin/coupons/batch', { body: { ...who(admin), ...body }, timeoutMs: 30_000 }),
  action: (id: string, action: string, admin: AdminIdentity, body: object = {}) =>
    callService(target(), 'POST', `/internal/admin/coupons/${id}/${action}`, { body: { ...who(admin), ...body } }),
}

export const promotionSvc = {
  list: (query: Record<string, string | number | undefined>) =>
    callService<{ items: unknown[]; total: number; page: number; page_size: number }>(
      target(), 'GET', '/internal/admin/promotions', { query }),
  get: (id: string) => callService(target(), 'GET', `/internal/admin/promotions/${id}`),
  settings: () => callService(target(), 'GET', '/internal/admin/promotions/settings'),
  updateSettings: (admin: AdminIdentity, body: object) =>
    callService(target(), 'PUT', '/internal/admin/promotions/settings', { body: { ...who(admin), ...body } }),
  /** approve | reject | pause | resume | end */
  action: (id: string, action: string, admin: AdminIdentity, body: object = {}) =>
    callService(target(), 'POST', `/internal/admin/promotions/${id}/${action}`, { body: { ...who(admin), ...body } }),
}

/** Promotional banners (customer app carousel). booking-service owns the rules and the visibility decision. */
export const bannerSvc = {
  list: (query: Record<string, string | number | undefined>) =>
    callService<{ items: unknown[]; total: number; page: number; page_size: number }>(
      target(), 'GET', '/internal/admin/banners', { query }),
  get: (id: string) => callService(target(), 'GET', `/internal/admin/banners/${id}`),
  create: (admin: AdminIdentity, body: object) =>
    callService(target(), 'POST', '/internal/admin/banners', { body: { ...who(admin), ...body } }),
  update: (id: string, admin: AdminIdentity, body: object) =>
    callService(target(), 'PATCH', `/internal/admin/banners/${id}`, { body: { ...who(admin), ...body } }),
  setEnabled: (id: string, admin: AdminIdentity, version: number, isEnabled: boolean) =>
    callService(target(), 'PATCH', `/internal/admin/banners/${id}/status`, {
      body: { ...who(admin), version, is_enabled: isEnabled },
    }),
  publish: (id: string, admin: AdminIdentity, version: number) =>
    callService(target(), 'POST', `/internal/admin/banners/${id}/publish`, { body: { ...who(admin), version } }),
  unpublish: (id: string, admin: AdminIdentity, version: number) =>
    callService(target(), 'POST', `/internal/admin/banners/${id}/unpublish`, { body: { ...who(admin), version } }),
  remove: (id: string, admin: AdminIdentity) =>
    callService<{ id: string; campaign_name: string }>(target(), 'DELETE', `/internal/admin/banners/${id}`, { body: who(admin) }),
  reorder: (admin: AdminIdentity, placement: string, ids: string[]) =>
    callService<{ items: unknown[] }>(target(), 'PATCH', '/internal/admin/banners/reorder', {
      body: { ...who(admin), placement, ids },
    }),
  placement: (code: string) => callService(target(), 'GET', `/internal/admin/banners/placements/${code}`),
  updatePlacement: (code: string, admin: AdminIdentity, body: object) =>
    callService(target(), 'PUT', `/internal/admin/banners/placements/${code}`, { body: { ...who(admin), ...body } }),
  uploadImage: (admin: AdminIdentity, file: Blob, filename: string) => {
    const form = new FormData()
    form.append('image', file, filename)
    return callService<{ url: string; public_id: string; width: number; height: number; bytes: number }>(
      target(), 'POST', '/internal/admin/banners/media', { form, headers: { 'x-admin-id': admin.id }, timeoutMs: 75_000 })
  },
}
/** Banner font library (families + uploaded .ttf/.otf faces). booking-service stores the files in Cloudinary. */
export const fontSvc = {
  list: (activeOnly = false) =>
    callService<{ items: unknown[] }>(target(), 'GET', '/internal/admin/fonts', { query: { active: activeOnly ? 'true' : undefined } }),
  get: (id: string) => callService(target(), 'GET', `/internal/admin/fonts/${id}`),
  create: (admin: AdminIdentity, body: { name: string; description?: string | null }) =>
    callService(target(), 'POST', '/internal/admin/fonts', { body: { ...who(admin), ...body } }),
  update: (id: string, admin: AdminIdentity, body: { version: number; name?: string; description?: string | null }) =>
    callService(target(), 'PATCH', `/internal/admin/fonts/${id}`, { body: { ...who(admin), ...body } }),
  setActive: (id: string, admin: AdminIdentity, version: number, isActive: boolean) =>
    callService(target(), 'PATCH', `/internal/admin/fonts/${id}/status`, { body: { ...who(admin), version, is_active: isActive } }),
  remove: (id: string, admin: AdminIdentity) =>
    callService<{ id: string; name: string }>(target(), 'DELETE', `/internal/admin/fonts/${id}`, { body: who(admin) }),
  uploadVariant: (id: string, admin: AdminIdentity, file: Blob, filename: string, weight: number, style: string) => {
    const form = new FormData()
    form.append('weight', String(weight))
    form.append('style', style)
    form.append('file', file, filename)
    return callService(target(), 'POST', `/internal/admin/fonts/${id}/variants`, {
      form, headers: { 'x-admin-id': admin.id, 'x-admin-email': admin.email }, timeoutMs: 75_000,
    })
  },
  removeVariant: (id: string, variantId: string, admin: AdminIdentity) =>
    callService(target(), 'DELETE', `/internal/admin/fonts/${id}/variants/${variantId}`, { body: who(admin) }),
}
