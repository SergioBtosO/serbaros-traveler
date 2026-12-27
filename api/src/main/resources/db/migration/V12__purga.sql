-- Borra lo que ha cumplido su plazo (04, §4; D-111). Los plazos están aquí y no se pueden cambiar al llamarla:
-- quien la ejecuta no necesita permiso para borrar en ninguna tabla. La llama cada día el servicio de copias.
CREATE FUNCTION purge_expired() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp SET lock_timeout = '10s' AS $$
  DELETE FROM login_attempt WHERE expires_at <= now();
  DELETE FROM auth_session WHERE expires_at <= now() OR idle_expires_at <= now();
  DELETE FROM revoked_session WHERE expires_at <= now();
  DELETE FROM idempotency_key WHERE expires_at <= now();
  DELETE FROM geocode_cache WHERE expires_at <= now();
  DELETE FROM trip_invitation WHERE expires_at <= now() - interval '30 days';
  DELETE FROM security_audit_event WHERE at <= now() - interval '12 months';
  -- Uno sin enviar todavía hace falta: sin él, restaurar una copia devolvería lo borrado.
  DELETE FROM removal_log WHERE occurred_at <= now() - interval '35 days' AND sent_at IS NOT NULL;
$$;

-- PostgreSQL deja ejecutar a cualquiera una función nueva. La API no puede borrar auditoría (06, §8).
REVOKE EXECUTE ON FUNCTION purge_expired() FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'traveler_backup') THEN
    GRANT EXECUTE ON FUNCTION purge_expired() TO traveler_backup;
  END IF;
END $$;

CREATE INDEX ON security_audit_event (at);
