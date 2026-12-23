-- Permisos del usuario de la API. Los dos usuarios los crea antes api/db/01-roles.sh.
GRANT USAGE ON SCHEMA public TO traveler_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO traveler_api;
REVOKE ALL ON flyway_schema_history FROM traveler_api;

-- La auditoría solo admite altas (06, §8). La purga usará otro usuario (TV2-018).
REVOKE ALL ON security_audit_event FROM traveler_api;
GRANT INSERT ON security_audit_event TO traveler_api;

-- Las tablas de las próximas migraciones reciben los mismos permisos.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO traveler_api;
