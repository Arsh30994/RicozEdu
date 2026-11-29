-- 015: Explicitly deny application-role access to migration bookkeeping.
CREATE POLICY schema_migrations_deny_app ON ricoz.schema_migrations
  FOR ALL TO ricoz_app
  USING (false)
  WITH CHECK (false);
