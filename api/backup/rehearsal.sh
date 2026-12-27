#!/bin/bash
# Ensayo completo de copia y restauración con datos sintéticos (06, §5). Necesita Docker. Lo ejecuta la CI.
# El destino es un volumen y no Google Drive: lo demás son los mismos scripts que en el VPS.
set -euo pipefail
cd "$(dirname "$0")"
export MSYS_NO_PATHCONV=1 # Git Bash cambiaría las rutas de dentro de los contenedores.

compose() { docker compose --progress quiet --profile tools -f rehearsal.yml "$@"; }
tool() { compose run --rm -T "$@" < /dev/null; }
query() { compose exec -T "$1" psql -X -q -At -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$2" -d traveler; }
sh_in() { tool --entrypoint bash "$1" -c ". /backup/common.sh; $2"; }
step() { printf '\n== %s\n' "$*"; }
is() { [ "$2" = "$3" ] && echo "ok  $1" || { echo "MAL $1: «$2» y no «$3»" >&2; exit 1; }; }
refuses() {
  local name=$1 text=$2 out
  shift 2
  if out=$("$@" 2>&1); then echo "MAL $name: no ha fallado" >&2 && exit 1; fi
  case $out in *"$text"*) echo "ok  $name" ;; *) echo "MAL $name: $out" >&2 && exit 1 ;; esac
}
clean() { docker rm -f traveler-backup-rehearsal-service > /dev/null 2>&1 || true; compose down --volumes --timeout 1 > /dev/null 2>&1 || true; }
trap clean EXIT
clean

step "Preparar"
docker build --quiet --tag traveler-backup:local . > /dev/null
compose up -d --wait db new-db files new-files 2> /dev/null
{
  echo "CREATE TABLE flyway_schema_history (installed_rank integer PRIMARY KEY);"
  for file in $(ls ../src/main/resources/db/migration | sort -V); do echo "\\i /migration/$file"; done
  echo "BEGIN;"
  echo "\\i /sql/full-trip.sql"
  echo "COMMIT;"
  echo "UPDATE file_object SET object_key = 'files/' || object_key;"
} | query db traveler_migrator
tool key > /dev/null

ana=a0000000-0000-4000-8000-000000000001
bruno=a0000000-0000-4000-8000-000000000002
full=10000000-0000-4000-8000-000000000001
trip() { echo "10000000-0000-4000-8000-00000000000$1"; }
# 2: se borrará. 3: se borró y se volvió a crear antes de la copia. 4: cambiará de propietario.
# 5: Bruno salió y volvió a entrar antes de la copia.
query db traveler_migrator << E
INSERT INTO trip (id, title, members_min, members_max, base_currency, fields_config, created_at)
SELECT ('10000000-0000-4000-8000-00000000000' || n)::uuid, 'Viaje secreto ' || n, 1, 4, 'EUR',
       (SELECT fields_config FROM trip LIMIT 1), now() - interval '2 minutes' FROM generate_series(2, 5) n;
INSERT INTO trip_membership (trip_id, user_id, role, updated_at)
SELECT t.id, u.id, CASE WHEN u.id = '$ana' THEN 'owner' ELSE 'editor' END, now() - interval '2 minutes'
FROM trip t, user_account u WHERE t.id <> '$full';
INSERT INTO file_object (trip_id, id, purpose, mime_type, size_bytes, object_key, status, verified_at, sha256, linked)
VALUES ('$(trip 2)', 'f0000000-0000-4000-8000-000000000009', 'cover', 'image/jpeg', 1, 'files/k9', 'ready', now(), sha256('9'), true);
INSERT INTO removal_log (kind, trip_id, user_id, occurred_at) VALUES
  ('trip_deleted', '$(trip 3)', NULL, now() - interval '5 minutes'),
  ('membership_removed', '$(trip 5)', '$bruno', now() - interval '5 minutes');
INSERT INTO auth_session (token_hash, user_id, idle_expires_at, expires_at)
VALUES (sha256('s'), '$ana', now() + interval '1 day', now() + interval '1 day');
E

step "Una copia que no puede ser buena no cuenta"
refuses "sin los archivos en el almacén" "Faltan 4 archivos" tool backup now
is "no aparece en la lista" "$(tool backup list)" ""
admin_env=(-e S3_ACCESS_KEY=GK000000000000000000000001
  -e S3_SECRET_KEY=0000000000000000000000000000000000000000000000000000000000000002)
tool "${admin_env[@]}" --entrypoint bash backup -c '. /backup/common.sh
  for n in 1 3 4 9; do printf $n | rclone rcat store:traveler/files/k$n; done'
refuses "la clave de las copias no escribe" "AccessDenied" sh_in backup \
  "RCLONE_LOG_LEVEL=INFO rclone deletefile store:traveler/files/k1 --retries 1"
refuses "sin destino" "" tool -e BACKUP_REMOTE=/proc/no backup now

