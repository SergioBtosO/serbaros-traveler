#!/bin/sh
# Crea los dos usuarios de Traveler en una instancia vacía de PostgreSQL. Se ejecuta una vez, como
# administrador, antes de la primera migración. En la imagen oficial basta con montarlo en
# /docker-entrypoint-initdb.d/.
#
#   traveler_migrator  dueño de la base de datos; solo lo usa la migración.
#   traveler_api       el de la API; sus permisos los da la migración V8.
# Sin «-u»: si el archivo no es ejecutable, la imagen lo carga dentro de su propio script.
set -e
: "${TRAVELER_MIGRATOR_PASSWORD:?falta}" "${TRAVELER_API_PASSWORD:?falta}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv migrator_password TRAVELER_MIGRATOR_PASSWORD
\getenv api_password TRAVELER_API_PASSWORD
CREATE ROLE traveler_migrator LOGIN PASSWORD :'migrator_password';
CREATE ROLE traveler_api LOGIN PASSWORD :'api_password';
SELECT current_database() AS db \gset
ALTER DATABASE :"db" OWNER TO traveler_migrator;
REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO traveler_api;
-- Por defecto, PostgreSQL escribe en su log la fila rechazada y la sentencia, con datos personales (04, §5).
-- Son ajustes de administrador: estos dos usuarios no pueden deshacerlos.
ALTER ROLE traveler_migrator SET log_error_verbosity = 'terse';
ALTER ROLE traveler_migrator SET log_min_error_statement = 'panic';
ALTER ROLE traveler_api SET log_error_verbosity = 'terse';
ALTER ROLE traveler_api SET log_min_error_statement = 'panic';
SQL
