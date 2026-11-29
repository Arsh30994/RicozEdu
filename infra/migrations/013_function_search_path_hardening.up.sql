-- 013: Fix mutable search_path warnings on SECURITY DEFINER / policy helpers.
ALTER FUNCTION ricoz.set_updated_at() SET search_path = ricoz, pg_temp;
ALTER FUNCTION ricoz.tenant_id_from_setting() SET search_path = ricoz, pg_temp;
ALTER FUNCTION ricoz.user_id_from_setting() SET search_path = ricoz, pg_temp;
ALTER FUNCTION ricoz.prevent_published_version_mutate() SET search_path = ricoz, pg_temp;
ALTER FUNCTION ricoz.prevent_published_formula_mutate() SET search_path = ricoz, pg_temp;
ALTER FUNCTION ricoz.enforce_revaluation_student_match() SET search_path = ricoz, pg_temp;
