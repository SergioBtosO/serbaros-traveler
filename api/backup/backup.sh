# Una copia completa: la base de datos, después los archivos y, al final, retira lo caducado (06, §4).
. /backup/common.sh
exec 9> /work/backup.lock
flock -w 7200 9 || fail "Otra copia sigue en marcha"

stamp=$(date -u +$STAMP_FORMAT)
rm -rf /work/dump
mkdir /work/dump
trap 'rm -rf /work/dump' EXIT # El volcado está sin cifrar.
cd /work/dump

log "Copia $stamp: base de datos"
sql -f /backup/snapshot.sql
[ -e complete ] || fail "pg_dump no ha terminado bien"
rm complete
pg_restore --list traveler.dump > /dev/null
rclone copyto traveler.dump "copy:db/$stamp/traveler.dump"
rclone cryptcheck --include /traveler.dump . "copy:db/$stamp"
rm traveler.dump
# Lo que dejaron las copias fallidas. Ya con el volcado nuevo a salvo, para que siempre quede el último.
complete=$(copies)
for old in $(list copy:db --dirs-only | tr -d /); do
  [ "$old" = "$stamp" ] || grep -qxF "$old" <<< "$complete" || rclone purge "copy:db/$old"
done

log "Copia $stamp: archivos"
sort -o objects.txt objects.txt
list "store:$S3_BUCKET/files" -R --files-only | sort > stored.txt
# Si falta un archivo citado o el almacén está vacío, algo va mal: no se toca la copia anterior.
missing=$(comm -13 stored.txt objects.txt | wc -l)
[ "$missing" -eq 0 ] || fail "Faltan $missing archivos en el almacén"
if [ -s stored.txt ]; then
  # Una clave no se reutiliza, así que basta el tamaño. Lo que ya no está pasa a «files-removed».
  rclone sync --size-only --transfers 4 --backup-dir "copy:files-removed/$stamp" "store:$S3_BUCKET/files" copy:files
elif [ -n "$(list copy:files -R --files-only)" ]; then
  fail "El almacén está vacío y su copia no"
fi
list copy:files -R --files-only | sort > copied.txt
missing=$(comm -13 copied.txt objects.txt | wc -l)
[ "$missing" -eq 0 ] || fail "Faltan $missing archivos en la copia"
# El último: sin manifiesto, la copia no cuenta.
rclone copyto manifest.tsv "copy:db/$stamp/manifest.tsv"

days_ago() { date -u -d "$1 days ago" +$STAMP_FORMAT; }
# Todas las de los últimos 7 días y la primera de cada semana anterior, hasta 28 días (D-111).
recent=$(days_ago 7)
oldest=$(days_ago 28)
kept=""
for old in $(copies); do
  week=$(date -u -d "${old%%T*}" +%G-%V)
  if [[ $old < $oldest ]] || { [[ $old < $recent ]] && [ "$week" = "$kept" ]; }; then
    rclone purge "copy:db/$old"
  else
    kept=$week
  fi
done
# expire CARPETA DÍAS: lo que contiene se llama como el momento en que se creó.
expire() {
  local limit name
  limit=$(days_ago "$2")
  for name in $(list "copy:$1" | sort); do
    [[ $name < $limit ]] || break
    case $name in
      */) rclone purge "copy:$1/${name%/}" ;;
      *) rclone deletefile "copy:$1/$name" ;;
    esac
  done
}
# El almacén borra un archivo 7 días después que su viaje: 21 más hacen los 28.
expire files-removed 21
expire removals 35

free=$(rclone about --json "$BACKUP_REMOTE" 2> /dev/null | sed -n 's/.*"free": *\([0-9]*\).*/\1/p') || free=""
if [ -n "$free" ] && [ "$free" -lt "${MIN_FREE_BYTES:-1073741824}" ]; then
  # Con su propio código: repetirla cada hora llenaría lo que queda.
  log "ERROR: la copia $stamp está hecha, pero queda menos de 1 GB en el destino" >&2
  exit 3
fi
log "Copia $stamp terminada: $(wc -l < objects.txt) archivos citados"
