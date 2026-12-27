-- Usuario de las copias (TV2-018). Lo crea antes api/db/01-roles.sh, que le deja leerlo todo; aquí solo puede
-- anotar qué borrados han salido del VPS. Una base de datos creada antes que él se migra igual.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'traveler_backup') THEN
    GRANT UPDATE (sent_at, attempts) ON removal_log TO traveler_backup;
  END IF;
END $$;

CREATE INDEX removal_log_unsent ON removal_log (occurred_at) WHERE sent_at IS NULL;
