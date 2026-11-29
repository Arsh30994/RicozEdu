-- 014: Close RLS gaps on global identity and shared reference tables.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users','persons','refresh_tokens','sessions','devices',
    'mfa_methods','authorization_version_events','permissions',
    'role_permissions','schema_migrations','workflow_definitions'
  ]
  LOOP
    EXECUTE format('ALTER TABLE ricoz.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE ricoz.%I FORCE ROW LEVEL SECURITY', t);
  END LOOP;
END
$$;

CREATE POLICY users_self ON ricoz.users FOR ALL TO ricoz_app
  USING (id = ricoz.user_id_from_setting())
  WITH CHECK (id = ricoz.user_id_from_setting());

CREATE POLICY persons_self ON ricoz.persons FOR ALL TO ricoz_app
  USING (EXISTS (
    SELECT 1 FROM ricoz.users u
    WHERE u.id = ricoz.user_id_from_setting() AND u.person_id = persons.id
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM ricoz.users u
    WHERE u.id = ricoz.user_id_from_setting() AND u.person_id = persons.id
  ));

CREATE POLICY refresh_tokens_self ON ricoz.refresh_tokens FOR ALL TO ricoz_app
  USING (user_id = ricoz.user_id_from_setting())
  WITH CHECK (user_id = ricoz.user_id_from_setting());

CREATE POLICY sessions_self ON ricoz.sessions FOR ALL TO ricoz_app
  USING (user_id = ricoz.user_id_from_setting())
  WITH CHECK (user_id = ricoz.user_id_from_setting());

CREATE POLICY devices_self ON ricoz.devices FOR ALL TO ricoz_app
  USING (user_id = ricoz.user_id_from_setting())
  WITH CHECK (user_id = ricoz.user_id_from_setting());

CREATE POLICY mfa_methods_self ON ricoz.mfa_methods FOR ALL TO ricoz_app
  USING (user_id = ricoz.user_id_from_setting())
  WITH CHECK (user_id = ricoz.user_id_from_setting());

CREATE POLICY authorization_version_events_self ON ricoz.authorization_version_events FOR ALL TO ricoz_app
  USING (user_id = ricoz.user_id_from_setting())
  WITH CHECK (user_id = ricoz.user_id_from_setting());

CREATE POLICY permissions_read ON ricoz.permissions FOR SELECT TO ricoz_app USING (true);
CREATE POLICY role_permissions_read ON ricoz.role_permissions FOR SELECT TO ricoz_app USING (true);
CREATE POLICY workflow_definitions_read ON ricoz.workflow_definitions FOR SELECT TO ricoz_app USING (true);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ricoz.permissions, ricoz.role_permissions, ricoz.workflow_definitions FROM ricoz_app;
REVOKE ALL ON ricoz.schema_migrations FROM ricoz_app;
