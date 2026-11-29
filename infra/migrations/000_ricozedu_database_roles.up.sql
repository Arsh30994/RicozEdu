-- 000: Supabase-compatible application and migration roles.
-- Local Docker bootstrap may already have created these roles; keep this idempotent.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ricoz_app') THEN
    CREATE ROLE ricoz_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ricoz_migrator') THEN
    CREATE ROLE ricoz_migrator NOLOGIN NOSUPERUSER BYPASSRLS;
  END IF;
END
$$;
GRANT ricoz_app, ricoz_migrator TO postgres;
