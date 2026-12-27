# Runbook: copias y restauración del servidor

> Alcance: PostgreSQL y archivos de la V1 `1.0.0` (`TV2-018`). El diseño está en [06, §4 y §5](../architecture/backend/06-despliegue-backup-y-auditoria.md#4-backups). El respaldo que descarga cada persona desde la app es otra cosa: [restore.md](restore.md).
> **Sin probar con Google Drive ni en el VPS.** Está ensayado en local con los mismos scripts y otro destino. Corrige aquí lo que no coincida la primera vez.

## Cómo funciona

El recurso `backup` hace estas cosas. Lo que envía a Google Drive va cifrado con una clave que solo tienes tú:

- **Cada noche** (02:30 UTC): vuelca PostgreSQL, copia los archivos nuevos y comprueba que en la copia está cada archivo que cita la base de datos. Si algo falla, lo repite cada hora.
- **Cada minuto:** envía la lista de borrados pendientes, para poder repetirlos si se restaura.
- **Después de cada copia:** borra del servidor lo que ha cumplido su plazo ([04, §4](../architecture/backend/04-datos-privacidad-y-retencion.md#4-retención-y-borrado)).
- **Cada minuto:** comprueba que la web, la API y PostgreSQL responden, y la memoria y el disco del VPS.

Se guardan las copias de los últimos 7 días y una por semana hasta los 28. En Google Drive solo se ven nombres y contenidos cifrados.

## Primera vez

Lo hace el PO, una vez por entorno. Antes tienen que estar PostgreSQL y Garage ([deploy-api.md](deploy-api.md), pasos 2 y 4).

### 1. Google Drive

Usa una **cuenta de Google solo para esto**, con verificación en dos pasos. Los 15 GB gratuitos se comparten con Gmail y Fotos.

1. En [Google Cloud Console](https://console.cloud.google.com/), crea un proyecto **distinto para cada entorno**. El permiso va por aplicación: con uno solo, `development` podría borrar las copias de `production`.
2. Activa **Google Drive API**.
3. Configura la pantalla de consentimiento: usuarios externos y, como único permiso, `…/auth/drive.file`. Con él, el programa solo ve lo que él mismo crea.
4. Publica la aplicación (**Audience → Publish app**). **No la dejes en «Testing»:** el permiso caducaría a los 7 días y las copias se pararían.
5. Crea un cliente OAuth de tipo **Desktop app** y guarda su ID y su secreto.
6. En tu equipo, instala rclone y autoriza. Se abre el navegador: entra con la cuenta de las copias.

   ```powershell
   winget install Rclone.Rclone
   ```

   ```powershell
   rclone config create traveler drive scope=drive.file client_id=<ID> client_secret=<secreto>
   ```

   ```powershell
   rclone config show traveler
   ```

7. Copia el valor de `token`, con sus llaves, a `TRAVELER_BACKUP_GOOGLE_TOKEN`. Después bórralo de tu equipo:

   ```powershell
   rclone config delete traveler
   ```

No crees tú la carpeta en Drive: el programa no podría verla.

### 2. Avisos

En [Healthchecks.io](https://healthchecks.io/), crea estas comprobaciones y copia sus direcciones. El plan gratuito admite 20:

| Comprobación | Una por     | Periodo    | Margen     | Dónde va la dirección                              |
| ------------ | ----------- | ---------- | ---------- | -------------------------------------------------- |
| Copia        | Entorno     | 1 día      | 2 horas    | Recurso `backup`, `TRAVELER_BACKUP_PING_URL`       |
| Borrados     | Entorno     | 10 minutos | 20 minutos | Recurso `backup`, `TRAVELER_REMOVALS_PING_URL`     |
| Servicio     | Entorno     | 5 minutos  | 10 minutos | Recurso `backup`, `TRAVELER_SERVICE_PING_URL`      |
| API          | Entorno     | 5 minutos  | 10 minutos | Recurso de la API, `TRAVELER_ALERTS_PING_URL`      |
| Servidor     | VPS         | 5 minutos  | 10 minutos | `TRAVELER_SERVER_PING_URL`, en **un solo** entorno |
| Escaneo      | Repositorio | 1 semana   | 1 día      | GitHub, secreto de Actions `IMAGE_SCAN_PING_URL`   |

Solo reciben «hecho» o «fallo». Si se cae el VPS, dejan de recibirlo y te escriben. Qué hacer con cada aviso: [incidents.md](incidents.md).

Si apagas un entorno a propósito, pausa sus comprobaciones.

### 3. Coolify

1. **+ New**, con el repositorio y la rama del entorno. Build strategy **Compose**, Base Directory `/deploy/coolify` y Docker Compose Location `/docker-compose.backup.yml`.
2. **Desactiva Auto Deploy** y activa **Advanced → Connect to predefined network**. Sin dominio.
3. **Environment Variables:** las de [`env.backup.example`](../../deploy/coolify/env.backup.example).
4. **Guarda `TRAVELER_BACKUP_ENCRYPTION_KEY` fuera del VPS**, en tu gestor de contraseñas. Sin ella nadie puede leer las copias.
5. Despliega. La primera copia empieza sola. Los registros acaban en «Copia … terminada».

### Si PostgreSQL es anterior a `TV2-018`

Le falta el usuario de las copias. Créalo en su terminal con `psql -U postgres -d traveler`. `\password` te pide la contraseña, que va en `TRAVELER_BACKUP_DB_PASSWORD`:

```sql
CREATE ROLE traveler_backup LOGIN IN ROLE pg_read_all_data;
\password traveler_backup
GRANT CONNECT ON DATABASE traveler TO traveler_backup;
ALTER ROLE traveler_backup SET log_error_verbosity = 'terse';
ALTER ROLE traveler_backup SET log_min_error_statement = 'panic';
```

Hazlo antes de las migraciones `V11` y `V12`, que le dan el resto de sus permisos. Si ya se ejecutaron, añade:

```sql
GRANT UPDATE (sent_at, attempts) ON removal_log TO traveler_backup;
GRANT EXECUTE ON FUNCTION purge_expired() TO traveler_backup;
```

## Copia antes de migrar

En la terminal del servicio `backup`:

```bash
bash /backup/run.sh now
```

Espera a «terminada». `bash /backup/run.sh list` enumera las que hay.

## Si llega un aviso

Mira los registros del servicio `backup`.

| Mensaje                                                     | Qué significa y qué hacer                                                                                                                                                |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Ningún registro reciente                                    | El servicio o el VPS están parados                                                                                                                                       |
| `couldn't fetch token`                                      | Google ha retirado el permiso. Repite el punto 6 de [Google Drive](#1-google-drive) con el mismo cliente. Con otro distinto, el programa no vería las copias antiguas    |
| `pg_dump no ha terminado bien` o error de conexión          | PostgreSQL está parado, o ha cambiado su nombre o su contraseña                                                                                                          |
| `No se puede escribir en el destino`                        | El servicio no arranca y Docker lo reinicia. Mira la línea anterior: suele ser el permiso de Google o la red                                                             |
| `Faltan N archivos en el almacén` o `El almacén está vacío` | **Puede ser una pérdida de datos.** La copia anterior no se ha tocado. No vacíes ni recrees Garage hasta saber qué ha pasado                                             |
| `queda menos de 1 GB en el destino`                         | La copia está hecha. Libera sitio en la cuenta o amplíala. No se repite hasta la noche siguiente                                                                         |
| `la purga ha fallado`                                       | La copia está hecha. Mira la línea anterior. Con `permission denied`, falta el permiso de [aquí](#si-postgresql-es-anterior-a-tv2-018). Se repite con la copia siguiente |
| `No se han podido enviar los borrados`                      | Se reintenta cada minuto. Si dura, trátalo como el caso del permiso                                                                                                      |

## Restaurar

**Nunca encima de lo actual.** Se crean recursos nuevos y los antiguos se guardan hasta comprobar el resultado.

1. **Para la API.** Lo que se escriba desde ahora se perdería. Si PostgreSQL aún funciona, espera a que se envíen los últimos borrados.
2. Crea un PostgreSQL y un Garage nuevos, como en [deploy-api.md](deploy-api.md), pasos 2 y 4. **No ejecutes la migración:** la base de datos tiene que estar vacía.
3. En el VPS, por SSH, descarga la imagen y prepara un archivo con las variables. Bórralo al terminar.

   ```bash
   umask 077 && nano restore.env
   ```

   ```
   PGHOST=<contenedor nuevo de PostgreSQL>
   PGDATABASE=traveler
   PGUSER=postgres
   PGPASSWORD=<su contraseña de administrador>
   S3_ENDPOINT=http://<contenedor nuevo de Garage>:3900
   S3_BUCKET=traveler
   S3_ACCESS_KEY=<la de administración del Garage nuevo>
   S3_SECRET_KEY=<su secreto>
   BACKUP_REMOTE=drive:traveler-production
   BACKUP_PASSWORD=<TRAVELER_BACKUP_ENCRYPTION_KEY>
   GOOGLE_CLIENT_ID=<…>
   GOOGLE_CLIENT_SECRET=<…>
   GOOGLE_TOKEN=<…>
   ```

4. Restaura. Sin fecha, usa la última copia:

   ```bash
   docker run --rm --network coolify --env-file restore.env ghcr.io/sergiobtoso/traveler-backup:<SHA> restore
   ```

   Comprueba las filas de cada tabla, repite los borrados posteriores, cierra todas las sesiones, revoca las invitaciones pendientes, copia los archivos y verifica el SHA-256 de cada uno. Si algo no cuadra, termina con error.

5. **Viajes sin propietario.** Si los hay, termina con código `4` y enumera sus ids (`D-116`). Con la persona responsable, decide quién lo será y nómbralo antes de abrir:

   ```sql
   BEGIN;
   UPDATE trip_membership SET role = 'owner', version = version + 1, updated_at = now()
   WHERE trip_id = '<viaje>' AND user_id = '<cuenta>';
   INSERT INTO security_audit_event (trip_id, target_id, action, outcome)
   VALUES ('<viaje>', '<cuenta>', 'owner_restored', 'success');
   COMMIT;
   ```

6. Apunta la API y el recurso `backup` a los recursos nuevos. Despliega la misma versión de la API que hizo la copia, o una posterior.
7. Haz las comprobaciones de [un despliegue](deploy-api.md#comprobar-un-despliegue), entra con una cuenta y mira los saldos de algún viaje.
8. Borra `restore.env`. Guarda los recursos antiguos hasta dar el visto bueno.

Quien entró en un viaje después de la copia necesita otra invitación.

## Ensayos

Uno antes de la `1.0.0` y después uno cada trimestre. El de `production` lleva datos reales: hazlo en recursos aislados y destrúyelos al terminar.

En local, con datos sintéticos y Docker (en Windows, desde Git Bash). La CI lo repite en cada cambio de `api/`:

```bash
bash api/backup/rehearsal.sh
```

| Fecha       | Dónde                                   | Datos                           | Resultado                                                                                    |
| ----------- | --------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------- |
| 27-dic-2026 | Local, con un volumen en lugar de Drive | 5 viajes y 4 archivos ficticios | Superado. La restauración tardó 3 s: no sirve para estimar las 4 h de objetivo (RTO) del VPS |
| Pendiente   | `development`, con Google Drive         | Sintéticos                      |                                                                                              |
| Pendiente   | `production`, antes de abrir la V1      | Reales                          |                                                                                              |
