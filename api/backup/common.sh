# Configuración común. rclone la lee de variables: nada se escribe en la imagen.
set -euo pipefail
: "${BACKUP_REMOTE:?falta}" "${BACKUP_PASSWORD:?falta}"
: "${S3_ENDPOINT:?falta}" "${S3_BUCKET:?falta}" "${S3_ACCESS_KEY:?falta}" "${S3_SECRET_KEY:?falta}"
[ ${#BACKUP_PASSWORD} -ge 32 ] || { echo "BACKUP_PASSWORD: 32 caracteres como mínimo" >&2; exit 1; }

export PGTZ=UTC PGAPPNAME=traveler-backup
export RCLONE_CONFIG=/tmp/rclone.conf RCLONE_LOG_LEVEL=ERROR
# rclone pide la contraseña «ofuscada», que no es cifrarla. Por la entrada estándar, para que no se vea.
RCLONE_CONFIG_COPY_PASSWORD=$(printf '%s' "$BACKUP_PASSWORD" | rclone obscure -)
export RCLONE_CONFIG_COPY_PASSWORD RCLONE_CONFIG_COPY_TYPE=crypt RCLONE_CONFIG_COPY_REMOTE="$BACKUP_REMOTE"
export RCLONE_CONFIG_STORE_TYPE=s3 RCLONE_CONFIG_STORE_PROVIDER=Other RCLONE_CONFIG_STORE_REGION="${S3_REGION:-garage}" \
  RCLONE_CONFIG_STORE_ENDPOINT="$S3_ENDPOINT" RCLONE_CONFIG_STORE_ACCESS_KEY_ID="$S3_ACCESS_KEY" \
  RCLONE_CONFIG_STORE_SECRET_ACCESS_KEY="$S3_SECRET_KEY" RCLONE_CONFIG_STORE_FORCE_PATH_STYLE=true \
  RCLONE_CONFIG_STORE_NO_CHECK_BUCKET=true
if [ -n "${GOOGLE_TOKEN:-}" ]; then
  # Solo ve lo que ha creado él mismo. Sin papelera: ocuparía sitio y alargaría el plazo de 28 días (D-111).
  export RCLONE_CONFIG_DRIVE_TYPE=drive RCLONE_CONFIG_DRIVE_SCOPE=drive.file RCLONE_CONFIG_DRIVE_USE_TRASH=false \
    RCLONE_CONFIG_DRIVE_CLIENT_ID="${GOOGLE_CLIENT_ID:?falta}" \
    RCLONE_CONFIG_DRIVE_CLIENT_SECRET="${GOOGLE_CLIENT_SECRET:?falta}" RCLONE_CONFIG_DRIVE_TOKEN="$GOOGLE_TOKEN"
fi

STAMP_FORMAT=%Y-%m-%dT%H%M%SZ
log() { echo "$(date -u +%FT%TZ) $*"; }
fail() {
  log "ERROR: $*" >&2
  return 1
}
sql() { psql -X -q -At -v ON_ERROR_STOP=1 "$@"; }

# list RUTA [opciones]: vacío si la carpeta aún no existe. Cualquier otro fallo es un fallo.
list() {
  local out code=0 errors
  errors=$(mktemp)
  out=$(rclone lsf "$@" 2> "$errors") || code=$?
  [ "$code" -eq 0 ] || [ "$code" -eq 3 ] || cat "$errors" >&2
  rm -f "$errors"
  case $code in
    0) [ -z "$out" ] || printf '%s\n' "$out" ;;
    3) ;;
    *) return 1 ;;
  esac
}

# Las copias completas: las que tienen manifiesto.
copies() { list copy:db -R --files-only --include '/*/manifest.tsv' | cut -d/ -f1 | sort; }

# Avisa fuera del VPS. No poder avisar no estropea la copia: que falte el aviso ya es la alarma.
ping() { [ -z "$1" ] || timeout "${PING_TIMEOUT:-30}" rclone copyurl --stdout "$1${2:-}" > /dev/null 2>&1 || log "No se ha podido avisar"; }
