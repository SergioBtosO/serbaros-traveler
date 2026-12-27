# Restaura una copia en una base de datos y un bucket NUEVOS (06, §5). Nunca encima de los actuales.
. /backup/common.sh
started=$(date +%s)
[ "$(sql -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'")" = 0 ] ||
  fail "La base de datos no está vacía"
[ "$(sql -c "SELECT count(*) FROM pg_roles WHERE rolname IN ('traveler_migrator', 'traveler_api', 'traveler_backup')")" = 3 ] ||
  fail "Faltan los usuarios que crea 01-roles.sh"
present=$(list "store:$S3_BUCKET" -R --files-only)
[ -z "$present" ] || fail "El bucket no está vacío"

stamp=${1:-$(bash /backup/run.sh list | tail -1)}
[[ $stamp =~ ^[0-9TZ-]+$ ]] || fail "No hay ninguna copia"
rm -rf /work/restore
mkdir -p /work/restore/removals
trap 'rm -rf /work/restore' EXIT
cd /work/restore

log "Copia $stamp: descarga"
[ "$(list "copy:db/$stamp" --files-only | sort | paste -sd' ')" = "manifest.tsv traveler.dump" ] ||
  fail "La copia $stamp no existe o está incompleta"
rclone copy "copy:db/$stamp" .
present=$(list copy:removals --files-only)
[ -z "$present" ] || rclone copy copy:removals removals
find removals -type f -exec cat {} + > removals.csv

log "Base de datos"
pg_restore --exit-on-error --single-transaction --dbname="$PGDATABASE" traveler.dump
grep '^rows' manifest.tsv | cut -f2,3 | while IFS=$'\t' read -r table rows; do
  now=$(sql -v table="$table" <<< 'SELECT count(*) FROM public.:"table";')
  [ "$now" = "$rows" ] || fail "$table tiene $now filas y no $rows"
done

log "Borrados posteriores a la copia"
since=$(sql -v at="$(sed -n 's/^started_at\t//p' manifest.tsv)" <<< "SELECT :'at'::timestamptz - interval '15 minutes';")
sql -v since="$since" << 'E'
BEGIN;
CREATE TEMP TABLE incoming (id uuid, kind text, trip_id uuid, user_id uuid, member_id uuid, resulting_role text,
                            occurred_at timestamptz) ON COMMIT DROP;
\copy incoming FROM 'removals.csv' CSV
DELETE FROM incoming WHERE occurred_at < :'since'::timestamptz;
\i /backup/reapply.sql
COMMIT;
E

log "Archivos"
# Después de repetir los borrados: así no vuelven los de un viaje borrado.
sql -c "SELECT encode(sha256, 'hex') || '  ' || substr(object_key, length('files/') + 1)
        FROM file_object WHERE status = 'ready'" | sort > wanted.txt
cut -c67- wanted.txt | sort > left.txt
removed=$(list copy:files-removed --dirs-only | tr -d / | sort -r | sed 's#^#files-removed/#')
for from in files $removed; do
  [ -s left.txt ] || break
  list "copy:$from" -R --files-only | sort | comm -12 - left.txt > here.txt
  [ -s here.txt ] || continue
  rclone copy --files-from-raw here.txt --transfers 4 "copy:$from" "store:$S3_BUCKET/files"
  comm -23 left.txt here.txt > next.txt
  mv next.txt left.txt
done
: > stored.txt
[ ! -s wanted.txt ] || rclone hashsum sha256 --download "store:$S3_BUCKET/files" | sort > stored.txt
total=$(wc -l < wanted.txt)
bad=$(comm -23 wanted.txt stored.txt | wc -l)

orphans=$(sql -c "SELECT id FROM trip t WHERE NOT EXISTS
                    (SELECT 1 FROM trip_membership m WHERE m.trip_id = t.id AND m.role = 'owner')")
log "Restaurado en $(($(date +%s) - started)) s: $(sql -c 'SELECT count(*) FROM trip') viajes y $((total - bad)) de $total archivos"
[ "$bad" -eq 0 ] || fail "$bad archivos faltan o no coinciden con su SHA-256"
if [ -n "$orphans" ]; then
  log "ATENCIÓN: viajes sin propietario. Hay que resolverlos antes de abrir (D-116):"
  echo "$orphans"
  exit 4
fi
