-- Keep the source mapping until it has been exported and the migration has
-- been formally abandoned. This guard prevents accidental loss of ID mappings.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM ricoz.legacy_id_map)
     OR EXISTS (SELECT 1 FROM ricoz.migration_runs) THEN
    RAISE EXCEPTION 'Cannot roll back migration 016 while migration records exist. Export and archive the mapping first.';
  END IF;
END
$$;
DROP TABLE IF EXISTS ricoz.migration_runs;
DROP TABLE IF EXISTS ricoz.legacy_id_map;