step "Copia"
tool backup now
first=$(tool backup list)
is "una copia" "$(wc -w <<< "$first" | tr -d ' ')" 1
folders() { sh_in backup 'list copy:db --dirs-only | wc -l' | tr -d ' \r'; }
is "sin restos de la copia fallida" "$(folders)" 1
is "nada sin cifrar en el destino" "$(sh_in backup '{ grep -rlE "secreto|FICTICIO|traveler" /work/destino; find /work/destino | grep -E "k[0-9]$|dump"; } | wc -l' || true)" 0
is "nada sin cifrar fuera de él" "$(sh_in backup 'find /work -name "*.dump" | wc -l' | tr -d ' ')" 0

step "Cambios después de la copia"
query db traveler_migrator << E
BEGIN;
DELETE FROM trip WHERE id = '$(trip 2)';
INSERT INTO removal_log (kind, trip_id) VALUES ('trip_deleted', '$(trip 2)');
UPDATE trip_membership SET role = 'owner', updated_at = now() WHERE trip_id = '$(trip 4)' AND user_id = '$bruno';
DELETE FROM trip_membership WHERE trip_id = '$(trip 4)' AND user_id = '$ana';
INSERT INTO removal_log (kind, trip_id, user_id) VALUES ('membership_removed', '$(trip 4)', '$ana');
UPDATE trip_membership SET role = 'viewer', updated_at = now() WHERE trip_id = '$full' AND user_id = '$bruno';
INSERT INTO removal_log (kind, trip_id, user_id, resulting_role) VALUES ('role_lowered', '$full', '$bruno', 'viewer');
UPDATE trip_membership SET member_id = NULL, updated_at = now() WHERE trip_id = '$full' AND user_id = '$ana';
INSERT INTO removal_log (kind, trip_id, user_id, member_id)
VALUES ('member_unlinked', '$full', '$ana', '30000000-0000-4000-8000-000000000001');
DELETE FROM member_personal_data;
INSERT INTO removal_log (kind, trip_id, member_id)
VALUES ('personal_data_deleted', '$full', '30000000-0000-4000-8000-000000000001');
UPDATE experience SET photo_file_id = NULL;
DELETE FROM file_object WHERE object_key IN ('files/k4', 'files/k9');
COMMIT;
E
refuses "un envío fallido" "No se han podido enviar" tool -e BACKUP_REMOTE=/proc/no --entrypoint bash backup /backup/removals.sh
is "no se da por enviado" "$(query db traveler_migrator <<< 'SELECT count(sent_at), min(attempts), count(*) FROM removal_log')" "0|1|7"
tool --entrypoint bash backup /backup/removals.sh
is "enviados" "$(query db traveler_migrator <<< 'SELECT count(sent_at) FROM removal_log')" 7
is "el usuario de las copias no borra" "$(query db traveler_backup <<< 'DELETE FROM removal_log' 2>&1 | grep -c 'permission denied' || true)" 1

step "El servicio: copia, purga y vigila"
query db traveler_migrator <<< "INSERT INTO security_audit_event (action, outcome, at) VALUES ('vieja', 'success', now() - interval '13 months'), ('reciente', 'success', now() - interval '11 months')"
watched=(-e WATCH_EVERY=1 -e MAX_DISK=100 -e MAX_MEMORY=100 -e APP_URL=http://web -e SERVICE_PING_URL=http://web/ping/service -e SERVER_PING_URL=http://web/ping/server
  -e BACKUP_PING_URL=http://web/ping/backup -e BACKUP_REMOTE=/work/servicio)
compose up -d --wait web 2> /dev/null
pings() { compose logs --no-log-prefix web | grep -o 'ping/[a-z/]*' | sort -u | paste -sd' '; }
until_ping() { for _ in $(seq 60); do case " $(pings) " in *" ping/$1 "*) echo "ok  avisa: $1" && return ;; esac; sleep 1; done; echo "MAL no avisa: $1" >&2; exit 1; }
service() { compose run -d --name traveler-backup-rehearsal-service "${watched[@]}" "$@" > /dev/null; }
stop_service() { docker rm -f traveler-backup-rehearsal-service > /dev/null; }
service backup
until_ping backup
until_ping service
until_ping server
is "nada ha fallado" "$(pings)" "ping/backup ping/server ping/service"
is "la auditoría de más de un año se ha borrado" "$(query db traveler_migrator <<< "SELECT string_agg(action, ' ') FROM security_audit_event WHERE action IN ('vieja', 'reciente')")" reciente
query db traveler_migrator <<< "REVOKE EXECUTE ON FUNCTION purge_expired() FROM traveler_backup"
stop_service
service -e BACKUP_REMOTE=/work/servicio2 -e MAX_MEMORY=0 -e APP_URL=http://web/sin-api backup
until_ping backup/fail
until_ping server/fail
until_ping service/fail
out=$(docker logs traveler-backup-rehearsal-service 2>&1)
for text in "la purga ha fallado" "ALERTA: memoria al" "ALERTA: la API no responde"; do
  case $out in *"$text"*) echo "ok  dice: $text" ;; *) echo "MAL no dice «$text»: $out" >&2 && exit 1 ;; esac
