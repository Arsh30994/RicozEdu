-- 012: Link RicozEdu's domain user to the Supabase Auth identity.
-- Passwords and OAuth credentials remain owned by Supabase Auth.
ALTER TABLE ricoz.users
  ADD COLUMN IF NOT EXISTS supabase_auth_user_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'users_supabase_auth_user_id_fkey'
      AND conrelid = 'ricoz.users'::regclass
  ) THEN
    ALTER TABLE ricoz.users
      ADD CONSTRAINT users_supabase_auth_user_id_fkey
      FOREIGN KEY (supabase_auth_user_id)
      REFERENCES auth.users(id)
      ON DELETE SET NULL;
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS users_supabase_auth_user_id_uq
  ON ricoz.users (supabase_auth_user_id)
  WHERE supabase_auth_user_id IS NOT NULL;

COMMENT ON COLUMN ricoz.users.supabase_auth_user_id IS
  'Supabase Auth identity link. Authentication credentials are managed exclusively by Supabase Auth.';
