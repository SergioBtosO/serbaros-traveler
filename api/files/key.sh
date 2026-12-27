#!/bin/sh
# Da de alta una clave del bucket: la de la API, que lee y escribe sin administrarlo (06, §2), o la de las
# copias, que solo lee (KEY_WRITES=false). La de administración no sale de aquí. Se puede repetir. Usa la API de administración de Garage, que es interna.
set -eu
: "${ADMIN_URL:?falta}" "${ADMIN_TOKEN:?falta}" "${S3_BUCKET:?falta}"
: "${S3_ACCESS_KEY:?falta}" "${S3_SECRET_KEY:?falta}"
name=${KEY_NAME:-traveler-api}
writes=${KEY_WRITES:-true}

case "$S3_ACCESS_KEY" in
  *[!A-Za-z0-9]*) echo "La clave de acceso solo puede llevar letras y números" >&2; exit 1 ;;
  GK?*) ;;
  *) echo "La clave de acceso debe empezar por GK" >&2; exit 1 ;;
esac
case "$S3_SECRET_KEY" in
  *[!0-9a-f]*) echo "El secreto debe ser hexadecimal: openssl rand -hex 32" >&2; exit 1 ;;
esac

# admin RUTA [JSON]. Los secretos van por la entrada estándar: como argumento se verían en la lista de procesos.
admin() {
  {
    printf 'header = "Authorization: Bearer %s"\nurl = "%s/v2/%s"\n' "$ADMIN_TOKEN" "$ADMIN_URL" "$1"
    [ -z "${2:-}" ] || printf 'header = "Content-Type: application/json"\ndata = "%s"\n' \
      "$(printf '%s' "$2" | sed 's/"/\\"/g')"
  } | curl --config - --silent --show-error --fail-with-body --retry 10 --retry-delay 1 --retry-connrefused
}

if admin "GetKeyInfo?id=$S3_ACCESS_KEY" > /dev/null 2>&1; then
  echo "La clave ya existe"
else
  admin ImportKey "{\"accessKeyId\":\"$S3_ACCESS_KEY\",\"secretAccessKey\":\"$S3_SECRET_KEY\",\"name\":\"$name\"}" \
    > /dev/null
fi
bucket=$(admin "GetBucketInfo?globalAlias=$S3_BUCKET" | tr -d ' \n' | sed -n 's/^{"id":"\([0-9a-f]*\)".*/\1/p')
[ -n "$bucket" ] || { echo "No existe el bucket $S3_BUCKET" >&2; exit 1; }
admin AllowBucketKey \
  "{\"bucketId\":\"$bucket\",\"accessKeyId\":\"$S3_ACCESS_KEY\",\"permissions\":{\"read\":true,\"write\":$writes,\"owner\":false}}" \
  > /dev/null
if [ "$writes" = true ]; then echo "La clave $name lee y escribe en $S3_BUCKET"; else echo "La clave $name solo lee en $S3_BUCKET"; fi
