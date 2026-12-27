# Vigila el servicio y el VPS (06, §7), y se lo cuenta a Healthchecks.io. Si se cae el VPS, lo que avisa es
# que falten los avisos. No toca Docker ni necesita permisos.
. /backup/common.sh

# rclone hace de curl, que no está en la imagen. Devuelve solo su error. Por el dominio público: así pasa por el
# DNS, el certificado y el proxy.
# shellcheck disable=SC2069
get() { timeout 20 rclone copyurl --stdout --retries 1 --low-level-retries 1 "$1" 2>&1 > /dev/null; }

# Cada comprobación escribe lo que falla y termina con 1.
service() {
  get "$APP_URL/healthz" > /dev/null || { echo "la web no responde" && return 1; }
  # Sin sesión, la API responde 401. Un 200 sería la web: la ruta /api no llega a la API.
  case $(get "$APP_URL/api/v1/me") in *401*) ;; *) echo "la API no responde" && return 1 ;; esac
  sql -c "SELECT 1" > /dev/null 2>&1 || { echo "PostgreSQL no responde" && return 1; }
}
server() {
  local memory disk
  memory=$(awk '/^MemTotal/ { total = $2 } /^MemAvailable/ { free = $2 } END { print int(100 - 100 * free / total) }' "$MEMINFO")
  disk=$(df --output=pcent /work | tail -1 | tr -dc 0-9)
  [ "$memory" -le "$MAX_MEMORY" ] || { echo "memoria al $memory %" && return 1; }
  [ "$disk" -le "$MAX_DISK" ] || { echo "disco al $disk %" && return 1; }
}

MEMINFO=${MEMINFO:-/proc/meminfo} MAX_MEMORY=${MAX_MEMORY:-85} MAX_DISK=${MAX_DISK:-80}
declare -A failures=() pinged=()
# Un fallo cuenta si se repite tres veces seguidas: un despliegue o un pico no despiertan a nadie.
check() {
  local name=$1 url=$2 now problem
  [ -n "$url" ] || return 0
  now=$(date +%s)
  if problem=$($name); then
    if [ "${failures[$name]:-0}" -ge 3 ]; then
      log "Resuelto: $name"
      pinged[$name]=0
    fi
    failures[$name]=0
    [ $((now - ${pinged[$name]:-0})) -ge 300 ] || return 0
    ping "$url"
  else
    failures[$name]=$((${failures[$name]:-0} + 1))
    [ "${failures[$name]}" -ge 3 ] || return 0
    [ "${failures[$name]}" -eq 3 ] || [ $((now - ${pinged[$name]:-0})) -ge 300 ] || return 0
    log "ALERTA: $problem"
    ping "$url" /fail
  fi
  pinged[$name]=$now
}

[ -z "${SERVICE_PING_URL:-}" ] || : "${APP_URL:?falta}"
while true; do
  check service "${SERVICE_PING_URL:-}"
  check server "${SERVER_PING_URL:-}"
  sleep "${WATCH_EVERY:-60}"
done
