# Envía fuera del VPS los borrados pendientes (06, §4). Solo se marcan los que han llegado.
. /backup/common.sh
stamp=$(date -u +$STAMP_FORMAT)
file=$(mktemp)
trap 'rm -f "$file"' EXIT
sql -c "COPY (SELECT id, kind, trip_id, user_id, member_id, resulting_role, occurred_at FROM removal_log
              WHERE sent_at IS NULL ORDER BY occurred_at, id LIMIT 2000) TO STDOUT CSV" > "$file"
[ -s "$file" ] || exit 0

ids=$(cut -d, -f1 "$file" | paste -sd,)
mark() {
  echo "UPDATE removal_log SET $1 WHERE id = ANY (string_to_array(:'ids', ',')::uuid[]);" | sql -v ids="$ids"
}
if ! rclone copyto "$file" "copy:removals/$stamp.csv"; then
  mark "attempts = attempts + 1"
  fail "No se han podido enviar los borrados"
fi
mark "sent_at = now()"
log "Borrados enviados: $(wc -l < "$file")"
