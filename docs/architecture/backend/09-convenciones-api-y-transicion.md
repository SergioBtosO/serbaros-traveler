# Backend V1: convenciones de la API y transición

> **Aceptado** por el PO el 22-dic-2026 (`TV2-002`, `D-110`). Acompaña a [`traveler-v1.yaml`](../../../api/openapi/traveler-v1.yaml), que es el contrato. Si discrepan, manda el YAML. Revisado en el cierre de S08 (`D-115`, `D-116`). Decisiones: `D-102` a `D-116` en [S08-decisiones-po.md](../../agent-work/S08-decisiones-po.md).

## 1. Convenciones

### Rutas y versión

| Prefijo       | Qué contiene                               | Versión                                                                  |
| ------------- | ------------------------------------------ | ------------------------------------------------------------------------ |
| `/api/v1/*`   | Toda la API de datos, también `/api/v1/me` | En la ruta. Una ruptura crea `/api/v2` ([§7](#7-evolución-sin-rupturas)) |
| `/api/auth/*` | Entrar, salir y el aviso de Logto          | Sin versión: la URL de vuelta está registrada en Logto                   |

- La web y la API comparten origen. **No hay CORS.**
- Son comandos, no `PUT` del agregado completo (ADR-010). Un `PUT` de una parte, como `/plan/agenda-route`, sustituye solo esa parte.
- Los ids son UUID que genera el cliente (ADR-019). Los genera el servidor cuando el cliente no puede saber cuántos hacen falta: paradas de una ruta copiada, contenido de un viaje duplicado, partidas de la ruta y aportes del déficit.
- Las comprobaciones de estado del servidor (proceso vivo y listo) son internas: el proxy no las publica y **no están en el contrato** ([06, §7](06-despliegue-backup-y-auditoria.md#7-observabilidad-mínima)).
- El orden de las listas de integrantes, paradas, aportes y participantes tiene significado: decide quién recibe el céntimo sobrante.

### Cabeceras

| Cabecera                   | Cuándo                                                   | Si falta                                            |
| -------------------------- | -------------------------------------------------------- | --------------------------------------------------- |
| `X-Traveler-Client`        | Toda petición que cambia algo, salvo el aviso de Logto   | `403 CSRF_REJECTED`                                 |
| `Origin`, `Sec-Fetch-Site` | Las pone el navegador; la app no puede escribirlas       | Reglas de [07, §3](07-identidad-y-sesiones.md#csrf) |
| `If-Match`                 | Cambios sobre un agregado con versión                    | `400 PRECONDITION_REQUIRED`                         |
| `If-None-Match: *`         | Primera escritura de un recurso cuya `version` es `null` | `400 PRECONDITION_REQUIRED`                         |
| `Idempotency-Key`          | Altas                                                    | `400 IDEMPOTENCY_KEY_REQUIRED`                      |
| `Content-Digest`           | Solo la subida única                                     | `400 REQUEST_INVALID`                               |

**`Cache-Control: no-store` va en todas las respuestas**, no solo en las que llevan PII o archivos. La copia offline es IndexedDB, con sus propias reglas; la caché HTTP no guarda nada.

### Versiones y conflictos

1. El cliente lee un agregado y guarda su `version`.
2. Al cambiarlo envía `If-Match: "7"`. **Forma el valor con el campo `version` del cuerpo**, no copiando el `ETag`: un proxy que comprime puede alterarlo.
3. El servidor guarda y devuelve `8`. Si la versión ya no era `7`, responde **`409 VERSION_CONFLICT`** con el tipo de agregado y su versión actual, y no guarda nada.

> En HTTP, un `If-Match` que falla suele responder `412`. Aquí es **siempre `409`** (`D-82`). Ningún cliente ni proxy debe esperar un `412`.

| Versión          | Qué comparte                                                                                                    |
| ---------------- | --------------------------------------------------------------------------------------------------------------- |
| `Trip`           | Definición, meta, portada, datos solicitados, integrantes, orígenes y subgrupos                                 |
| `TripPlan`       | Rutas, paradas, países, presupuesto y estilo                                                                    |
| `BookingGate`    | Comprobaciones, aprobación y lista de tareas                                                                    |
| `CommonFund`     | Cierre y todos los aportes                                                                                      |
| Una por elemento | Partida, entrada de agenda, experiencia, pago, membresía, invitación, ficha de datos personales, tasas y cuenta |
| **Sin versión**  | Mi ruta en edición, historial, notificaciones vistas y archivos                                                 |

- **El `ETag` no sirve para la caché.** La API no responde `304`: hay datos que cambian sin que suba la versión, como lo gastado del fondo o el rol de quien consulta.
- **`version: null`** significa que nadie lo ha guardado todavía. Ocurre en el fondo, las tasas, las experiencias y las fichas de datos personales. La primera escritura lleva `If-None-Match: *`.
- **La versión nunca retrocede.** Restablecer las tasas, vaciar una experiencia o borrar una ficha deja la fila vacía con la versión siguiente. Si se borrara, una petición antigua con `If-Match: "1"` podría acertar por casualidad.
- `syncRouteBookings`, `leaveTrip` y `clearActivity` no llevan versión: bloquean el viaje y repetirlas no cambia nada.

### Altas repetidas

`Idempotency-Key` es un UUID nuevo por intención y **el mismo en cada reintento**. Vale 24 horas y es de cada cuenta.

| Caso                                   | Respuesta                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------ |
| Misma clave y misma petición           | El mismo código, con `Idempotency-Replayed: true` y el **estado actual** del recurso |
| Misma clave y otra petición            | `422 IDEMPOTENCY_KEY_REUSED`                                                         |
| Se hizo, pero alguien lo borró después | `409 IDEMPOTENT_RESULT_GONE`                                                         |
| Otra clave con un id ya usado          | `409 ID_ALREADY_EXISTS`                                                              |

No se guarda la respuesta original, porque podría contener PII. Por eso el token de una invitación solo se entrega la primera vez. «Misma petición» es la misma operación, ruta, cuerpo y precondición.

**Solo gasta la clave una petición guardada.** Tras un `4xx` o un `5xx` no queda registrada: después de un `409`, la persona revisa el cambio y se puede enviar con la versión nueva y la misma clave.

### Orden de las comprobaciones

1. Formato y origen (`400`, `403 CSRF_REJECTED`, `413`).
2. Sesión (`401`).
3. Membresía (`404`) y capacidad (`403`).
4. Idempotencia.
5. Versión y `balanceRevision` (`409`).
6. Reglas del dominio (`409` o `422`).

**La idempotencia va antes que la versión.** Al revés, reintentar un aporte que sí se guardó daría un conflicto con uno mismo. Los pasos 3 a 6 ocurren en la misma transacción, salvo en `duplicateTrip`: los archivos se copian entre el paso 4 y la transacción, que repite las comprobaciones ([01, §4](01-modulos-y-ownership.md#4-transacciones-y-concurrencia)).

### Balance y dinero

- `getTripBalance` devuelve **`balanceRevision`**, un valor opaco que resume partidas, pagos, fondo y viaje ([01, §4](01-modulos-y-ownership.md)). Las tasas del viaje no entran: solo mueven lo previsto, no los saldos. `registerPayment` y `settleFundDeficit` lo exigen. Si alguien movió dinero entretanto, responden `409 BALANCE_CHANGED`.
- Hacen falta las dos protecciones: la clave evita duplicar un pago al reintentar, y `balanceRevision` evita que dos personas paguen la misma deuda.
- **Importes:** `{ "amountMinor": 13000, "currency": "EUR" }`. Enteros con **escala 2 en las 12 monedas**: 5.000 COP son `500000`. Nunca decimales.
- **Tasas:** texto `"num/den"`, sin simplificar. En `exchange-rates` son unidades por 1 EUR; en `appliedRate`, el factor que convierte el importe a EUR, es decir, la inversa.
- **`appliedRate` lo pone el servidor** al crear o al cambiar el coste. El cliente no puede enviarlo, salvo en la subida única. En una partida, `null` es «sin tasa sellada»: un gasto real se calcula con `legacy-2026-11` y uno previsto, con las tasas actuales del viaje, como en la Beta.
- **`null` no es 0.** Una tarifa `null` usa la estimación; a 0 es alojamiento gratuito.
- **`D-70`:** con `routeApproved = false` no se registran ni borran pagos o aportes, no se confirma un aporte pendiente, no se cubre el déficit y no se cierra el fondo (`409 ROUTE_NOT_APPROVED`). Sí se puede añadir gastos y reabrir el fondo.

### Fechas, textos y listas

- **Instantes** en UTC con `Z`; **fechas** `2027-04-10` y **horas** `10:00`, sin zona: son las del lugar del viaje.
- Los campos obligatorios que no aplican van a `null`; no se omiten. Una petición con campos desconocidos se rechaza (`400`). Una respuesta puede ganar campos nuevos.
- Los textos se recortan por los extremos. **Nunca se acortan en silencio.**
- **Referencias a paradas:** al editar solo se validan las que cambian ([02, §9](02-modelo-relacional.md#9-referencias-blandas)). Una parada ya borrada no impide editar lo demás.
- **Varias partidas por parada:** `sourceKey` no es único. Solo sirve para que la sincronización no genere otra (RN-40).
- **Paginación por cursor:** `?limit=50&cursor=…`, con 200 como máximo. `nextCursor: null` marca el final. El cursor es opaco y no lleva PII. El orden es estable, pero un cambio a mitad puede no verse hasta la siguiente lectura.

### Datos sensibles

- La PII de los integrantes solo sale por `/personal-data`. Cualquier miembro puede leer, cambiar y **borrar** la suya, aunque el viaje tenga campos obligatorios; un `owner`, la de cualquiera. No aparece en el viaje, en los listados, en los errores ni en la copia offline.
- El correo de un miembro solo sale en `pendingLink`, solo para un `owner` y solo mientras el vínculo está pendiente. El campo se omite para los demás. **Nunca es un error ni una pista**: quien no es `owner` no sabe si hay propuesta.
- El token de invitación viaja en el cuerpo. No se guarda en logs, ni tampoco el texto buscado en `places/search`, las URL firmadas o el `logout_token`. El proxy debe registrar la ruta **sin la cadena de consulta**.

### Archivos

1. `requestUpload` comprueba permiso, tipo y tamaño, y devuelve una URL `PUT` de 5 minutos.
2. El navegador envía el archivo a S3, sin cookies y con el `Content-Type` indicado.
3. `verifyUpload` comprueba el contenido y lo deja en `ready`.
4. El archivo se enlaza con su operación: portada, foto o recibo. Si no se enlaza en 24 horas, se borra.

**Un archivo, un solo enlace.** Citarlo en otra entidad, o en un uso distinto de su `purpose`, da `422 FILE_NOT_ALLOWED`. Repetir el mismo enlace no es un error.

Desenlazar es borrar: el objeto se elimina después ([04, §4](04-datos-privacidad-y-retencion.md#4-retención-y-borrado)). No hay una operación para borrar un archivo suelto.

## 2. Errores

Todos son `application/problem+json` (RFC 9457):

```json
{
  "type": "urn:traveler:problem:VERSION_CONFLICT",
  "title": "Alguien lo ha cambiado",
  "status": 409,
  "code": "VERSION_CONFLICT",
  "correlationId": "00000000-0000-4000-8000-000000000999",
  "aggregate": { "type": "TripPlan", "id": "00000000-0000-4000-8000-000000000001", "currentVersion": 13 }
}
```

- **El cliente decide por `code`**, nunca por `title` ni `detail`. Un `code` desconocido se trata según su `status`.
- Ningún error incluye valores recibidos, nombres, correos ni ids de otros viajes. Los títulos de `blockingTrips` son viajes de los que la persona es `owner`.
- **`409` o `422`:** `409` si la misma petición podría valer con otro estado del servidor; `422` si lo que falla es su contenido.
- Las navegaciones de `/api/auth` no muestran JSON: vuelven a la app con `?authError=`, que vale `LOGIN_FAILED`, `LOGIN_EXPIRED`, `REAUTH_FAILED`, `PROVIDER_UNAVAILABLE` o `SESSION_EXPIRED`.
- Cada operación enumera sus códigos en `x-traveler-problem-codes`.

| `code`                         | `status` | Cuándo                                                                                                                                                       | Qué hace el cliente                                                         |
| ------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `REQUEST_INVALID`              | 400      | El cuerpo, un parámetro o una cabecera no cumplen el esquema. `errors` señala los campos                                                                     | Marca los campos. No reintenta                                              |
| `PRECONDITION_REQUIRED`        | 400      | No llega `If-Match` (ni `If-None-Match` donde se admite), o llegan las dos                                                                                   | Es un fallo de la app: lo registra                                          |
| `IDEMPOTENCY_KEY_REQUIRED`     | 400      | Un alta sin `Idempotency-Key`                                                                                                                                | Es un fallo de la app: lo registra                                          |
| `CONTENT_DIGEST_MISMATCH`      | 400      | El SHA-256 de `Content-Digest` no es el del cuerpo                                                                                                           | Reintenta una vez                                                           |
| `LOGOUT_TOKEN_INVALID`         | 400      | El `logout_token` no supera la validación                                                                                                                    | Solo lo recibe Logto                                                        |
| `SESSION_EXPIRED`              | 401      | La sesión caducó, no existe o no llega la cookie                                                                                                             | **Bloquea** la copia offline y pide entrar                                  |
| `SESSION_REVOKED`              | 401      | La sesión se revocó                                                                                                                                          | **Borra** la copia offline y pide entrar                                    |
| `CSRF_REJECTED`                | 403      | Falla `Origin`, `Sec-Fetch-Site` o `X-Traveler-Client`                                                                                                       | No reintenta. Pide recargar la app                                          |
| `PERMISSION_DENIED`            | 403      | Es miembro, pero su rol no llega. También un registro de otra persona (`D-90`) o la PII de otra ficha; no revela si hay datos                                | Recarga el viaje, porque su rol pudo cambiar                                |
| `REAUTH_REQUIRED`              | 403      | No se ha identificado en los últimos 10 minutos para borrar la cuenta                                                                                        | Navega a `/api/auth/login?purpose=reauth`                                   |
| `TRIP_NOT_FOUND`               | 404      | El viaje no existe o no es miembro. No se distinguen                                                                                                         | **Borra ese viaje** de la copia offline                                     |
| `RESOURCE_NOT_FOUND`           | 404      | El viaje existe, pero el elemento no                                                                                                                         | Recarga el viaje. **No borra la copia**                                     |
| `INVITATION_NOT_VALID`         | 404      | No existe, caducó, se usó o se revocó. No se distinguen                                                                                                      | Pide otra invitación                                                        |
| `VERSION_CONFLICT`             | 409      | `If-Match` no es la versión actual, o con `If-None-Match: *` ya existe                                                                                       | Recarga el agregado y pide repetir el cambio. Nunca lo repite solo          |
| `BALANCE_CHANGED`              | 409      | `balanceRevision` ya no es la actual                                                                                                                         | Recarga el balance y pide confirmar otra vez                                |
| `ID_ALREADY_EXISTS`            | 409      | Un alta usa un id ocupado, con otra clave de idempotencia                                                                                                    | Recarga. Si es suyo, ya está guardado                                       |
| `IDEMPOTENT_RESULT_GONE`       | 409      | Se repite un alta ya hecha, pero alguien borró el elemento                                                                                                   | Recarga. No lo crea otra vez sin preguntar                                  |
| `ACCOUNT_SOLE_OWNER`           | 409      | Borraría la cuenta de la única `owner` de un viaje con más miembros. `blockingTrips` los lista                                                               | Lleva a esos viajes para nombrar a otro `owner`                             |
| `ACCOUNT_IMPACT_CHANGED`       | 409      | `impactRevision` ya no es la actual                                                                                                                          | Vuelve a mostrar la consulta previa                                         |
| `LAST_OWNER_REQUIRED`          | 409      | Salir, expulsar o bajar de rol dejaría el viaje sin `owner`                                                                                                  | Pide nombrar antes a otro                                                   |
| `MEMBER_LINK_CHANGED`          | 409      | La propuesta ya no es la que vio, o la ficha o la cuenta ya están vinculadas                                                                                 | Recarga los accesos                                                         |
| `MEMBER_HAS_REFERENCES`        | 409      | Tiene partidas, pagos o aportes                                                                                                                              | Ofrece darlo de baja                                                        |
| `TRIP_MEMBERS_LIMIT`           | 409      | Pasaría de 99 activos o de 500 en total                                                                                                                      | Lo explica                                                                  |
| `COLLECTION_LIMIT_REACHED`     | 409      | Pasaría de un máximo del viaje o del espacio de la cuenta ([§6](#6-límites))                                                                                 | Lo explica                                                                  |
| `ORIGIN_DUPLICATED`            | 409      | Ya hay un origen igual                                                                                                                                       | Usa el existente                                                            |
| `ROUTE_LIMIT_REACHED`          | 409      | El viaje ya tiene 3 rutas                                                                                                                                    | Lo explica                                                                  |
| `ROUTE_LAST_CANNOT_BE_DELETED` | 409      | Se intenta borrar la última                                                                                                                                  | Lo explica                                                                  |
| `ROUTE_NOT_APPROVED`           | 409      | Se mueve dinero con `routeApproved = false` (`D-70`)                                                                                                         | Muestra «Borrador provisional» y lleva a la aprobación                      |
| `BOOKING_NO_ROUTE`             | 409      | No hay ruta de la que sacar partidas                                                                                                                         | Lleva al Planner                                                            |
| `BOOKING_DATES_REQUIRED`       | 409      | Se aprueba un viaje sin fechas                                                                                                                               | Pide las fechas                                                             |
| `PAYMENT_NEEDS_TWO_MEMBERS`    | 409      | Hay menos de 2 integrantes (RN-60)                                                                                                                           | Lo explica                                                                  |
| `CONTRIBUTION_NOT_PENDING`     | 409      | Se confirma un aporte que no está pendiente                                                                                                                  | Recarga el fondo                                                            |
| `FUND_NO_DEFICIT`              | 409      | No hay nada que cubrir                                                                                                                                       | Recarga el fondo                                                            |
| `FUND_DEFICIT_NO_CONTRIBUTORS` | 409      | Se reparte el déficit y no hay aportantes                                                                                                                    | Pide quién lo adelantó                                                      |
| `FILE_NOT_READY`               | 409      | Se enlaza o descarga un archivo sin verificar, o se verifica sin haber llegado                                                                               | Termina la subida                                                           |
| `IMPORT_NOT_AVAILABLE`         | 409      | El id existe y no es miembro. Sin título, dueño ni fechas                                                                                                    | Ofrece pedir invitación o subirlo como copia                                |
| `PAYLOAD_TOO_LARGE`            | 413      | Más de 256 KB, o de 5 MB en `importTrip`                                                                                                                     | Pide reducir                                                                |
| `IDEMPOTENCY_KEY_REUSED`       | 422      | La misma clave con otra operación u otro contenido                                                                                                           | Es un fallo de la app: genera otra clave                                    |
| `REFERENCE_INVALID`            | 422      | El cuerpo cita un integrante, parada, ruta, origen o archivo que no es del viaje. Una parada que ya estaba guardada y no cambia no se comprueba              | Recarga el viaje                                                            |
| `TRIP_DEFINITION_INVALID`      | 422      | Fechas al revés o mínimo de integrantes mayor que el máximo                                                                                                  | Marca los campos                                                            |
| `MEMBER_FIELD_REQUIRED`        | 422      | El viaje exige un dato personal que no llega (RN-11)                                                                                                         | Marca los campos                                                            |
| `STOP_HAS_NO_LEG`              | 422      | Se conecta o separa la primera parada                                                                                                                        | Recarga el plan                                                             |
| `STOP_INDEX_OUT_OF_RANGE`      | 422      | `index` no existe en la ruta                                                                                                                                 | Recarga el plan                                                             |
| `BOOKING_PAYER_INACTIVE`       | 422      | Alguien de baja pasa a ser el pagador                                                                                                                        | Pide otro pagador                                                           |
| `BOOKING_PARTICIPANT_INACTIVE` | 422      | Alguien de baja entra en un reparto nuevo                                                                                                                    | Quita a esa persona                                                         |
| `BOOKING_SPLIT_INVALID`        | 422      | Los participantes no coinciden o los importes no suman el total                                                                                              | Marca el reparto                                                            |
| `BOOKING_DATES_INVALID`        | 422      | `endDate` es anterior a `startDate`                                                                                                                          | Marca los campos                                                            |
| `PAYMENT_SAME_MEMBER`          | 422      | `from` es igual a `to`                                                                                                                                       | Marca los campos                                                            |
| `FUND_MEMBER_INACTIVE`         | 422      | Aporta alguien de baja                                                                                                                                       | Pide otra persona                                                           |
| `FILE_NOT_ALLOWED`             | 422      | Tipo o tamaño no permitidos para ese uso, el contenido no es lo que dice, el archivo ya está enlazado a otra entidad o se subió para otro uso                | Pide otro archivo                                                           |
| `IMPORT_BUNDLE_INCONSISTENT`   | 422      | Hay referencias internas rotas o un mismo archivo citado dos veces. No cuentan las paradas ya borradas, que se aceptan con aviso                             | No guarda nada. Muestra qué corregir                                        |
| `IMPORT_BALANCE_MISMATCH`      | 422      | Un saldo difiere en 1 céntimo o más                                                                                                                          | No guarda nada. Conserva el original y avisa                                |
| `RATE_LIMITED`                 | 429      | Se supera un límite de [§6](#6-límites). Puede darse en cualquier operación                                                                                  | Espera lo que diga `Retry-After`                                            |
| `INTERNAL_ERROR`               | 500      | Fallo inesperado. Puede darse en cualquier operación                                                                                                         | Muestra `correlationId`. Reintenta solo lecturas o altas con la misma clave |
| `GEOCODER_UNAVAILABLE`         | 503      | Nominatim no responde en 5 s o la búsqueda está desactivada                                                                                                  | Usa las ciudades populares. No reintenta solo                               |
| `STORAGE_UNAVAILABLE`          | 503      | No hay conexión con S3                                                                                                                                       | Reintenta más tarde. El resto sigue funcionando                             |
| `SERVICE_UNAVAILABLE`          | 503      | Mantenimiento, base de datos caída o espera agotada ([01, §4](01-modulos-y-ownership.md#4-transacciones-y-concurrencia)). Puede darse en cualquier operación | Al leer, pasa a solo lectura con la copia offline. Al guardar, solo avisa   |

**Dos `404` distintos.** `TRIP_NOT_FOUND` borra ese viaje de la copia offline ([07, §4](07-identidad-y-sesiones.md#4-salir-y-revocar)). `RESOURCE_NOT_FOUND` no: el viaje sigue ahí y solo falta un elemento, por ejemplo una subida que esa persona no hizo (`getTripImport`).

## 3. Trazabilidad

116 operaciones en 91 rutas. **«…» es `/api/v1/trips/{tripId}`.** La columna «Caso de uso» cita la clase de `app/` que sustituye; «—» es nuevo en la V1.

- **Además** indica una segunda capacidad que se exige según el caso.
- **Propio:** un `editor` solo actúa sobre lo que registró.

### `identity`

| `operationId`              | Método y ruta                        | Capacidad      | Caso de uso                         |
| -------------------------- | ------------------------------------ | -------------- | ----------------------------------- |
| `login`                    | `GET /api/auth/login`                | —              | —                                   |
| `loginCallback`            | `GET /api/auth/callback`             | —              | —                                   |
| `logout`                   | `POST /api/auth/logout`              | `account.self` | `SignOut`                           |
| `logoutAll`                | `POST /api/auth/logout-all`          | `account.self` | —                                   |
| `backchannelLogout`        | `POST /api/auth/backchannel-logout`  | —              | —                                   |
| `getMe`                    | `GET /api/v1/me`                     | `account.self` | `GetProfileQuery`                   |
| `updateMe`                 | `PATCH /api/v1/me`                   | `account.self` | `RenameTraveler`, `StartAsTraveler` |
| `deleteMe`                 | `DELETE /api/v1/me`                  | `account.self` | —                                   |
| `markNotificationsSeen`    | `POST /api/v1/me/seen-notifications` | `account.self` | `MarkNotificationsSeen`             |
| `getAccountDeletionImpact` | `GET /api/v1/me/deletion-impact`     | `account.self` | —                                   |

### `trips`

| `operationId`              | Método y ruta                               | Capacidad                                                                                               | Caso de uso                                                                                               |
| -------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `listTrips`                | `GET /api/v1/trips`                         | `trip.read`                                                                                             | `ListTripsQuery`, `ListTripSummariesQuery`                                                                |
| `getTripSnapshots`         | `GET /api/v1/trip-snapshots`                | `trip.read`. **Además**, `plan.my-view` si se devuelve `myState`                                        | `ListTripSummariesQuery`, `GetPlanSummariesQuery`, `GetBookingSummariesQuery`, `GetFinanceSummariesQuery` |
| `createTrip`               | `POST /api/v1/trips`                        | `trip.create`                                                                                           | `CreateTrip`                                                                                              |
| `getTrip`                  | `GET …`                                     | `trip.read`                                                                                             | `GetTripQuery`, `GetTripGroupsQuery`                                                                      |
| `deleteTrip`               | `DELETE …`                                  | `trip.delete`                                                                                           | `DeleteTrip`                                                                                              |
| `updateTripDefinition`     | `PUT …/definition`                          | `trip.define`                                                                                           | `UpdateTripDefinition`                                                                                    |
| `updateBudgetGoal`         | `PUT …/budget-goal`                         | `trip.budget-goal`                                                                                      | `SetBudgetGoal`                                                                                           |
| `setTripCover`             | `PUT …/cover`                               | `trip.define`                                                                                           | `SetTripCover`                                                                                            |
| `configureMemberFields`    | `PUT …/member-fields`                       | `trip.define`                                                                                           | `ConfigureMemberFields`                                                                                   |
| `duplicateTrip`            | `POST …/duplicate`                          | `trip.duplicate`                                                                                        | `DuplicateTrip`                                                                                           |
| `addMember`                | `POST …/members`                            | `trip.people`                                                                                           | `AddMember`                                                                                               |
| `updateMember`             | `PUT …/members/{memberId}`                  | `trip.people`                                                                                           | `UpdateMember`                                                                                            |
| `removeMember`             | `DELETE …/members/{memberId}`               | `trip.people`                                                                                           | `RemoveMember`                                                                                            |
| `setMemberStatus`          | `PUT …/members/{memberId}/status`           | `trip.people`                                                                                           | `SetMemberStatus`                                                                                         |
| `deactivateMember`         | `POST …/members/{memberId}/deactivate`      | `trip.people`                                                                                           | `DeactivateMember`                                                                                        |
| `getMemberPersonalData`    | `GET …/members/{memberId}/personal-data`    | `personal-data.own`. **Además**, `personal-data.any` si `memberId` no es la ficha vinculada a la cuenta | `GetTripQuery`                                                                                            |
| `updateMemberPersonalData` | `PUT …/members/{memberId}/personal-data`    | `personal-data.own`. **Además**, `personal-data.any` si `memberId` no es la ficha vinculada a la cuenta | `UpdateMember`                                                                                            |
| `clearMemberPersonalData`  | `DELETE …/members/{memberId}/personal-data` | `personal-data.own`. **Además**, `personal-data.any` si `memberId` no es la ficha vinculada a la cuenta | `UpdateMember`                                                                                            |
| `saveGroup`                | `PUT …/groups/{groupId}`                    | `trip.people`                                                                                           | `SaveGroup`                                                                                               |
| `removeGroup`              | `DELETE …/groups/{groupId}`                 | `trip.people`                                                                                           | `RemoveGroup`                                                                                             |
| `addOrigin`                | `POST …/origins`                            | `trip.origins`                                                                                          | `AddOrigin`                                                                                               |
| `updateOrigin`             | `PUT …/origins/{originId}`                  | `trip.origins`                                                                                          | `UpdateOrigin`                                                                                            |
| `removeOrigin`             | `DELETE …/origins/{originId}`               | `trip.origins`                                                                                          | `RemoveOrigin`                                                                                            |
| `setResidents`             | `PUT …/residents`                           | `trip.origins`                                                                                          | `SetResidents`                                                                                            |
| `listActivity`             | `GET …/activity`                            | `trip.read`                                                                                             | `GetTripActivityQuery`, `GetSummaryActivityQuery`                                                         |
| `clearActivity`            | `DELETE …/activity`                         | `activity.clear`                                                                                        | `ClearTripActivity`, `ClearSummaryActivity`                                                               |

### `access`

| `operationId`          | Método y ruta                                       | Capacidad           | Caso de uso |
| ---------------------- | --------------------------------------------------- | ------------------- | ----------- |
| `listMemberships`      | `GET …/memberships`                                 | `membership.read`   | —           |
| `leaveTrip`            | `POST …/leave`                                      | `membership.leave`  | —           |
| `changeMembershipRole` | `PUT …/memberships/{userId}/role`                   | `membership.manage` | —           |
| `removeMembership`     | `DELETE …/memberships/{userId}`                     | `membership.manage` | —           |
| `proposeMemberLink`    | `PUT …/memberships/{userId}/link-proposal`          | `membership.link`   | —           |
| `confirmMemberLink`    | `POST …/memberships/{userId}/link-proposal/confirm` | `membership.link`   | —           |
| `rejectMemberLink`     | `POST …/memberships/{userId}/link-proposal/reject`  | `membership.link`   | —           |
| `unlinkMember`         | `DELETE …/memberships/{userId}/link`                | `membership.link`   | —           |
| `linkMyself`           | `PUT …/my-link`                                     | `membership.link`   | —           |
| `listInvitations`      | `GET …/invitations`                                 | `membership.manage` | —           |
| `createInvitation`     | `POST …/invitations`                                | `membership.manage` | —           |
| `revokeInvitation`     | `DELETE …/invitations/{invitationId}`               | `membership.manage` | —           |
| `previewInvitation`    | `POST /api/v1/invitations/preview`                  | `invitation.accept` | —           |
| `acceptInvitation`     | `POST /api/v1/invitations/accept`                   | `invitation.accept` | —           |

### `planning`

| `operationId`       | Método y ruta                                                        | Capacidad                                                                      | Caso de uso          |
| ------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------- |
| `getTripPlan`       | `GET …/plan`                                                         | `trip.read`                                                                    | `GetTripPlanQuery`   |
| `getMyTripState`    | `GET …/my-state`                                                     | `plan.my-view`                                                                 | `GetTripPlanQuery`   |
| `setMyTripState`    | `PUT …/my-state`                                                     | `plan.my-view`                                                                 | `SelectEditingRoute` |
| `setAgendaRoute`    | `PUT …/plan/agenda-route`                                            | `plan.agenda-route`                                                            | `SetAgendaRoute`     |
| `createRoute`       | `POST …/plan/routes`                                                 | `plan.edit`                                                                    | `CreateRoute`        |
| `renameRoute`       | `PATCH …/plan/routes/{routeId}`                                      | `plan.edit`                                                                    | `RenameRoute`        |
| `deleteRoute`       | `DELETE …/plan/routes/{routeId}`                                     | `plan.edit`. **Además**, `plan.agenda-route` si `routeId` es la ruta de agenda | `DeleteRoute`        |
| `addRouteStop`      | `POST …/plan/routes/{routeId}/stops`                                 | `plan.edit`                                                                    | `AddRouteStop`       |
| `removeRouteStop`   | `DELETE …/plan/routes/{routeId}/stops/{stopId}`                      | `plan.edit`                                                                    | `RemoveRouteStop`    |
| `moveRouteStop`     | `PUT …/plan/routes/{routeId}/stops/{stopId}/position`                | `plan.edit`                                                                    | `MoveRouteStop`      |
| `setStopNights`     | `PUT …/plan/routes/{routeId}/stops/{stopId}/nights`                  | `plan.edit`                                                                    | `SetStopNights`      |
| `setStopTransport`  | `PUT …/plan/routes/{routeId}/stops/{stopId}/transport`               | `plan.edit`                                                                    | `SetStopTransport`   |
| `setLegConnection`  | `PUT …/plan/routes/{routeId}/stops/{stopId}/leg-connection`          | `plan.edit`                                                                    | `SetLegConnection`   |
| `setCustomRate`     | `PUT …/plan/routes/{routeId}/stops/{stopId}/custom-rates/{rateKind}` | `plan.edit`                                                                    | `SetCustomRate`      |
| `resetCustomRates`  | `POST …/plan/routes/{routeId}/reset-custom-rates`                    | `plan.edit`                                                                    | `ResetCustomRates`   |
| `setFreeStays`      | `PUT …/plan/routes/{routeId}/free-stays`                             | `plan.edit`                                                                    | `SetFreeStays`       |
| `toggleCountry`     | `POST …/plan/toggle-country`                                         | `plan.edit`                                                                    | `ToggleCountry`      |
| `clearMap`          | `POST …/plan/routes/{routeId}/clear-map`                             | `plan.edit`                                                                    | `ClearMap`           |
| `updateRouteStyle`  | `PUT …/plan/route-style`                                             | `plan.edit`                                                                    | `UpdateRouteStyle`   |
| `setBudgetSettings` | `PUT …/plan/budget-settings`                                         | `plan.edit`                                                                    | `SetBudgetSettings`  |

### `places`

| `operationId`  | Método y ruta               | Capacidad       | Caso de uso         |
| -------------- | --------------------------- | --------------- | ------------------- |
| `searchPlaces` | `GET /api/v1/places/search` | `places.search` | `SearchPlacesQuery` |

### `bookings`

| `operationId`           | Método y ruta                                 | Capacidad            | Caso de uso                |
| ----------------------- | --------------------------------------------- | -------------------- | -------------------------- |
| `getBookingGate`        | `GET …/booking-gate`                          | `trip.read`          | `GetBookingsOverviewQuery` |
| `setGateCheck`          | `PUT …/booking-gate/checks/{check}`           | `bookings.gate`      | `SetGateCheck`             |
| `approveBookingGate`    | `POST …/booking-gate/approve`                 | `bookings.gate`      | `ApproveBookingGate`       |
| `reopenBookingGate`     | `POST …/booking-gate/reopen`                  | `bookings.gate`      | `ReopenBookingGate`        |
| `addChecklistTask`      | `POST …/booking-gate/checklist`               | `bookings.checklist` | `UpdateChecklist`          |
| `setChecklistTaskDone`  | `PUT …/booking-gate/checklist/{taskId}`       | `bookings.checklist` | `UpdateChecklist`          |
| `removeChecklistTask`   | `DELETE …/booking-gate/checklist/{taskId}`    | `bookings.checklist` | `UpdateChecklist`          |
| `listBookingItems`      | `GET …/booking-items`                         | `trip.read`          | `GetBookingsOverviewQuery` |
| `createBookingItem`     | `POST …/booking-items`                        | `bookings.edit`      | `SaveBookingItem`          |
| `createBookingExpense`  | `POST …/expenses`                             | `bookings.edit`      | `CreateBookingExpense`     |
| `syncRouteBookings`     | `POST …/booking-items/sync-from-route`        | `bookings.edit`      | `SyncRouteBookings`        |
| `getBookingItem`        | `GET …/booking-items/{bookingItemId}`         | `trip.read`          | `GetBookingsOverviewQuery` |
| `updateBookingItem`     | `PUT …/booking-items/{bookingItemId}`         | `bookings.edit`      | `SaveBookingItem`          |
| `deleteBookingItem`     | `DELETE …/booking-items/{bookingItemId}`      | `bookings.edit`      | `DeleteBookingItem`        |
| `setBookingItemStatus`  | `PUT …/booking-items/{bookingItemId}/status`  | `bookings.edit`      | `CycleBookingStatus`       |
| `setBookingItemReceipt` | `PUT …/booking-items/{bookingItemId}/receipt` | `bookings.edit`      | `SaveBookingItem`          |

### `agenda`

| `operationId`           | Método y ruta                             | Capacidad     | Caso de uso             |
| ----------------------- | ----------------------------------------- | ------------- | ----------------------- |
| `listAgendaEntries`     | `GET …/agenda-entries`                    | `trip.read`   | `GetTripAgendaQuery`    |
| `addAgendaEntry`        | `POST …/agenda-entries`                   | `agenda.edit` | `AddAgendaEntry`        |
| `getAgendaEntry`        | `GET …/agenda-entries/{agendaEntryId}`    | `trip.read`   | `GetTripAgendaQuery`    |
| `updateAgendaEntry`     | `PUT …/agenda-entries/{agendaEntryId}`    | `agenda.edit` | `UpdateAgendaEntry`     |
| `removeAgendaEntry`     | `DELETE …/agenda-entries/{agendaEntryId}` | `agenda.edit` | `RemoveAgendaEntry`     |
| `listExperiences`       | `GET …/experiences`                       | `trip.read`   | `GetTripAgendaQuery`    |
| `getExperience`         | `GET …/experiences/{itemKey}`             | `trip.read`   | `GetTripAgendaQuery`    |
| `updateExperience`      | `PATCH …/experiences/{itemKey}`           | `agenda.edit` | `UpdateExperience`      |
| `setExperiencePhoto`    | `PUT …/experiences/{itemKey}/photo`       | `agenda.edit` | `SetExperiencePhoto`    |
| `removeExperiencePhoto` | `DELETE …/experiences/{itemKey}/photo`    | `agenda.edit` | `RemoveExperiencePhoto` |

### `finance`

| `operationId`            | Método y ruta                                               | Capacidad                  | Caso de uso              |
| ------------------------ | ----------------------------------------------------------- | -------------------------- | ------------------------ |
| `getTripBalance`         | `GET …/balance`                                             | `trip.read`                | `GetTripBalanceQuery`    |
| `listPayments`           | `GET …/payments`                                            | `trip.read`                | `GetTripBalanceQuery`    |
| `registerPayment`        | `POST …/payments`                                           | `money.record`             | `RegisterPayment`        |
| `getPayment`             | `GET …/payments/{paymentId}`                                | `trip.read`                | `GetTripBalanceQuery`    |
| `deletePayment`          | `DELETE …/payments/{paymentId}`                             | `money.delete`. **Propio** | `DeletePayment`          |
| `getCommonFund`          | `GET …/common-fund`                                         | `trip.read`                | `GetFundOverviewQuery`   |
| `contribute`             | `POST …/common-fund/contributions`                          | `money.record`             | `Contribute`             |
| `confirmContribution`    | `POST …/common-fund/contributions/{contributionId}/confirm` | `money.record`             | `ConfirmContribution`    |
| `deleteContribution`     | `DELETE …/common-fund/contributions/{contributionId}`       | `money.delete`. **Propio** | `DeleteContribution`     |
| `setFundClosed`          | `PUT …/common-fund/closed`                                  | `money.settle-fund`        | `SetFundClosed`          |
| `settleFundDeficit`      | `POST …/common-fund/settle-deficit`                         | `money.settle-fund`        | `SettleFundDeficit`      |
| `getTripExchangeRates`   | `GET …/exchange-rates`                                      | `trip.read`                | `GetTripBalanceQuery`    |
| `setTripExchangeRates`   | `PUT …/exchange-rates`                                      | `money.rates`              | `SetTripExchangeRates`   |
| `resetTripExchangeRates` | `POST …/exchange-rates/reset`                               | `money.rates`              | `ResetTripExchangeRates` |

### `files`

| `operationId`        | Método y ruta                       | Capacidad                                                                                                                                                                                                     | Caso de uso                                                                         |
| -------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `requestUpload`      | `POST …/uploads`                    | `trip.read`. **Además**, `trip.define` si `purpose` es cover; `bookings.edit` si `purpose` es booking-receipt; `money.record` si `purpose` es payment-receipt; `agenda.edit` si `purpose` es experience-photo | `SetTripCover`, `SaveBookingItem`, `RegisterPayment`, `SetExperiencePhoto`          |
| `verifyUpload`       | `POST …/files/{fileId}/verify`      | `trip.read`. **Además**, `trip.define` si `purpose` es cover; `bookings.edit` si `purpose` es booking-receipt; `money.record` si `purpose` es payment-receipt; `agenda.edit` si `purpose` es experience-photo | `SetTripCover`, `SaveBookingItem`, `RegisterPayment`, `SetExperiencePhoto`          |
| `getFileDownloadUrl` | `GET …/files/{fileId}/download-url` | `trip.read`                                                                                                                                                                                                   | `GetTripCoverQuery`, `GetBookingReceipt`, `GetPaymentReceipt`, `GetExperiencePhoto` |

### `trip-imports`

| `operationId`   | Método y ruta                       | Capacidad     | Caso de uso  |
| --------------- | ----------------------------------- | ------------- | ------------ |
| `importTrip`    | `POST /api/v1/trip-imports`         | `trip.create` | `ImportTrip` |
| `getTripImport` | `GET /api/v1/trip-imports/{tripId}` | `trip.create` | —            |

### Correspondencias que no son una a una

| En la app                                    | En la API                                                                                |
| -------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `UpdateChecklist`                            | Tres operaciones: añadir, marcar y quitar                                                |
| `CycleBookingStatus`                         | `setBookingItemStatus` recibe el estado final, para que un reintento no avance dos veces |
| `SaveBookingItem`                            | Crear, editar y recibo por separado                                                      |
| `UpdateMember`                               | Los datos personales van aparte, con su versión                                          |
| `SetBudgetGoal`                              | `updateBudgetGoal` (`UpdateBudgetGoal` en ADR-010)                                       |
| `ClearTripActivity` y `ClearSummaryActivity` | `clearActivity`: borran lo mismo                                                         |
| Comandos del plan sobre «la ruta en edición» | La ruta va en la URL. El servidor no usa la ruta en edición para decidir qué se cambia   |

## 4. Lo que no está en la API

| Caso de uso                                                                                                                                                                                                                        | Motivo                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `RenameLinkedMembers`, `NoopLinkedMemberRenamer`                                                                                                                                                                                   | No existe en los viajes con cuenta (`D-100`)                                                               |
| `ConvertStopToOrigin`                                                                                                                                                                                                              | Retirado de la interfaz (`D-74`)                                                                           |
| `ExportTripReport`, `ExportBackup`, `GetTripReportQuery`, `GetReportPlanQuery`, `ListExportableTripsQuery`                                                                                                                         | El archivo se genera en la app (`trip.export`). La PII se pide aparte: solo un `owner` obtiene la de otros |
| `SetTheme`, `GetThemeQuery`                                                                                                                                                                                                        | El tema es del dispositivo                                                                                 |
| `PreviewImport`, `ApplyImport`, `RestoreBackup`, `ListLocalBackupsQuery`, `EraseAllData`, `RestoreTravelerProfile`                                                                                                                 | Respaldos y datos del dispositivo                                                                          |
| `GetLegacyDataStatusQuery`, `ExportLegacyData`, `EraseLegacyStorage`, `DismissLegacyNotice`, `GetPendingTripPayloadQuery`, `CopyPendingTripPayload`, `ConsumeLegacyAgendaPayload`, `ImportTripPlan`                                | Migración legacy. Se resuelve en el dispositivo antes de subir                                             |
| `GetNotificationsQuery`, `MarkPendingAsSeen`                                                                                                                                                                                       | La app calcula los avisos. Solo se guardan las claves vistas                                               |
| `GetDashboardSummaryQuery`, `GetTripReadinessQuery`, `GetTripPresenceQuery`, `GetBudgetContextQuery`, `GetPlanSummariesQuery`, `GetAgendaRoutePlanQuery`, `GetAgendaStopsQuery`, `HasAgendaRouteWorkQuery`, `CountAgendaSummaries` | Se calculan en la app con datos que ya tiene                                                               |
| `DuplicateTripFromDashboard`, `DeleteTripFromDashboard`                                                                                                                                                                            | Llaman a `DuplicateTrip` y `DeleteTrip`                                                                    |

El resto de clases de `application` son piezas internas, no casos de uso: `BookingsRouteApprovalCommands`, `BookingsRouteApprovalReader`, `BookingsWorkspace`, `ConcurrencyConflictError`, `CopyTripAgendaWithRepositories`, `CopyTripPlan`, `FundSpending`, `FundWorkspace`, `InvalidPortableAgendaError`, `InvalidPortableBookingsError`, `InvalidPortableFinanceError`, `InvalidProfileError`, `InvalidTripError`, `InvalidTripPlanError`, `NoActivityLog`, `PaymentsWorkspace`, `PlanEditor`, `RemoveTripAgendaWithRepositories`, `RemoveTripPlan`, `RepositoryRemoveTripBookings`, `TripEditor`, `WorkspaceBookingSummariesQuery`, `WorkspaceCopyTripBookings`, `WorkspaceCopyTripFinance`, `WorkspaceCopyTripFund`, `WorkspaceFundBalanceQuery`, `WorkspaceFundBalanceSource`, `WorkspaceFundMemberReferences`, `WorkspaceGetFinanceSummariesQuery`, `WorkspaceHasMemberBookingsQuery`, `WorkspaceHasMemberFinanceReferencesQuery`, `WorkspaceInvalidateRouteApproval`, `WorkspaceListTripExpensesQuery`, `WorkspaceScheduleBookingItemsQuery`.

## 5. Transición de `0.1.x` a `1.0.0`

### Dos modos en la misma app

|                  | Sin cuenta (`D-85`)                 | Con cuenta (`D-82`)                                            |
| ---------------- | ----------------------------------- | -------------------------------------------------------------- |
| Fuente de verdad | IndexedDB, base `serbaros-traveler` | PostgreSQL                                                     |
| Adaptadores      | Dexie, los de hoy                   | HTTP para escribir; copia de solo lectura para leer sin red    |
| Escribir sin red | Sí                                  | **No.** Se avisa; no se guarda para después                    |
| Datos personales | En el dispositivo                   | Solo en línea. Nunca en la copia                               |
| Búsqueda         | Nominatim directo                   | `searchPlaces`, en `TV2-025` (`D-154`): hoy, Nominatim directo |

- El puerto es el mismo; la composición elige el adaptador **por viaje**. Los viajes locales siguen siendo locales aunque haya sesión.
- La copia offline va en otra base ([03, §4](03-mapping-y-subida-unica.md#4-dónde-guarda-la-app-los-viajes-con-cuenta)). No guarda PII ni archivos. Se bloquea a los 30 días sin conexión (`D-92`).
- **No hay cola de cambios.** Es del Sync Engine (`1.1`). Lo único que se repite al volver la red es el cierre de sesión pendiente.
- Tras escribir, la app vuelve a leer el viaje y actualiza la copia: un cambio puede afectar a varias partes (partidas, balance, bitácora).
- Que un viaje falte en `listTrips` no basta para borrarlo de la copia: se confirma con `getTrip` y solo se borra con `TRIP_NOT_FOUND`.

### Cómo lo hace la app (`TV2-011`)

**Activos desde `TV2-020`.** Cada feature se compone con `provideXFeature(withXAccount)` en `core/shell/shell-features.providers.ts`. Quien no ha entrado no envía ninguna petición a `/api`.

- **Quién elige:** el puerto `AccountTrips` dice qué viajes viven en la cuenta. Un viaje está en la cuenta o en el dispositivo, nunca en los dos a la vez para la app.
- **Se escribe por caso de uso, no por repositorio.** «Marcar como pagada» es una petición, no un «guardar viaje». Las lecturas sí se eligen en el repositorio, y por eso las pantallas y las consultas no cambian.
- **Nunca se guarda por error en el dispositivo.** Si algo de un viaje de la cuenta no tiene adaptador, falla. Una prueba obliga a decidirlo en cada pieza nueva.
- **Lo que la API aún no ofrece** (portadas, recibos, fotos y duplicar) responde `ACCOUNT_FEATURE_UNAVAILABLE`.
- **Reintentos:** se repiten una vez las lecturas y las altas con clave si falla la red. Un cambio sin clave no se repite. Si la persona repite un alta que se quedó sin respuesta, se envía la petición original, con la misma clave, durante 10 minutos. Vale también si entre medias se recargaron los datos. **Tras un envío sin respuesta, un `401`, un `403`, un `429` o `TRIP_NOT_FOUND` no aclaran nada**, porque se responden antes de mirar la clave (§1): la clave se conserva. La clave está en memoria: si se recarga la app, se pierde.
- **Pagos:** se envía la `balanceRevision` del balance que vio la persona. Si no lo ha visto, responde `ACCOUNT_BALANCE_NOT_SEEN`. No se vuelve a leer al enviar, y ver el fondo no cuenta como haber visto los saldos.
- **Datos personales:** si la ficha no los leyó, lo escrito se suma a lo que había. Así una ficha vacía no los borra.
- **Copia de seguridad, importación y copia entre viajes** usan siempre los repositorios del dispositivo.
- **Se guarda sobre lo que enseñaba el formulario** (reservas, gastos, tasas y datos del viaje), no sobre la última versión que haya leído la app. Tras un conflicto, los formularios de reservas y de tasas pasan a enseñar los datos de ahora: con los antiguos, un segundo «Guardar» desharía el cambio de la otra persona. El resto aún usa la última versión leída (`TV2-014`): agenda y experiencias; ficha, campos, grupos y orígenes; paradas y rutas. No tocan dinero. Pagos y aportes no se editan.
- **Conflictos y permisos:** un `409` por versión se muestra como «cambió en otra pestaña». Los demás códigos comunes están en `account-errors.ts`.

**No es atómico**, porque la API lo reparte en varias operaciones: editar el viaje y su meta; la ficha, el estado y los datos personales de un integrante; y convertir una parada en origen. Se envía solo lo que cambia. Si la segunda petición falla, la primera queda guardada y la persona ve el error.

### Acceso en la app (`TV2-020`)

- **Interruptor:** `accountEnabled` en `/config/environment.json`. Apagado, que es lo normal, no se ofrece entrar. Un `false` apaga también a quien ya había entrado, sin borrar nada. Si no se puede leer, no cambia nada.
- **Marcas:** `AccountSession` recuerda, en una base aparte (`serbaros-traveler-account`), si va a entrar, el id de la cuenta y de sus viajes, y el cierre pendiente. Sin nombre, correo ni tokens. **Sin marcas no hay peticiones.**
- **Arranque:** solo espera a la red al volver de la pantalla de acceso. En otro caso parte de lo guardado y lo comprueba después. No poder preguntar no es «sin sesión».
- **Sesión caducada:** los viajes de la cuenta se siguen reconociendo, para decir por qué no se abren. Si se revocó, se olvidan.
- **Nombre:** entrar en un dispositivo nuevo crea el Viajero con el nombre de la cuenta. Si ya había uno, se conserva. Cambiarlo en «Perfil», o en la pantalla que pide el nombre al estrenar la cuenta, cambia los dos y las fichas de los viajes (RN-65).
- **Viaje nuevo:** con sesión, la persona elige; por defecto, en su cuenta. Los que ya estaban en el dispositivo siguen en él.
- **Dirección de un viaje desconocido:** se busca en la cuenta antes de decir que no existe (`LocateTrip`).
- **Datos personales:** la ficha los lee al abrirse y no deja guardar hasta tenerlos. Si no se pueden leer o no se pueden ver, no se envían.
- **Balance:** ante `BALANCE_CHANGED` o un cambio ajeno, se recarga solo y muestra el aviso.
- **Lecturas compartidas:** una lectura vale un minuto para todas las pantallas, y cualquier cambio propio en el viaje la descarta. Lo que cambie otra persona puede tardar ese minuto en verse; al guardar, la versión evita pisarlo. Los datos personales no se comparten: se piden siempre. Hacía falta porque el inicio lee ocho cosas de cada viaje y la campana las repetía en cada navegación.
- **Lectura en bloque (`TV2-024`):** después de `listTrips`, `AccountApi.readTogether` pide con `getTripSnapshots` los viajes a los que les falta alguna lectura reciente, de 20 en 20. Lo recibido queda como si cada parte se hubiera pedido suelta, así que repositorios, cálculos y copia sin conexión no cambian. Tras un cambio propio solo se vuelve a pedir ese viaje. Con 45 viajes, abrir la app son 3 lecturas en bloque y ninguna suelta; antes eran más de 360 peticiones y pasaba el límite de `D-135`.
  - Un viaje que no viene se confirma con `getTrip`. Una lista de más de 200 elementos se termina de leer antes de usarla. Con `429` o `503` no se recurre a las lecturas sueltas. Con `404`, que es una API anterior, sí.
  - Medido en local con 20 viajes de 60 partidas y 15 pagos: 755 KB sin comprimir y 1,3 s, casi todo en idas y vueltas a la base de datos. La API comprime el JSON que no lleva `ETag`.

### Roles e invitaciones en la app (`TV2-021`)

- **Rol:** va aparte del viaje (`TripAccesses`), porque puede cambiar sin que suba su versión. Se aprende en cada lista (`myRole`), en cada lectura del viaje (`myAccess`) y al ver los accesos. Mientras no se sabe, solo se lee. Un viaje del dispositivo no tiene rol y permite todo.
- **Pantallas:** preguntan a `TripPermissions` y no ofrecen lo que el rol no permite ([08](08-matriz-de-permisos.md)). Con un botón Zard se usa `[zDisabled]`: `[disabled]` se pierde si el botón nace desactivado.
- **Sincronizar al abrir «Reservas»:** no se hace si el rol no puede editar reservas.
- **«Accesos»:** pestaña del Planificador, solo en viajes de la cuenta. Las listas de accesos e invitaciones se piden siempre, sin la lectura compartida de un minuto: las cambia otra persona y pueden traer un correo.
- **Conflictos:** se vuelve a leer la lista y decide la persona. Confirmar un vínculo envía la ficha que tenía delante y no se repite solo.
- **Enlace perdido:** si la invitación se creó pero su enlace no llegó, no se puede recuperar. La app pide revocarla y crear otra.
- **«Mis datos»:** quien no es `owner` cambia los datos personales de su ficha vinculada, y nada más de ella.
- **`/invitacion`:** va fuera del shell y no exige Viajero. Con las cuentas apagadas lo dice y no llama a la API.

### Copia para leer sin conexión (`TV2-022`)

- **Qué se guarda:** la respuesta de la API tal cual, por partes, en `AccountApi`. Mappers, repositorios y pantallas no cambian. Es una **lista cerrada** (`COPIED_PARTS`): viaje, plan, ruta en edición, aprobación, partidas, pagos, fondo, tasas, agenda, experiencias y bitácora. Nunca los datos personales, los accesos, las invitaciones ni los archivos.
- **Cuándo se guarda:** al leer con conexión. Lo que ninguna pantalla ha abierto se completa después, en segundo plano: empieza a los 10 s, una petición cada 1,5 s, y solo lo que falta o tiene más de 12 h. Tras el último cambio en un viaje, se relee a los 5 s. Estas peticiones cuentan para el límite: hasta 3 más por viaje al abrir (agenda, experiencias y bitácora, que no van en la lectura en bloque) y hasta 11 tras editar. Una lectura anterior a un cambio no se guarda.
- **Modo copia:** empieza cuando una **lectura** no llega al servidor (sin red, `SERVICE_UNAVAILABLE` o respuesta que no es de la API), o tras 8 s sin que el servidor responda a nada, si hay copia. Una red lenta que sigue respondiendo no lo activa, ni tampoco el límite de peticiones. Dura hasta recargar o hasta que un cambio llegue al servidor, para no mezclar datos de dos momentos. Que falle un cambio no lo activa.
- **Solo lectura:** `TripPermissions` deja leer y exportar, sea cual sea el rol. Un viaje nuevo se crea en el dispositivo. Cambiar la ruta que se mira no se guarda. Pagar exige haber visto el balance en línea.
- **Al volver la red:** la app pregunta al recuperar la conexión, al volver a la pestaña y cada minuto. Avisa y ofrece «Actualizar»; no recarga sola.
- **Listas:** un viaje copiado a medias no aparece, porque sus importes serían falsos. El aviso lo dice.
- **Se borra:** al salir (también sin red), si la sesión se revocó, con «Borrar todos los datos», y cada viaje con `TRIP_NOT_FOUND`, al borrarlo o al salir de él. Una sesión caducada la conserva, bloqueada. Pasados 30 días sin contacto no se enseña. La de otra cuenta que no llegó a salir se borra al abrir la app, también pasados esos 30 días. Antes, a quien entra se le pregunta si la borra o la conserva, sin decir de quién es (`D-153`). Si la conserva, no se le vuelve a preguntar hasta que su dueña entre de nuevo.
- **Fallos al guardar** (por ejemplo, sin espacio): no afectan a la lectura en línea.

Aún no están en la app: borrar la cuenta, cerrar todas las sesiones y las notificaciones vistas por cuenta.

### Archivos (`TV2-027`)

`AccountFiles` es el único sitio que habla con el almacén. Cada feature enlaza lo suyo.

- **Orden:** primero se sube el archivo y después se guarda el dato. Si no hay espacio o el archivo no vale, no se ha guardado nada. La subida va fuera de la cola de cambios del viaje.
- **Repetir** con el mismo archivo reutiliza su id y no lo envía dos veces. Un pago repetido tras perder la respuesta sigue siendo el mismo pago.
- **Reservas y gastos** son dos pasos: la partida y su recibo. Si falla el segundo, el formulario se cierra y el aviso lo dice, porque guardar otra vez crearía otra partida.
- **Sin ubicación:** las portadas y las fotos se comprimen, y los recibos en imagen se vuelven a guardar en alta calidad. Nada de eso conserva EXIF ni XMP. Los PDF van tal cual (`D-175`).
- **Al leer,** la dirección temporal se pide cada vez y no se guarda. Las imágenes recientes quedan en memoria (60 MB) y se olvidan al cambiar de cuenta. Sin conexión no se ven (`D-92`).
- **Portada:** mientras se abre, o si no se puede abrir, guardar el formulario no la sustituye por la predeterminada.
- **Duplicar** lo hace el servidor. La app espera hasta 2 minutos y repite con la misma clave.

### Subida única

`importTrip` recibe `TripBundle v1`. El recorrido está en [03, §5](03-mapping-y-subida-unica.md#5-subida-única-01x--100).

1. La app prepara el paquete, calcula los saldos netos **de todos los integrantes** y el SHA-256 de los bytes que envía (`Content-Digest`). El servidor guarda esa huella.
2. Si la respuesta es `awaiting_files`, sube cada archivo de `pendingFiles` con `requestUpload` y `verifyUpload`. Para reanudar, `getTripImport`. Pasa a `completed` cuando no queda ninguno, o cuando los abandonados se purgan a los 7 días.
3. La persona elige qué integrante es (`linkMyself`).

**Los adjuntos (`TV2-016`):** `files` lleva solo los elegidos, y cada uno se cita una vez, en el sitio de su `purpose`. Si no, la API rechaza el paquete.

**Los adjuntos en la app (`TV2-027`):**

- **Antes de enviar el viaje** se leen, se limpian y se anuncian con el tamaño y el tipo ya limpios. Cada archivo lleva un id nuevo. Los que ya no se pueden leer no se citan, y se dice cuántos son. Un recibo sin archivo viaja sin `receiptName`.
- **Después** los envía `SendAttachments`, que mira qué hay en la cuenta en el sitio de cada adjunto. Sirve igual para la subida, para reanudarla y para un viaje que se subió sin ellos. Nunca cambia un adjunto que la cuenta ya tenga.
- **Reanudar:** el archivo se prepara otra vez. Si no sale con el tamaño anunciado, se envía como uno nuevo y se enlaza.
- **Recibos de pagos:** solo entran con el viaje, porque un pago registrado no se edita. Van los primeros. Los que falten después se quedan en el original, y la pantalla dice cuántos (`D-176`).
- **Ritmo:** de uno en uno, y desde el número 40 con una pausa, para no llegar al límite de peticiones.

**En la app (`TV2-023`):**

- **Dónde:** `/subir/:tripId`, desde el menú de cada tarjeta de «Mis viajes», con sesión y conexión. Se sube viaje a viaje.
- **Quién escribe el paquete:** cada feature aporta su parte (`BUNDLE_PARTS`) con los repositorios del dispositivo; `features/trip-upload` lo revisa, quita lo no marcado y lo envía. Si un registro guardado no se puede leer, el viaje no se sube.
- **Impedimentos:** lo que no cabe o movería dinero se corrige en el propio viaje antes de subirlo; la pantalla enlaza con el sitio. Lo que no cambia ningún saldo se arregla solo en la copia que se envía, y se enseña.
- **Subgrupos antiguos:** los que solo estaban en los datos legacy se añaden a los grupos del viaje.
- **Marca local:** `sending` antes de enviar y `uploaded` al terminar (tabla `meta`, `UploadedTrips`). Sin respuesta, repetir manda los mismos bytes con la misma clave. Si se cerró la app, se pregunta con `getTripImport` al volver a la lista o a la pantalla de subida.
- **Cambios mientras no hay respuesta:** el viaje se sigue pudiendo editar en el dispositivo. Si el envío había llegado, esos cambios se quedan en el original y no pasan a la cuenta. La pantalla lo advierte. Bloquearlo dejaría el viaje sin poder tocarse a quien no vuelva a entrar.
- **El original:** intacto. Se puede leer, exportar, duplicar y borrar, no cambiar. Con sesión se ve solo el de la cuenta; el original se ve al salir, o si el viaje ya no está en la cuenta. Desde ahí se puede volver a subir, con aviso.
- **Respaldo:** usa siempre los datos del dispositivo (`DEVICE_FEATURE_PROVIDERS`), así que guarda el original y no lo que se cambió después en la cuenta.
- **Misma regla en los dos lados:** `docs/testing/subidas-S10.json` es lo que escribe la app para los viajes sintéticos. Una prueba de la app comprueba que sigue siendo eso, y una de la API lo sube y compara los saldos.

**Avisos (`notices`).** No impiden subir el viaje:

| `code`                   | Significa                                                                |
| ------------------------ | ------------------------------------------------------------------------ |
| `LEGACY_FUND_ORPHANS`    | Aportes antiguos que no se importaron (`D-55`): cuántos y cuánto sumaban |
| `STOP_REFERENCES_BROKEN` | Referencias a paradas que ya no existían en el dispositivo. Se conservan |
| `FILES_NOT_RECEIVED`     | Adjuntos que no llegaron en 7 días                                       |

Todas las tasas y `amountEur` se copian tal cual. El paquete no admite `v6`: ese respaldo se importa antes en la app.

### Tipos sin `packages/`

`app/` obtiene los tipos del YAML con una herramienta aislada y **guarda el resultado en el repositorio** (`D-88`, `D-105`). No se añade como dependencia: `openapi-typescript` 7 pide TypeScript 5 y `app/` usa 6.

Desde `app/` (`TV2-011`):

```powershell
npm run api:types
```

- La CI lo regenera y falla si hay diferencias.
- Los tipos generados **solo se usan en los adaptadores HTTP**. El dominio no los importa; un mapper los convierte.
- En `api/`, las pruebas comparan las respuestas reales con el YAML. El YAML manda: no se genera desde el código.

### PWA

| Cambio                                                                                              | Cuándo                                                                                                   |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Añadir `!/api/**` a `navigationUrls` en `app/ngsw-config.json`, conservando los valores por defecto | **En una versión anterior al login** ([07, §7](07-identidad-y-sesiones.md#dos-cambios-en-la-web-actual)) |
| No declarar `/api` en `dataGroups`                                                                  | Siempre. El service worker no guarda respuestas                                                          |
| Coolify envía `/api` a la API antes que a nginx                                                     | Al desplegar la API                                                                                      |

Al salir, la app sigue las dos marcas de [07, §4](07-identidad-y-sesiones.md#cerrar-sesión):

1. Pone «cierre de Traveler pendiente» y borra la copia.
2. Llama a `logout`. Con el `200`, cambia a «cierre de Logto pendiente» y navega a `logoutUrl`.
3. Sin `200`, repite la llamada **antes de usar la API**.

`logoutAll` y `deleteMe` también devuelven `logoutUrl` y siguen el mismo recorrido.

## 6. Límites

| Qué                                                              | Máximo                                       | Origen                   |
| ---------------------------------------------------------------- | -------------------------------------------- | ------------------------ |
| Rutas por viaje                                                  | 3                                            | Beta                     |
| Paradas por ruta                                                 | 100                                          | `D-104`                  |
| Integrantes activos                                              | 99                                           | Beta (RN-03)             |
| Integrantes con las bajas                                        | 500                                          | `D-110`                  |
| Orígenes · subgrupos · tareas                                    | 50 · 50 · 200                                | `D-104`                  |
| Partidas, pagos, aportes y entradas de agenda, de cada tipo      | 2.000                                        | `D-104`                  |
| Experiencias                                                     | 2.000                                        | `D-110`                  |
| Países pintados · noches por parada · claves de notificación     | 300 · 3.650 · 2.000                          | `D-110`                  |
| Historial por viaje                                              | 50, los más recientes                        | Beta (RN-10)             |
| Título y nombres · nombre de ruta · de cuenta                    | 200 · 40 · 60                                | `D-104`, Beta            |
| Título de partida · tarea · medio y nota de un aporte            | 120 · 120 · 40 y 200                         | Beta                     |
| Ubicaciones, notas de partida y pago · reseñas y notas de agenda | 2.000 · 10.000                               | Beta, `D-104`            |
| Cuerpo de una petición · subida única                            | 256 KB · 5 MB                                | `D-104`                  |
| Portada y foto · recibo                                          | 15 MB · 5 MB                                 | `D-27`                   |
| Archivos por cuenta, en total                                    | 500 MB, configurable                         | `D-115`                  |
| Inicio de login · vuelta                                         | 30 cada 10 minutos y IP                      | `TV2-007`                |
| Ver una invitación · aceptarla                                   | 30 cada 10 minutos, por IP y por cuenta      | `TV2-008`                |
| Pedir una subida · subir un viaje                                | 600 · 30 cada 10 minutos y cuenta            | `D-158`                  |
| Todas las peticiones                                             | 300 por minuto y cuenta; 900 por minuto e IP | `TV2-009`                |
| Viajes por lectura en bloque                                     | 20                                           | `TV2-024`                |
| Búsqueda de lugares                                              | 10 por minuto y cuenta                       | [05](05-threat-model.md) |

- Los límites de texto cuentan caracteres Unicode, no bytes.
- **Espacio por cuenta:** suma lo que ha subido esa cuenta, incluidos los archivos aún pendientes. Renovar la URL de un `fileId` no cuenta dos veces. Se comprueba en `requestUpload`, `duplicateTrip` e `importTrip` (con los tamaños declarados), y responde `COLLECTION_LIMIT_REACHED`. Dos subidas simultáneas pueden pasarse por poco: se acepta.
- **`429` puede darse en cualquier operación**, por el límite general por cuenta e IP. El YAML lo declara solo donde hay además un límite propio: login (por IP), invitaciones, subidas de archivos, `importTrip` y búsqueda de lugares. Sus cifras se fijan en S10. **Login (`TV2-007`):** 30 peticiones cada 10 minutos por IP para el inicio y otras 30 para la vuelta; en IPv6 cuenta la red `/64`. **Invitaciones (`TV2-008`):** 30 vistas previas y 30 aceptaciones cada 10 minutos, contadas por IP y también por cuenta. **Archivos (`TV2-016`):** 600 `requestUpload` y 30 `importTrip` cada 10 minutos y cuenta. **General (`TV2-009`):** 300 peticiones por minuto y cuenta, y 900 por minuto e IP (en IPv6, por red `/64`), porque varias personas pueden compartir una IP.
- Una subida única puede chocar con un límite que la Beta no tenía. La app lo señala **antes** de enviar.

## 7. Evolución sin rupturas

La PWA puede tardar en actualizarse, así que la API debe aceptar al menos **la versión anterior del cliente** ([06, §6](06-despliegue-backup-y-auditoria.md)).

| Se puede en `v1`                                       | Exige `/api/v2`                                         |
| ------------------------------------------------------ | ------------------------------------------------------- |
| Añadir una operación                                   | Quitar o renombrar una operación, un campo o un `code`  |
| Añadir un campo **a una respuesta**                    | Hacer obligatorio un campo de una petición              |
| Añadir un campo **opcional** a una petición            | Cambiar el tipo, la unidad o el significado de un campo |
| Añadir un `code` a un `status` que la operación ya usa | Cambiar el `status` de un `code`                        |
| Ampliar un límite                                      | Reducir un límite                                       |

- **Enumerados:** añadir un valor a una respuesta rompe a un cliente que no lo espera. La app debe tratar uno desconocido sin fallar, y el valor se publica en la app antes que en la API.
- **Orden de despliegue:** primero la API y después la web. Como una petición con campos desconocidos se rechaza, la web no puede ir por delante.
- **Los esquemas de respuesta llevan `additionalProperties: false`** para que las pruebas de `api/` detecten un dato que no debería salir, por ejemplo PII. **No obliga al cliente**, que ignora lo que no conoce.
- `TripBundle` lleva su propio `formatVersion`.
- **Retirar algo:** se marca `deprecated` y se mantiene mientras lo use la versión anterior del cliente. `X-Traveler-Client` permite medirlo.
- **Tipos de la app:** `traveler-v1.ts` se genera del YAML con `npm run api:types`. La CI lo repite y falla si no coincide, así que un cambio del contrato que rompa la app no compila.
- **Rupturas:** `api.yml` compara el YAML con el de `main` (`oasdiff`) y falla si un cambio rompe al cliente publicado (`TV2-020`). `api/openapi/compatibilidad.txt` permite añadir campos a una respuesta, como dice la tabla.

## 8. Para S09 y S10

- **Prueba de contrato:** cada operación con cada rol, según [08, §4](08-matriz-de-permisos.md#4-pruebas), y comparada con el YAML.
- **Reintento:** repetir un aporte ya guardado con la misma clave responde bien aunque la versión haya cambiado.
- **Carreras:** dos pagos con la misma `balanceRevision`; dos primeros aportes con `If-None-Match: *`; aceptar dos veces la misma invitación.
- **Tasa al cambiar de estado (`D-128`).** Una partida prevista y sin tasa, como las que salen de la ruta, toma la tasa vigente del viaje cuando pasa a gasto real. La que ya era gasto real sin tasa conserva `legacy-2026-11`, para no mover saldos. La app hace lo mismo desde `TV2-011`.
- **Un archivo en dos entidades:** el segundo enlace responde `422`, también con dos peticiones a la vez.
- **Invitación de un `owner` expulsado:** deja de valer en el acto.
- **Duplicar con Garage caído a mitad:** no queda viaje, y la limpieza borra lo copiado.
- **Rol cambiado a mitad:** un `editor` que pasa a `viewer` recibe `403`, no `409`.
- **PII:** ninguna respuesta distinta de `/personal-data` contiene un valor de una ficha.
- **Logs:** ni tokens, ni URL firmadas, ni textos buscados.
- **Tamaño del cuerpo:** Tomcat solo limita por configuración los formularios, no el JSON. Hace falta un filtro propio: 256 KB, y 5 MB solo en `importTrip`. Cuenta los bytes leídos, porque `Content-Length` puede faltar. `backchannelLogout` no recibe JSON.
- **Campos desconocidos:** Jackson 3 los ignora por defecto. Hay que activar `FAIL_ON_UNKNOWN_PROPERTIES` para responder `400` (`T-02`).
- **Ausente no es `null`:** un campo obligatorio que falta es un `400`; en un `PATCH`, un campo ausente no se cambia.
- **`Cache-Control`:** Spring Security envía `no-cache, no-store, max-age=0, must-revalidate`. El contrato fija exactamente `no-store`: hay que sustituir la cabecera.
- **Errores:** `ProblemDetail` (`spring.mvc.problemdetails.enabled=true`) no trae `code` ni `correlationId`, y sus textos pueden incluir valores recibidos. Se rellenan `type`, `title` y `code` con el catálogo de §2, y no se envía `instance`, que llevaría la ruta con sus ids. Vale también para los errores que salen de un filtro.
- **Actuator:** solo en el puerto interno ([06, §7](06-despliegue-backup-y-auditoria.md#7-observabilidad-mínima)).

## 9. Añadidos aceptados en la revisión

Los cambios del cierre de S08 están en su [resolución](../../second-reviews/S08/s08-cierre-resolucion.md) (`D-115`, `D-116`). Los de esta tabla surgieron al redactar el contrato. El PO los aceptó el 22-dic-2026 (`D-110`).

| Añadido                                                                                                                         | Motivo                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `impactRevision` obligatoria al borrar la cuenta                                                                                | Los viajes pueden cambiar entre la consulta y el borrado, que es irreversible           |
| `getTripImport`                                                                                                                 | Reanudar los adjuntos sin enviar otra vez 5 MB                                          |
| Borrar una ficha de datos personales, o vaciar una experiencia, deja la fila vacía                                              | Que la versión no retroceda. No queda ningún dato. Matiza [02](02-modelo-relacional.md) |
| 500 integrantes con las bajas, 300 países, 3.650 noches, 2.000 experiencias y 2.000 claves vistas (se olvidan las más antiguas) | La Beta no tiene tope y el contrato lo necesita                                         |
| Con la ruta sin aprobar **se puede reabrir el fondo, pero no confirmar un aporte pendiente**                                    | Confirmarlo cambia los saldos reales; en la Beta también está bloqueado                 |
| Cualquier miembro puede borrar su propia ficha de datos personales                                                              | Es su derecho de supresión                                                              |
| `no-store` en toda la API                                                                                                       | Más simple y seguro que decidirlo operación a operación                                 |
