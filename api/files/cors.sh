#!/bin/sh
# Aplica la regla de CORS del bucket (05, §5): solo el origen de la app de este entorno, PUT y GET,
# y Content-Type. Sustituye a la anterior, así que se puede repetir. Usa la API S3 estándar.
set -eu
: "${S3_URL:?falta}" "${S3_REGION:?falta}" "${S3_BUCKET:?falta}" "${APP_ORIGIN:?falta}"
: "${S3_ADMIN_ACCESS_KEY:?falta}" "${S3_ADMIN_SECRET_KEY:?falta}"

case "$APP_ORIGIN" in
  *'*'* | */ | *[!A-Za-z0-9:/.-]*) echo "APP_ORIGIN debe ser un origen exacto, sin * ni / final" >&2; exit 1 ;;
  https://?* | http://localhost:?*) ;;
  *) echo "APP_ORIGIN debe empezar por https://" >&2; exit 1 ;;
esac

# La clave va por la entrada estándar: como argumento se vería en la lista de procesos.
printf 'user = "%s:%s"\n' "$S3_ADMIN_ACCESS_KEY" "$S3_ADMIN_SECRET_KEY" |
  curl --config - --fail-with-body --silent --show-error \
    --retry 10 --retry-delay 1 --retry-all-errors \
    --aws-sigv4 "aws:amz:$S3_REGION:s3" \
    --request PUT --header 'Content-Type: application/xml' \
    --data "<CORSConfiguration><CORSRule><AllowedOrigin>$APP_ORIGIN</AllowedOrigin><AllowedMethod>PUT</AllowedMethod><AllowedMethod>GET</AllowedMethod><AllowedHeader>content-type</AllowedHeader><MaxAgeSeconds>600</MaxAgeSeconds></CORSRule></CORSConfiguration>" \
    "$S3_URL/$S3_BUCKET?cors="
echo "CORS aplicado a $S3_BUCKET para $APP_ORIGIN"
