# Sin argumentos, el servicio. «now» hace una copia y termina, «list» las enumera y «restore» restaura.
case "${1:-serve}" in
  now) exec bash /backup/backup.sh ;;
  restore) shift && exec bash /backup/restore.sh "$@" ;;
  list)
    . /backup/common.sh
    copies
    exit
    ;;
  serve) ;;
  *) echo "Uso: now | list | restore [copia]" >&2 && exit 2 ;;
esac
. /backup/common.sh
at="${BACKUP_AT:-02:30}" # UTC
[[ $at =~ ^([01][0-9]|2[0-3]):[0-5][0-9]$ ]] || fail "BACKUP_AT debe ser HH:MM"

next_time() {
  local next
  next=$(date -u -d "$at" +%s)
  [ "$next" -gt "$(date +%s)" ] || next=$(date -u -d "tomorrow $at" +%s)
  echo "$next"
}
# Lo que ha cumplido su plazo (04, §4). Los plazos están en la propia función, en V12.
purge() {
  if sql -c "SELECT purge_expired()" > /dev/null; then
    log "Purga terminada"
  else
    log "ERROR: la purga ha fallado" >&2
    return 1
  fi
}
# La primera, al arrancar si no hay una de las últimas 24 horas. Después, cada día. Si falla, se repite cada hora.
backups() {
  local last code next=0
  last=$(bash /backup/run.sh list | tail -1) || last=""
  if [[ $last > $(date -u -d "24 hours ago" +$STAMP_FORMAT) ]]; then next=$(next_time); fi
  while true; do
    if [ "$(date +%s)" -ge "$next" ]; then
      code=0
      bash /backup/backup.sh || code=$?
      # Aunque la copia falle: los plazos corren igual. Con su propio aviso, para no repetir una copia buena.
      if ! purge && [ "$code" -eq 0 ]; then code=3; fi
      if [ "$code" -eq 0 ]; then
        ping "${BACKUP_PING_URL:-}"
        next=$(next_time)
      elif [ "$code" -eq 3 ]; then # Hecha, pero queda poco sitio o no se ha purgado.
        ping "${BACKUP_PING_URL:-}" /fail
        next=$(next_time)
      else
        log "La copia ha fallado: se repite en una hora"
        ping "${BACKUP_PING_URL:-}" /fail
        next=$(($(date +%s) + 3600))
      fi
    fi
    touch /work/alive
    sleep 30
  done
}
# Aparte, para que una copia larga no retrase los borrados.
removals() {
  local pinged=0
  while true; do
    if bash /backup/removals.sh && [ $(($(date +%s) - pinged)) -ge 600 ]; then
      ping "${REMOVALS_PING_URL:-}"
      pinged=$(date +%s)
    fi
    sleep "${REMOVALS_EVERY:-60}"
  done
}
# Aparte: una copia que falla o tarda no deja de vigilar lo demás.
bash /backup/watch.sh &
trap 'kill $(jobs -p) 2> /dev/null; exit 0' TERM INT
# De una en una y antes de los dos bucles: Google Drive admite carpetas repetidas, y dos procesos a la vez
# podrían crear cada uno la suya.
for folder in db files files-removed removals; do
  rclone mkdir "copy:$folder" || fail "No se puede escribir en el destino"
done
touch /work/alive
backups &
removals &
wait -n || true # Si uno termina, el contenedor también, y Docker lo reinicia.
exit 1
