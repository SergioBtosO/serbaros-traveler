# Backend V1: despliegue, backups y auditoría

> **Aceptado** por el PO el 22-dic-2026 con ADR-010 (`TV2-001`, `D-95`). Revisado en el cierre de S08 (`D-111` a `D-116`). Siguen abiertas `P-6`, `P-10` y `P-18` ([índice](README.md#pueden-esperar-a-s09s12)). Los Dockerfiles, Compose y el pipeline son de S09 (`TV2-006`); los backups reales, de `TV2-018`.
> **Las cifras de memoria son estimaciones sin medir.** Nadie ha consultado el VPS para este documento.

## 1. Punto de partida

- Un VPS con 3,8 GB de RAM y 4 GB de swap, `Concurrent builds = 1` (S07).
- Coolify y tres webs estáticas con nginx, una por entorno.
- Las imágenes se compilan en el propio VPS.

## 2. Servicios por entorno

| Servicio               | `production`     | `staging`                         | `development`                |
| ---------------------- | ---------------- | --------------------------------- | ---------------------------- |
| Rama                   | `main`           | `staging`                         | `development`                |
| Web (nginx, ya existe) | Sí               | Sí                                | Sí                           |
| API NestJS             | Sí, una réplica  | Sí, una réplica                   | **Apagada por defecto**      |
| PostgreSQL             | Instancia propia | Instancia propia                  | Apagada por defecto          |
| Garage                 | Instancia propia | Instancia propia, volumen pequeño | En local, con Docker Compose |
| Nominatim              | Real             | Simulado                          | Simulado                     |
| Datos                  | Reales           | Sintéticos                        | Sintéticos                   |
| Cliente OIDC           | Propio           | Propio                            | Propio                       |

- **Nada se comparte entre entornos:** ni base de datos, ni bucket, ni claves, ni cliente OIDC.
- La API comparte dominio con la web, en `/api` (ADR-026): el proxy de Coolify debe dirigir esa ruta a la API antes que a nginx. El puerto S3 de Garage tiene dominio propio. PostgreSQL y la administración de Garage quedan en la red interna.
- **Cada bucket de Garage lleva su regla de CORS**, porque el almacén y la app usan dominios distintos: solo el origen de la app de ese entorno, métodos `PUT` y `GET`, y cabecera `Content-Type` ([05, §5](05-threat-model.md#cors-del-bucket)). En local, el origen es el del servidor de desarrollo.
  - Se aplica al crear el bucket, con un script versionado (`PutBucketCors`) y una clave de administración distinta de la que usa la API.
  - La documentación de Garage marca `PutBucketCors` como implementado, pero en las páginas consultadas no detalla el permiso necesario ni la respuesta al preflight `OPTIONS`. S09 lo comprueba con un navegador real.
  - El proxy de Coolify deja pasar `OPTIONS` y no añade sus propias cabeceras CORS: duplicadas, el navegador las rechaza.
- **El backend de `development` está apagado por defecto** (`D-113`) y se enciende para probar una rama. El trabajo diario del backend se hace en el equipo local.

## 3. Memoria

| Componente                           | Límite propuesto      |
| ------------------------------------ | --------------------- |
| Sistema y Docker                     | ~400 MB               |
| Coolify con sus servicios y su proxy | ~900 MB               |
| Tres webs nginx                      | ~50 MB                |
| `production`: API                    | 384 MB                |
| `production`: PostgreSQL             | 512 MB                |
| `production`: Garage                 | 192 MB                |
| `staging`: API                       | 256 MB                |
| `staging`: PostgreSQL                | 256 MB                |
| `staging`: Garage                    | 128 MB                |
| **Total**                            | **~3,1 GB**           |
| Añadir `development` completo        | +640 MB → **~3,7 GB** |

**Conclusiones:**

1. `production` y `staging` caben con poco margen: unos 700 MB. Los tres entornos completos a la vez, no.
2. **Compilar en el VPS es el mayor riesgo.** Un build de Angular o NestJS puede necesitar más de 1 GB y dejaría a PostgreSQL sin memoria. **Las imágenes se compilan en GitHub Actions** y Coolify solo las descarga (`D-113`). Incluye la web actual.
3. El swap amortigua picos, pero no debe sostener PostgreSQL de forma continua.
4. Cada contenedor lleva límite de memoria, para que un fallo no arrastre a los demás.
5. Si la medición real supera el 80 % de forma sostenida, hay que ampliar el VPS o llevar `staging` a otro sitio antes de abrir la V1.

**Hace falta medir antes de S09.** En el VPS, mejor durante un build:

```bash
free -m
docker stats --no-stream
df -h
```

Ajustes iniciales de PostgreSQL para 512 MB: `shared_buffers` 128 MB, `work_mem` 4 MB, `max_connections` 30 y un pool de 10 conexiones en la API. Se revisan con datos reales.

## 4. Backups

Objetivos propuestos: perder como mucho **24 h** de datos (RPO) y volver a funcionar en **4 h** (RTO).

| Qué               | Cómo                                                                                     | Cuándo                               | Se conserva             |
| ----------------- | ---------------------------------------------------------------------------------------- | ------------------------------------ | ----------------------- |
| PostgreSQL        | Copia programada de Coolify (`pg_dump`)                                                  | Cada noche y antes de cada migración | 7 diarias y 3 semanales |
| Objetos de Garage | Copia incremental y cifrada por la API S3, **después** del dump                          | Cada noche                           | Lo mismo                |
| Configuración     | Variables y secretos, en el gestor de contraseñas del PO                                 | Al cambiar                           | —                       |
| Lista de borrados | `removal_log`: ids de lo borrado y de los accesos reducidos, sin PII, al destino externo | **Con cada borrado**, con reintentos | 35 días                 |

- **La copia de Coolify no cubre los archivos.** Su documentación describe dumps de bases de datos, no de volúmenes. Garage necesita su propio proceso.
- **Se copian los objetos por la API S3, no el volumen en caliente:** así la copia sirve también para otro proveedor.
- **Un backup en el mismo VPS no protege de perderlo**, y tampoco guardarlo en el mismo Garage. Hace falta un destino externo (`P-10`). **Es la condición para aceptar Garage en un solo nodo, sin redundancia** (`D-112`).
- **El orden importa.** Primero la base de datos y luego los objetos. Como los archivos borrados esperan 7 días, todos los que cita el dump siguen existiendo al copiarlos.
- **La lista de borrados no puede esperar a la noche.** Los borrados que hay que repetir tras restaurar son los posteriores al último dump. Si el VPS se pierde antes de enviar alguno, ese dato reaparecería: es un riesgo residual de minutos, no de un día.
- Los dumps se cifran antes de salir. La clave se guarda fuera del VPS: sin ella no hay restauración.
- **Coolify omite la copia si la base de datos está parada.** Hay que avisar cuando falte una copia reciente, no solo cuando falle.

## 5. Restauración

1. Crear una base de datos y un bucket **nuevos**, con su regla de CORS (§2). Nunca se restaura encima de los actuales.
2. Restaurar el dump y después los objetos de la misma noche.
3. Volver a aplicar la lista de borrados, incluidos los accesos reducidos (expulsiones, salidas, bajadas de rol y desvinculaciones). **Solo lo posterior al dump**, en orden (véase abajo). Borrar todas las sesiones e intentos de acceso y revocar las invitaciones pendientes (ADR-026).
4. Comprobar: número de filas por tabla, que cada archivo `ready` existe y coincide con su SHA-256, los saldos de una muestra de viajes y que ningún viaje queda sin `owner`.
5. Apuntar la API a los nuevos recursos y verificar el estado y un inicio de sesión.
6. Guardar los antiguos hasta que el PO dé el visto bueno.

**Qué se reaplica (`D-115`, `D-116`).** Lo registrado desde **15 minutos antes del inicio del dump**: una transacción pudo empezar antes del dump y confirmarse después. Tres reglas evitan borrar de más:

- **Se omite lo que la copia ya refleja.** Si la fila restaurada es posterior al registro, no se toca. Se compara `occurred_at` con `trip_import.created_at` en un viaje subido, y con `updated_at` en una ficha o una membresía. Importa porque un viaje borrado y vuelto a subir conserva su `TripId`.
- **`account_deleted` solo borra la cuenta y sus accesos.** No ejecuta la regla de `D-93`: un viaje se borra únicamente si tiene su propio `trip_deleted`. Si no, podría borrarse el viaje de quien pasó a ser `owner` después del dump.
- **Lo ganado después del dump se pierde**, como el resto de datos. Quien entró o volvió después necesita otra invitación.

**Viajes sin `owner` (`D-116`).** La lista solo contiene pérdidas de acceso, no ascensos. Si Ana nombró `owner` a Bruno después del dump y luego salió, al restaurar Bruno vuelve a ser `editor` y nadie queda como `owner`. El paso 4 busca estos viajes. Se resuelven a mano **antes de abrir**, y cada cambio queda en la auditoría.

**Ensayos:** uno completo antes de la `1.0.0`, que mide el tiempo real, y después uno cada trimestre. Se registran en `docs/runbooks/`. Un backup que nunca se ha restaurado no cuenta como backup.

El ensayo de `production` contiene datos reales: se hace en un entorno aislado y se destruye al terminar.

## 6. Migraciones y despliegue

1. La CI comprueba y publica la imagen, etiquetada con el SHA del commit.
2. Copia previa de la base de datos.
3. La migración se ejecuta una vez, **antes** de arrancar la versión nueva y con un usuario distinto del de la API.
4. La API arranca y responde en su comprobación de estado. Si no, se mantiene la anterior.

- **Cambios en dos pasos:** primero se añade y se rellena; se elimina en una versión posterior. Así la versión anterior sigue funcionando y se puede volver atrás sin restaurar.
- Un error en los datos se corrige con otra migración. Restaurar es el último recurso, porque pierde lo escrito desde la copia.
- La web y la API se publican por separado y la PWA puede tardar en actualizarse: la API debe aceptar la versión anterior del cliente. Las condiciones son de `TV2-002`.
- El flujo de ramas no cambia: `feature` → `development` → `staging` → `main`.

## 7. Observabilidad mínima

- Dos comprobaciones: el proceso vive, y puede atender (PostgreSQL responde). Si fallan Garage, Nominatim o el proveedor OIDC, el servicio se considera degradado y no se reinicia. **Las dos son internas** (`D-115`): el proxy no las publica y no forman parte del contrato. El vigilante externo comprueba la web y que `GET /api/v1/me`, sin sesión, responde `401`.
- Alertas: servicio caído, disco por encima del 80 %, memoria por encima del 85 %, copia con más de 26 h, muchos `5xx` y muchos `403` o `404` de un mismo usuario (posible búsqueda de viajes ajenos).
- Un vigilante **externo** al VPS. Si se cae el VPS, algo de fuera tiene que avisar.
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
- Se escribe en la misma transacción que la acción. Si no se puede auditar, la acción no se guarda. Los accesos denegados se escriben aparte, porque no hay transacción que confirmar.
- El usuario de base de datos de la API puede insertar, pero no modificar ni borrar. La purga de los registros caducados usa otro usuario.
