# Backend V1: despliegue, backups y auditoría

> **Aceptado** por el PO el 22-dic-2026 con ADR-010 (`TV2-001`, `D-95`). Revisado en el cierre de S08 (`D-111` a `D-116`) y con el cambio de stack (`D-117`, [ADR-027](../decisions/ADR-027-stack-backend-spring-boot.md)). `P-10` se cerró en S12 (`D-181`). La imagen, Compose y el pipeline ya existen (`TV2-006`); cómo desplegar, en el [runbook](../../runbooks/deploy-api.md). Las copias y la restauración, en [su runbook](../../runbooks/server-backup.md) (`TV2-018`).
> **Las cifras de memoria del VPS son estimaciones sin medir.** La API sí se ha medido en local (§3).

## 1. Punto de partida

- Un VPS con 3,8 GB de RAM y 4 GB de swap, `Concurrent builds = 1` (S07).
- Coolify y tres webs estáticas con nginx, una por entorno.
- Las imágenes de la web se compilan hoy en el propio VPS. GitHub Actions ya publica la suya (`D-113`), pero falta cambiar cada recurso de Coolify ([runbook](../../runbooks/deploy-api.md#pasar-la-web-a-la-imagen-de-github-actions)).
- Logto corre en Logto Cloud (`D-97`): no consume memoria del VPS.

## 2. Servicios por entorno

| Servicio               | `production`     | `staging`                         | `development`             |
| ---------------------- | ---------------- | --------------------------------- | ------------------------- |
| Rama                   | `main`           | `staging`                         | `development`             |
| Web (nginx, ya existe) | Sí               | Sí                                | Sí                        |
| API Spring Boot        | Sí, una réplica  | Sí, una réplica                   | Sí, una réplica (`D-117`) |
| PostgreSQL 18          | Instancia propia | Instancia propia                  | Instancia propia          |
| Garage                 | Instancia propia | Instancia propia, volumen pequeño | Igual que en `staging`    |
| Nominatim              | Real             | Simulado                          | Simulado                  |
| Datos                  | Reales           | Sintéticos                        | Sintéticos                |
| Cliente OIDC           | Propio           | Propio                            | Propio                    |

- **Nada se comparte entre entornos:** ni base de datos, ni bucket, ni claves, ni cliente OIDC.
- La API comparte dominio con la web, en `/api` (ADR-026): el proxy de Coolify debe dirigir esa ruta a la API antes que a nginx. El puerto S3 de Garage tiene dominio propio. PostgreSQL y la administración de Garage quedan en la red interna.
- **Cada bucket de Garage lleva su regla de CORS**, porque el almacén y la app usan dominios distintos: solo el origen de la app de ese entorno, métodos `PUT` y `GET`, y cabecera `Content-Type` ([05, §5](05-threat-model.md#cors-del-bucket)). En local, el origen es el del servidor de desarrollo.
  - Se aplica al crear el bucket, con un script versionado (`PutBucketCors`) y una clave de administración distinta de la que usa la API.
  - Es `api/files/cors.sh`. **Probado en local** con Garage `2.6.0` y Chromium (`TV2-006`): con URL firmadas, `PUT` y `GET` funcionan desde el origen permitido; `DELETE`, una cabecera `x-amz-*` y cualquier petición desde otro origen quedan bloqueados.
  - **La API usa otra clave (`TV2-016`),** que lee y escribe pero no administra el bucket: con ella, cambiar el CORS da `403`. La da de alta `api/files/key.sh` por la API de administración de Garage (puerto 3903). No se publica, pero en Coolify lo alcanzan los demás contenedores de la red común: lo protege su token, distinto en cada entorno.
  - En Coolify, Garage es un recurso propio: [docker-compose.files.yml](../../../deploy/coolify/docker-compose.files.yml) (`D-160`).
  - El proxy de Coolify deja pasar `OPTIONS` y no añade sus propias cabeceras CORS: duplicadas, el navegador las rechaza.
- **Los tres entornos están activos** (`D-117`, que cambia esa parte de `D-113`). Las tres webs, siempre. Los backends de `development` y `staging` pueden correr en el VPS mientras `production` siga en la Beta estática, sin backend. Cuándo apagar uno, en [§3](#contingencia).
- El trabajo diario del backend se hace en el equipo local, con Docker Compose.
- **El volumen de PostgreSQL 18 se monta en `/var/lib/postgresql`**, no en `/var/lib/postgresql/data`: la imagen oficial cambió la ruta en esa versión.

## 3. Memoria

Límites máximos de cada contenedor, no consumo real. Total del VPS: 3.800 MB.

| Componente           | `production` | `staging`    | `development` |
| -------------------- | ------------ | ------------ | ------------- |
| API                  | 512 MB       | 384 MB       | 384 MB        |
| PostgreSQL 18        | 512 MB       | 256 MB       | 256 MB        |
| Garage               | 192 MB       | 128 MB       | 128 MB        |
| Copias               | 256 MB       | 256 MB       | 256 MB        |
| **Backend completo** | **1.472 MB** | **1.024 MB** | **1.024 MB**  |

La base común suma **1.350 MB**: sistema y Docker, ~400; Coolify con sus servicios y su proxy, ~900; y las tres webs nginx, ~50.

| Backends encendidos                                  | Suma de límites | Del total | Margen        |
| ---------------------------------------------------- | --------------- | --------- | ------------- |
| `development` y `staging` (**fase actual**, `D-117`) | 3.398 MB        | 89 %      | 402 MB        |
| Solo `production`                                    | 2.822 MB        | 74 %      | 978 MB        |
| `production` y `staging`                             | 3.846 MB        | 101 %     | −46 MB        |
| **Los tres**                                         | **4.870 MB**    | **128 %** | **−1.070 MB** |

El límite de las copias es un tope para la noche: **medido en local (`TV2-018`)**, ocupa 60 MB al copiar 900 MB de archivos y 74 MB si a la vez vigila cada segundo, con otro destino en lugar de Google Drive. En `staging` y `development`, con datos sintéticos, basta encenderlo para los ensayos.

**Conclusiones:**

1. **Hoy caben los dos backends de prueba**, porque `production` sigue siendo una web estática.
2. **Los tres backends a la vez superan los 3,8 GB si cada uno llega a su límite.** El uso real debería ser menor, pero no se ha medido. Cuando `production` tenga backend, la decisión depende de esa medición.
3. **Compilar en el VPS es un riesgo mayor.** Un build de Angular o de Maven puede necesitar más de 1 GB y dejaría a PostgreSQL sin memoria. **Las imágenes se compilan en GitHub Actions** y Coolify solo las descarga (`D-113`). Incluye la web actual.
4. El swap amortigua picos, pero no debe sostener PostgreSQL ni la JVM de forma continua.
5. Cada contenedor lleva límite de memoria, para que un fallo no arrastre a los demás.

### JVM

| Opción                         | `production` (512 MB) | `staging` y `development` (384 MB) |
| ------------------------------ | --------------------- | ---------------------------------- |
| `-XX:MaxRAMPercentage`         | `50` (heap ~256 MB)   | `45` (heap ~173 MB)                |
| Fuera del heap                 | ~256 MB               | ~211 MB                            |
| `-XX:+UseSerialGC`             | Sí                    | Sí                                 |
| `-XX:+UseCompactObjectHeaders` | Sí                    | Sí                                 |

- Fuera del heap quedan metaspace, código compilado, hilos y memoria nativa. Por eso el heap no pasa de la mitad.
- **Medido en local (`TV2-006`),** con los límites de 384 y 256 MB: la API ocupa 186 MB en reposo y 211 MB con 40 clientes a la vez, y PostgreSQL, 54 MB. Sin reinicios. Aún no hay operaciones de negocio, así que se repite en S10.
- Los archivos se leen de Garage en flujo, sin cargarlos enteros en memoria: una foto llega a 15 MB. **Medido en local (`TV2-016`)** con la imagen y sus límites, al verificar ocho archivos de 15 MB a la vez: la API pasa de 262 a 271 MB (límite, 384) y Garage, de 16 a 36 MB (límite, 128).

### Medir en el VPS

**Pendiente:** hace falta tener los backends desplegados.

Se mide el **uso real de todo el VPS**, incluidos el sistema y Coolify. No se suman límites. Umbral: **80 %, unos 3.040 MB**.

| Momento               | Qué se mira                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------- |
| En reposo             | Todos los backends activos, tras una hora encendidos                                           |
| Con carga             | Peticiones simultáneas y una subida de 5 MB (`importTrip`)                                     |
| Durante un despliegue | La versión nueva y la anterior a la vez, si Coolify las solapa (sin comprobar), y la migración |

```bash
free -m
docker stats --no-stream
df -h
```

Con esos datos se decide **cuándo ampliar a 8 GB**. Como tarde, se decide antes de encender el backend de `production` junto a los otros dos, y siempre antes de abrir la V1 a usuarios reales.

### Contingencia

Apagar un backend de prueba es una medida **temporal**, no la configuración habitual. Se usa solo en dos casos:

1. **El uso real supera el 80 %.** Se apaga primero el de `development` y después el de `staging`, hasta ampliar el VPS.
2. **Se despliega `production`.** Si conviven dos API de 512 MB, `production` y `staging` suman 4.358 MB, más que el total. Con los dos backends de prueba apagados quedan 3.334 MB.

Las webs no se apagan en ningún caso.

Ajustes iniciales de PostgreSQL para 512 MB: `shared_buffers` 128 MB, `work_mem` 4 MB, `max_connections` 30 y un pool de 10 conexiones en la API. Con 256 MB hay que bajarlos: `shared_buffers` 64 MB. Se revisan con datos reales.

## 4. Backups

Objetivos propuestos: perder como mucho **24 h** de datos (RPO) y volver a funcionar en **4 h** (RTO).

| Qué               | Cómo                                                                                     | Cuándo                               | Se conserva                                   |
| ----------------- | ---------------------------------------------------------------------------------------- | ------------------------------------ | --------------------------------------------- |
| PostgreSQL        | `pg_dump` del recurso `backup`, cifrado (`api/backup`)                                   | Cada noche y antes de cada migración | Las de 7 días y una por semana, hasta 28 días |
| Objetos de Garage | Copia incremental y cifrada por la API S3, **después** del dump                          | Cada noche                           | Lo mismo                                      |
| Configuración     | Variables y secretos, en el gestor de contraseñas del PO                                 | Al cambiar                           | —                                             |
| Lista de borrados | `removal_log`: ids de lo borrado y de los accesos reducidos, sin PII, al destino externo | **Con cada borrado**, con reintentos | 35 días                                       |

- **Destino: Google Drive (`D-181`)**, con `rclone` y su cifrado: contenidos y nombres. Google no tiene la clave. Un recurso propio de Coolify hace las dos partes, porque la copia de Coolify no cubre los archivos ni cifra lo que envía.
- **Permisos mínimos.** En PostgreSQL, un usuario que lo lee todo y solo puede anotar qué borrados ha enviado y llamar a la purga; en Garage, una clave de solo lectura; en Google, solo lo que el programa ha creado. Las credenciales de Google no las tiene la API.
- **Riesgo aceptado (`D-185`):** quien controle el VPS puede también borrar las copias de Drive, porque el permiso que las crea puede borrarlas.
- **Una copia vale entera o no vale.** El volcado se comprueba antes y después de enviarlo, y al final se busca en la copia cada archivo que cita. El manifiesto se escribe lo último: sin él, la copia no aparece. Si en el almacén falta un archivo citado, se detiene sin tocar la copia anterior.
- **Se copian los objetos por la API S3, no el volumen en caliente:** así la copia sirve también para otro proveedor.
- **Un backup en el mismo VPS no protege de perderlo**, y tampoco guardarlo en el mismo Garage. Por eso hay un destino externo. **Es la condición para aceptar Garage en un solo nodo, sin redundancia** (`D-112`).
- **El orden importa.** Primero la base de datos y luego los objetos. Como los archivos borrados esperan 7 días, todos los que cita el dump siguen existiendo al copiarlos.
- **La lista de borrados no puede esperar a la noche.** Los borrados que hay que repetir tras restaurar son los posteriores al último dump. Si el VPS se pierde antes de enviar alguno, ese dato reaparecería: es un riesgo residual de minutos, no de un día.
- La clave de cifrado se guarda fuera del VPS: sin ella no hay restauración.
- **El aviso es la ausencia de aviso.** Cada copia buena avisa a un vigilante externo. Si no le llega, escribe al PO, también si se ha caído el VPS.
- **Los objetos borrados** se quedan en la copia 21 días más. Con los 7 que esperan en el almacén, suman los 28 (`D-111`).

## 5. Restauración

1. Crear una base de datos y un bucket **nuevos**, con su regla de CORS (§2). Nunca se restaura encima de los actuales.
2. Restaurar el dump y comprobar el número de filas de cada tabla.
3. Volver a aplicar la lista de borrados, incluidos los accesos reducidos (expulsiones, salidas, bajadas de rol y desvinculaciones). **Solo lo posterior al dump**, en orden (véase abajo). Borrar todas las sesiones e intentos de acceso y revocar las invitaciones pendientes (ADR-026).
4. Copiar los objetos que todavía se citan. Va después de los borrados (`D-184`) para que no vuelvan los de un viaje borrado.
5. Comprobar que cada archivo `ready` existe y coincide con su SHA-256, que ningún viaje queda sin `owner` y los saldos de una muestra de viajes.
6. Apuntar la API a los nuevos recursos y verificar el estado y un inicio de sesión.
7. Guardar los antiguos hasta que el PO dé el visto bueno.

Los pasos 2 a 5, salvo los saldos, los hace `api/backup/restore.sh`. **Repetir el borrado de una cuenta aún no está hecho:** si la lista trae alguno, se detiene. Lo añade `TV2-026`, que es quien los crea.

**Qué se reaplica (`D-115`, `D-116`).** Lo registrado desde **15 minutos antes del inicio del dump**: una transacción pudo empezar antes del dump y confirmarse después. Tres reglas evitan borrar de más:

- **Se omite lo que la copia ya refleja.** Si la fila restaurada es posterior al registro, no se toca. Se compara `occurred_at` con `trip_import.created_at` en un viaje subido, y con `updated_at` en una ficha o una membresía. Importa porque un viaje borrado y vuelto a subir conserva su `TripId`.
- **`account_deleted` solo borra la cuenta y sus accesos.** No ejecuta la regla de `D-93`: un viaje se borra únicamente si tiene su propio `trip_deleted`. Si no, podría borrarse el viaje de quien pasó a ser `owner` después del dump.
- **Lo ganado después del dump se pierde**, como el resto de datos. Quien entró o volvió después necesita otra invitación.

**Viajes sin `owner` (`D-116`).** La lista solo contiene pérdidas de acceso, no ascensos. Si Ana nombró `owner` a Bruno después del dump y luego salió, al restaurar Bruno vuelve a ser `editor` y nadie queda como `owner`. El paso 5 busca estos viajes. Se resuelven a mano **antes de abrir**, y cada cambio queda en la auditoría.

**Ensayos:** uno completo antes de la `1.0.0`, que mide el tiempo real, y después uno cada trimestre. Se registran en el [runbook](../../runbooks/server-backup.md#ensayos). Con datos sintéticos, la CI hace uno en cada cambio de `api/`. Un backup que nunca se ha restaurado no cuenta como backup.

El ensayo de `production` contiene datos reales: se hace en un entorno aislado y se destruye al terminar.

## 6. Migraciones y despliegue

1. La CI genera el código de jOOQ, ejecuta las pruebas y crea el JAR **en el runner**, donde Testcontainers tiene Docker. Después construye la imagen multi-stage a partir de ese JAR (`-Djarmode=tools`), la arranca, busca vulnerabilidades y la publica en GHCR, etiquetada con el SHA del commit y con el nombre del entorno.
2. Copia previa de la base de datos.
3. La migración de Flyway se ejecuta una vez, **antes** de arrancar la versión nueva, con la misma imagen y con un usuario distinto del de la API. **En la API, Flyway va desactivado** (`spring.flyway.enabled=false`): por defecto migraría al arrancar. El comando es `java -jar traveler-api.jar migrate`, con `TRAVELER_DB_MIGRATOR_PASSWORD`; los dos usuarios los crea antes `api/db/01-roles.sh` (`TV2-005`). Si falla, PostgreSQL deshace la migración entera y termina con error.
4. La API arranca y responde en su comprobación de estado. Si la migración falla, la nueva no arranca. **Sin comprobar en Coolify:** si mantiene la anterior mientras tanto o hay un corte breve.

- **Al desplegar `production` se apagan antes los backends de prueba** ([§3](#contingencia)).
- **Cambios en dos pasos:** primero se añade y se rellena; se elimina en una versión posterior. Así la versión anterior sigue funcionando y se puede volver atrás sin restaurar. Única excepción: `V10` (`D-162`), anterior al primer despliegue.
- Un error en los datos se corrige con otra migración. Restaurar es el último recurso, porque pierde lo escrito desde la copia.
- La web y la API se publican por separado y la PWA puede tardar en actualizarse: la API debe aceptar la versión anterior del cliente. Las condiciones son de `TV2-002`.
- El flujo de ramas no cambia: `feature` → `development` → `staging` → `main`.

## 7. Observabilidad mínima

- Dos comprobaciones: el proceso vive, y puede atender (PostgreSQL responde). Si fallan Garage, Nominatim o el proveedor OIDC, el servicio se considera degradado y no se reinicia. **Las dos son internas** (`D-115`): el proxy no las publica y no forman parte del contrato. Desde el dominio público se comprueba la web y que `GET /api/v1/me`, sin sesión, responde `401`.
- Las sirve Actuator en un **puerto aparte** (`management.server.port`), que ni el proxy ni Docker publican. La comprobación de «puede atender» incluye PostgreSQL y excluye Garage, Nominatim y Logto. Ningún otro endpoint de Actuator queda abierto sin necesidad.
- Alertas: servicio caído, disco por encima del 80 %, memoria por encima del 85 %, copia con más de 26 h, muchos `5xx` y muchos `403` o `404` de un mismo usuario (posible búsqueda de viajes ajenos).
- **Quién mira qué** (`D-189`). El servicio de copias, cada minuto: la web, la API, PostgreSQL, la memoria y el disco. La API, cada 5 minutos: 10 respuestas `5xx`, o 50 `403` o `404` a una cuenta. Los límites son de partida: se ajustan con uso real.
- Un vigilante **externo** al VPS, Healthchecks.io, escribe si le dicen que algo falla o si dejan de decirle que va bien. Así también avisa si se cae el VPS. No detecta un corte que solo impida entrar desde fuera.
- **Cada semana** se buscan vulnerabilidades en las imágenes publicadas (`.github/workflows/image-scan.yml`, `D-190`).
- Qué hacer con cada aviso, en el [runbook de incidentes](../../runbooks/incidents.md).
- Los logs siguen las reglas de [04, §5](04-datos-privacidad-y-retencion.md#5-logs).

## 8. Auditoría básica

Es distinta de la bitácora del viaje. La **bitácora** es para el grupo, se recorta a 50 entradas y se puede borrar. La **auditoría** es para investigar un incidente: solo admite altas y no se ve en la app.

| Se audita  | Acciones                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Acceso     | Primera entrada de una cuenta, borrado de cuenta y accesos denegados con `403`; cerrar todas las sesiones y cierres avisados por el proveedor (ADR-026) |
| Membresías | Invitar, aceptar, revocar, cambiar rol, proponer, confirmar o rechazar un vínculo, desvincular, expulsar y salir                                        |
| PII        | Leer, cambiar o borrar la ficha de otra persona                                                                                                         |
| Finanzas   | Cambiar tasas, cerrar o reabrir el fondo; crear y borrar pagos y aportes                                                                                |
| Viaje      | Aprobar o reabrir la puerta, cambiar la ruta de agenda, dar de baja, subir y borrar el viaje                                                            |
| Operación  | Restauraciones y reaplicación de borrados                                                                                                               |

- Cada registro guarda quién, qué, cuándo, sobre qué id, resultado y `correlationId`. **Nunca** valores, importes ni nombres.
- Se escribe en la misma transacción que la acción. Si no se puede auditar, la acción no se guarda. Los accesos denegados se escriben aparte, porque no hay transacción que confirmar: la acción es la capacidad que faltaba (`membership_manage`) y el resultado, `denied`. Solo los `PERMISSION_DENIED` de un miembro; un `CSRF_REJECTED` no se guarda, porque cualquiera podría llenar la tabla sin tener cuenta.
- El usuario de base de datos de la API puede insertar, pero no modificar ni borrar. Los caducados los borra `purge_expired()`, que la API no puede ejecutar.
