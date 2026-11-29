-- 016: durable, idempotent control plane for phased MongoDB -> PostgreSQL migration.
-- The migration runner is the only intended writer. The active application role
-- must never read or mutate source-ID mappings or migration control records.

CREATE TABLE ricoz.legacy_id_map (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_system     text NOT NULL CHECK (source_system IN ('mongodb')),
  source_collection text NOT NULL,
  source_id         text NOT NULL,
  target_table      text NOT NULL,
  target_id         uuid NOT NULL,
  tenant_id         uuid REFERENCES ricoz.tenants(id),
  source_hash       text,
  metadata_json     jsonb NOT NULL DEFAULT '{}'::jsonb,
  migrated_at       timestamptz NOT NULL DEFAULT now(),
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT legacy_id_map_source_uq UNIQUE (source_system, source_collection, source_id),
  CONSTRAINT legacy_id_map_target_uq UNIQUE (target_table, target_id)
);

CREATE INDEX legacy_id_map_tenant_idx
  ON ricoz.legacy_id_map (tenant_id, source_collection);

CREATE TABLE ricoz.migration_runs (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_system  text NOT NULL CHECK (source_system IN ('mongodb')),
  phase          text NOT NULL CHECK (phase IN (
    'tenancy_identity','student_lifecycle','academics','learning_assessment','finance','ai_knowledge'
  )),
  tenant_id      uuid REFERENCES ricoz.tenants(id),
  status         text NOT NULL CHECK (status IN (
    'previewed','running','completed','failed','rolled_back'
  )),
  counts_json    jsonb NOT NULL DEFAULT '{}'::jsonb,
  error_json     jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_by     uuid,
  started_at     timestamptz NOT NULL DEFAULT now(),
  finished_at    timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX migration_runs_tenant_phase_idx
  ON ricoz.migration_runs (tenant_id, phase, started_at DESC);

ALTER TABLE ricoz.legacy_id_map OWNER TO ricoz_migrator;
ALTER TABLE ricoz.migration_runs OWNER TO ricoz_migrator;
GRANT SELECT, INSERT, UPDATE, DELETE ON ricoz.legacy_id_map, ricoz.migration_runs TO ricoz_migrator;
REVOKE ALL ON ricoz.legacy_id_map, ricoz.migration_runs FROM ricoz_app;

ALTER TABLE ricoz.legacy_id_map ENABLE ROW LEVEL SECURITY;
ALTER TABLE ricoz.legacy_id_map FORCE ROW LEVEL SECURITY;
ALTER TABLE ricoz.migration_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ricoz.migration_runs FORCE ROW LEVEL SECURITY;

CREATE POLICY legacy_id_map_deny_app ON ricoz.legacy_id_map
  FOR ALL TO ricoz_app USING (false) WITH CHECK (false);
CREATE POLICY migration_runs_deny_app ON ricoz.migration_runs
  FOR ALL TO ricoz_app USING (false) WITH CHECK (false);

COMMENT ON TABLE ricoz.legacy_id_map IS
  'Private MongoDB source-ID to PostgreSQL UUID map used for repeatable tenant-scoped migration.';
COMMENT ON TABLE ricoz.migration_runs IS
  'Private migration run ledger. Not exposed to the application Data API.';
