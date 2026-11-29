-- Remove only the identity link; never delete Supabase Auth users.
DROP INDEX IF EXISTS ricoz.users_supabase_auth_user_id_uq;
ALTER TABLE ricoz.users
  DROP CONSTRAINT IF EXISTS users_supabase_auth_user_id_fkey;
ALTER TABLE ricoz.users
  DROP COLUMN IF EXISTS supabase_auth_user_id;
