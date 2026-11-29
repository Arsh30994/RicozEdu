-- This hardening migration intentionally has no automatic rollback.
-- The preceding state of every identity table's RLS and policies must be
-- reconstructed from a database snapshot and reviewed before a manual change.
DO $$
BEGIN
  RAISE EXCEPTION 'Migration 014 is security hardening and must not be automatically rolled back. Restore a reviewed snapshot or apply a reviewed corrective migration.';
END
$$;
