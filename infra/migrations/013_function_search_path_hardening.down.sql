-- Restore PostgreSQL's default function search_path. Use only when rolling back
-- the migration in a controlled environment after reviewing dependent policies.
ALTER FUNCTION ricoz.set_updated_at() RESET search_path;
ALTER FUNCTION ricoz.tenant_id_from_setting() RESET search_path;
ALTER FUNCTION ricoz.user_id_from_setting() RESET search_path;
ALTER FUNCTION ricoz.prevent_published_version_mutate() RESET search_path;
ALTER FUNCTION ricoz.prevent_published_formula_mutate() RESET search_path;
ALTER FUNCTION ricoz.enforce_revaluation_student_match() RESET search_path;
