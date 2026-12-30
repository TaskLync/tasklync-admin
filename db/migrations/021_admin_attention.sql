-- 021_admin_attention.sql
-- Per-admin read receipts for the Admin Attention system.
-- Attention items themselves are NOT stored: they are derived live from the source tables,
-- so nothing can drift and no other service has to change. Additive and idempotent.

CREATE TABLE IF NOT EXISTS public.admin_attention_reads (
  admin_id  uuid        NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  source    varchar(30) NOT NULL,          -- key from lib/attention-constants.ts
  item_id   varchar(60) NOT NULL,
  event_at  timestamptz NOT NULL,          -- newest event of the item that this admin has seen
  read_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (admin_id, source, item_id)
);

-- Same rule as the other admin-owned tables (016): no policies = no anon access.
ALTER TABLE public.admin_attention_reads ENABLE ROW LEVEL SECURITY;