done
stop_service
query db traveler_migrator <<< "GRANT EXECUTE ON FUNCTION purge_expired() TO traveler_backup"

step "Otra copia: plazos y archivos retirados"
tool "${admin_env[@]}" --entrypoint bash backup -c '. /backup/common.sh
  for n in 4 9; do rclone deletefile store:traveler/files/k$n; done
  for n in $(seq 1 40); do echo x | rclone rcat "copy:db/$(date -u -d "$n days ago" +$STAMP_FORMAT)/manifest.tsv"; done
  for n in $(seq 8 27); do echo x | rclone rcat "copy:db/$(date -u -d "$n days ago" +%Y-%m-%dT000000Z)/traveler.dump"; done
  for n in 20 22; do echo x | rclone rcat "copy:files-removed/$(date -u -d "$n days ago" +$STAMP_FORMAT)/x"; done
  for n in 34 36; do echo x | rclone rcat "copy:removals/$(date -u -d "$n days ago" +$STAMP_FORMAT).csv"; done'
tool backup now
read -r recent older ancient <<< "$(sh_in backup 'bash /backup/run.sh list | awk -v r=$(date -u -d "7 days ago" +$STAMP_FORMAT) -v o=$(date -u -d "28 days ago" +$STAMP_FORMAT) "{ if (\$1 < o) c++; else if (\$1 < r) b++; else a++ } END { print a+0, b+0, c+0 }"' | tr -d '\r')"
is "las de 7 días, enteras" "$recent" 8
[ "$older" -ge 3 ] && [ "$older" -le 4 ] && echo "ok  una por semana: $older" || { echo "MAL semanales: $older" >&2; exit 1; }
is "ninguna de más de 28 días" "$ancient" 0
is "las incompletas no ocupan el sitio de una buena" "$(folders)" "$((recent + older))"
code=0
tool -e MIN_FREE_BYTES=999999999999999 -e BACKUP_REMOTE=/work/lleno backup now > /dev/null 2>&1 || code=$?
is "con poco sitio, está hecha y avisa" "$code $(tool -e BACKUP_REMOTE=/work/lleno backup list | wc -w | tr -d ' ')" "3 1"
is "archivos retirados y borrados, en su plazo" "$(sh_in backup 'list copy:files-removed --dirs-only | wc -l; list copy:removals | wc -l' | tr -d ' \r' | paste -sd' ')" "2 2"
tool "${admin_env[@]}" --entrypoint bash backup -c '. /backup/common.sh; rclone deletefile "copy:removals/$(list copy:removals | head -1)"'

step "Restaurar la primera copia"
refuses "con otra contraseña" "No hay ninguna copia" tool -e BACKUP_PASSWORD=otra-contraseña-de-al-menos-32-caracteres restore restore
refuses "una copia que no existe" "incompleta" tool restore restore 2020-01-01T000000Z
code=0
out=$(tool restore restore "$first") || code=$?
echo "$out"
is "avisa del viaje sin propietario" "$code $(grep -c "^$(trip 4)" <<< "$out")" "4 1"
is "viajes: el borrado no vuelve y el vuelto a crear sigue" \
  "$(query new-db postgres <<< "SELECT string_agg(right(id::text, 1), '' ORDER BY id) FROM trip")" 1345
is "accesos" "$(query new-db postgres <<< "SELECT string_agg(right(trip_id::text, 1) || right(user_id::text, 1) || role || coalesce('+' || right(member_id::text, 1), ''), ' ' ORDER BY trip_id, user_id) FROM trip_membership")" \
  "11owner 12viewer 31owner 32editor 42editor 51owner 52editor"
is "datos personales, sesiones e invitaciones" "$(query new-db postgres <<< "SELECT (SELECT count(*) FROM member_personal_data), (SELECT count(*) FROM auth_session), (SELECT count(*) FROM trip_invitation WHERE status = 'pending')")" "0|0|0"
is "el resto del viaje" "$(query new-db postgres <<< 'SELECT (SELECT count(*) FROM booking_item), (SELECT count(*) FROM payment), (SELECT count(*) FROM experience WHERE photo_file_id IS NOT NULL)')" "1|1|1"
is "archivos: también el retirado, y no el del viaje borrado" "$(tool --entrypoint bash restore -c '. /backup/common.sh; list store:traveler -R --files-only' | tr -d '\r' | paste -sd' ')" "files/k1 files/k3 files/k4"
is "auditado" "$(query new-db postgres <<< "SELECT count(*) FROM security_audit_event WHERE action = 'backup_restored'")" 1
is "la API lee los viajes" "$(query new-db traveler_api <<< 'SELECT count(*) FROM trip')" 4
is "y sigue sin leer la auditoría" "$(query new-db traveler_api <<< 'SELECT 1 FROM security_audit_event' 2>&1 | grep -c 'permission denied' || true)" 1
is "el usuario de las copias puede purgar" "$(query new-db traveler_backup <<< 'SELECT purge_expired()')" ""
refuses "nunca encima de otra" "no está vacía" tool restore restore "$first"
printf '\nEnsayo superado\n'
