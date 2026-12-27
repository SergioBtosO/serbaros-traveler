-- Repite tras restaurar lo que se borró o se redujo después de la copia (06, §5; D-115, D-116). Va dentro de
-- una transacción. Recibe la variable «since», 15 minutos antes del volcado, y la tabla temporal «incoming».
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM incoming WHERE kind = 'account_deleted') THEN
    RAISE EXCEPTION 'Hay cuentas borradas y aún no se sabe repetir su borrado (TV2-026)';
  END IF;
END $$;

INSERT INTO removal_log (id, kind, trip_id, user_id, member_id, resulting_role, occurred_at, sent_at)
SELECT DISTINCT ON (id) id, kind, trip_id, user_id, member_id, resulting_role, occurred_at, now() FROM incoming
WHERE occurred_at >= :'since'::timestamptz
ON CONFLICT (id) DO NOTHING;

CREATE TEMP TABLE pending ON COMMIT DROP AS SELECT * FROM removal_log WHERE occurred_at >= :'since'::timestamptz;

-- Un viaje borrado y vuelto a subir conserva su id: solo se borra el que es anterior al borrado.
DELETE FROM trip t USING pending p
WHERE p.kind = 'trip_deleted' AND p.trip_id = t.id
  AND coalesce((SELECT max(i.created_at) FROM trip_import i WHERE i.trip_id = t.id), t.created_at) <= p.occurred_at;

DELETE FROM member_personal_data d USING pending p
WHERE p.kind = 'personal_data_deleted' AND (p.trip_id, p.member_id) = (d.trip_id, d.member_id)
  AND d.updated_at <= p.occurred_at;

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM pending WHERE kind IN ('membership_removed', 'role_lowered', 'member_unlinked')
           ORDER BY occurred_at, id
  LOOP
    CASE r.kind
    WHEN 'membership_removed' THEN
      DELETE FROM trip_membership
      WHERE trip_id = r.trip_id AND user_id = r.user_id AND updated_at <= r.occurred_at;
    WHEN 'role_lowered' THEN
      -- Nunca sube: lo ganado después de la copia se ha perdido con ella.
      UPDATE trip_membership SET role = r.resulting_role, version = version + 1, updated_at = r.occurred_at
      WHERE trip_id = r.trip_id AND user_id = r.user_id AND updated_at <= r.occurred_at
        AND (role = 'owner' OR (role = 'editor' AND r.resulting_role = 'viewer'));
    ELSE
      UPDATE trip_membership SET member_id = NULL, version = version + 1, updated_at = r.occurred_at
      WHERE trip_id = r.trip_id AND user_id = r.user_id AND member_id = r.member_id AND updated_at <= r.occurred_at;
    END CASE;
  END LOOP;
END $$;

-- Nadie sigue dentro y ninguna invitación anterior sirve (ADR-026).
DELETE FROM login_attempt;
DELETE FROM auth_session;
UPDATE trip_invitation SET status = 'revoked', version = version + 1, updated_at = now() WHERE status = 'pending';

INSERT INTO security_audit_event (action, outcome) VALUES ('backup_restored', 'success');
INSERT INTO security_audit_event (trip_id, target_id, action, outcome)
SELECT trip_id, coalesce(user_id, member_id), 'removal_reapplied', 'success' FROM pending;
