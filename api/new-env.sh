#!/bin/sh
# Crea api/.env a partir de .env.example, con contraseñas al azar. No toca uno que ya exista.
# En Windows, desde Git Bash. Lo usa también la CI.
set -eu
cd "$(dirname "$0")"
[ ! -e .env ] || { echo "Ya existe .env: no se cambia"; exit 0; }
umask 077
while IFS= read -r line; do
  case "$line" in
    TRAVELER_S3_*ACCESS_KEY=) echo "${line}GK$(openssl rand -hex 12)" ;; # El formato de Garage.
    \#* | '' | *=?*) echo "$line" ;;
    *=) echo "$line$(openssl rand -hex 32)" ;;
  esac
done < .env.example > .env
echo "Creado .env"
