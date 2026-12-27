# Backend V1: mapping y subida única de viajes locales

> **Aceptado** por el PO el 22-dic-2026 con ADR-010 (`TV2-001`, `D-95`). Revisado en el cierre de S08 (`D-111` a `D-116`). Sigue abierta `P-10` ([índice](README.md#pueden-esperar-a-s09s12)). Las rutas definitivas están en [09](09-convenciones-api-y-transicion.md#3-trazabilidad).

## 1. Dos versiones que no hay que confundir

| Qué                          | Versión actual | Dónde                                                |
| ---------------------------- | -------------- | ---------------------------------------------------- |
| Esquema de IndexedDB (Dexie) | **`v7`**       | `traveler-db.ts`. La `v7` solo añadió `geocodeCache` |
| Formato del respaldo JSON    | **`v6`**       | `backup-format.ts` (`NATIVE_VERSION`)                |

`D-82` habla de «`IndexedDB` o respaldo `v6`»: son dos orígenes distintos.

## 2. Agregado local ↔ tablas ↔ recurso

| Agregado (Beta)                 | Tabla Dexie                      | Tablas PostgreSQL                                                       | Recurso orientativo                                | Versión           |
| ------------------------------- | -------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------- | ----------------- |
| `Trip`                          | `trips`                          | `trip`, `trip_member`, `trip_origin`, `trip_group`, `trip_group_member` | `/trips/{tripId}`                                  | Una, la de `trip` |
| `Trip.members[].personalData`   | `trips`                          | `member_personal_data`                                                  | `/trips/{tripId}/members/{memberId}/personal-data` | **Propia**        |
| `TripPlan`                      | `tripPlans`                      | `trip_plan`, `route`, `route_stop`, `painted_country`                   | `/trips/{tripId}/plan`                             | Una               |
| `TripPlan.editingRouteId`       | `tripPlans`                      | `trip_user_state`                                                       | `/trips/{tripId}/my-state`                         | Sin versión       |
| `BookingGate`                   | `bookingGates`                   | `booking_gate`, `booking_checklist_task`                                | `/trips/{tripId}/booking-gate`                     | Una               |
| `BookingItem`                   | `bookingItems`                   | `booking_item`, `booking_item_participant`                              | `/trips/{tripId}/booking-items/{id}`               | Una por partida   |
| `AgendaEntry`                   | `agendaEntries`                  | `agenda_entry`                                                          | `/trips/{tripId}/agenda-entries/{id}`              | Una por entrada   |
| `Experience`                    | `experiences`                    | `experience`                                                            | `/trips/{tripId}/experiences/{itemKey}`            | Una por elemento  |
| `Payment`                       | `payments`                       | `payment`                                                               | `/trips/{tripId}/payments/{id}`                    | Una por pago      |
| `CommonFund`                    | `commonFunds`                    | `common_fund`, `fund_contribution`                                      | `/trips/{tripId}/common-fund`                      | Una               |
| `TripExchangeRates`             | `tripExchangeRates`              | `trip_exchange_rates`, `trip_exchange_rate`                             | `/trips/{tripId}/exchange-rates`                   | Una               |
| `ActivityEntry`                 | `activity`                       | `activity_log`                                                          | `/trips/{tripId}/activity`                         | Sin versión       |
| Archivo (`FileRef` + `Blob`)    | `files`                          | `file_object` + objeto S3                                               | `/trips/{tripId}/files/{fileId}`                   | Inmutable         |
| `TravelerProfile`               | `profile`                        | `user_account`, `user_seen_notification`                                | `/me`                                              | Una               |
| Balance y liquidación (cálculo) | —                                | —                                                                       | `/trips/{tripId}/balance` (solo lectura)           | `balanceRevision` |
| — (nuevo)                       | —                                | `trip_membership`, `trip_invitation`                                    | `/trips/{tripId}/memberships`, `/invitations`      | Una por membresía |
| — (nuevo)                       | —                                | `trip_import`                                                           | `/trip-imports`                                    | —                 |
| — (nuevo)                       | `geocodeCache` (modo sin cuenta) | `geocode_cache`                                                         | `/places/search`                                   | —                 |

**Se quedan en el dispositivo:** `backups`, `migrations`, `legacyPayloads`, `meta` y el tema.

### Cómo cambia la versión

En la Beta, el caso de uso incrementa `version` y el repositorio comprueba que lo guardado sea `version − 1`. Con la API:

1. El cliente lee el agregado con su versión, por ejemplo `7`.
2. Envía el comando con `If-Match: "7"`.
3. El servidor guarda y devuelve `8`, o responde `409` con la versión actual.

La app no traduce guardados, sino casos de uso: el adaptador envía la versión que vio la persona y **adopta la que devuelve el servidor** ([09, §5](09-convenciones-api-y-transicion.md#cómo-lo-hace-la-app-tv2-011)).

Los agregados que pueden no existir (`common_fund`, `trip_exchange_rates`, `experience`) se crean con `If-None-Match: *`, para que dos altas a la vez no se pisen.

## 3. Correspondencia de campos

Solo se listan los campos que cambian de forma. El resto pasa con el mismo nombre en `snake_case`.

| Campo del dominio                                                         | PostgreSQL                                                                | Nota                                                                                                                                                                                        |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Trip.definition.dates {start, end}`                                      | `start_date`, `end_date`                                                  |                                                                                                                                                                                             |
| `Trip.definition.budgetGoal`                                              | `goal_scope`, `goal_minor`, `goal_currency`                               |                                                                                                                                                                                             |
| `Trip.definition.cover`, `Experience.photo`, `*.receipt`                  | `*_file_id` → `file_object`                                               | El MIME y el tamaño viven en `file_object`                                                                                                                                                  |
| Orden de `members`, `origins`, `groups`, `stops`, aportes y participantes | `position`                                                                | El orden de los arrays tiene significado                                                                                                                                                    |
| `Member.livesIn`                                                          | `lives_in` + `origin_id`                                                  | `null` → `none`                                                                                                                                                                             |
| `Member.itinerary.*`, `Origin.preferences.*`                              | Columnas de `trip_member` y `trip_origin`                                 |                                                                                                                                                                                             |
| `Member.travelerProfileId`                                                | **No se guarda**                                                          | Lo sustituye `trip_membership.member_id`. En la subida sirve solo para proponer el vínculo                                                                                                  |
| `Stop.place.*`, `Stop.paint.*`, `Stop.customRates.*`                      | Columnas de `route_stop`                                                  | Tarifa ausente ≠ tarifa 0                                                                                                                                                                   |
| `TripPlan.paintedCountries` (mapa)                                        | Una fila por país                                                         |                                                                                                                                                                                             |
| `BookingItem.direction` ausente                                           | `expense`                                                                 | La API la devuelve siempre                                                                                                                                                                  |
| `BookingItem.payer`                                                       | `payer_kind` + `payer_member_id`                                          |                                                                                                                                                                                             |
| `BookingItem.participants.ids` + `split.entries`                          | `booking_item_participant`                                                | El conjunto coincide si el reparto no es `equal`                                                                                                                                            |
| `split.entries[].shares` (2 decimales)                                    | `share_hundredths`                                                        | `1,5` → `150`                                                                                                                                                                               |
| `BookingItem.source`                                                      | `source_kind`, `source_route_id`, `source_stop_id`, `source_from_stop_id` |                                                                                                                                                                                             |
| `appliedRate.rate` (`"108/100"`)                                          | `rate_num`, `rate_den`                                                    | Sin simplificar. En la API sigue siendo texto                                                                                                                                               |
| `Contribution.amountEur`                                                  | `amount_eur_minor`                                                        | Se copia; no se recalcula                                                                                                                                                                   |
| `BookingGate.legacyImport`, `CommonFund.legacyImport`                     | **No se guardan**                                                         | Los aportes huérfanos de `D-55` viajan en `commonFund.legacyOrphans` (número e importe en EUR) y pasan a `trip_import.notices` con el código `LEGACY_FUND_ORPHANS`, para no perder el aviso |
| `legacyId` de cualquier entidad                                           | **No se guarda**                                                          | Es traza de la migración local; se conserva en el dispositivo                                                                                                                               |
| `meta.createdAt`                                                          | `created_at`                                                              | Se conserva en la subida                                                                                                                                                                    |
| `meta.updatedAt`                                                          | `updated_at`                                                              | Lo pone el servidor                                                                                                                                                                         |
| `meta.version`                                                            | `version`                                                                 | Empieza en 1 en el servidor, **salvo en `TripExchangeRates`** (§3.1)                                                                                                                        |

`amountMinor` viaja en JSON como número entero. Nunca se envían decimales.

### 3.1 La versión de las tasas no se puede reiniciar

La app nombra la tabla de un viaje con su versión: `trip-<versión>`. Ese nombre queda guardado en cada gasto, pago y aporte (`appliedRate.tableVersion`). Si la versión volviera a 1, `trip-3` podría designar dos tablas distintas. Los saldos no cambiarían, porque cada importe guarda también su fracción, pero se perdería la trazabilidad de `D-48`.

Hoy ya puede repetirse en la app: restablecer las tasas borra la fila y duplicar un viaje la crea con versión 1, mientras los importes copiados conservan su `trip-N`. Por eso el servidor:

- al subir, empieza en el **máximo** entre la versión local y todos los `trip-N` que aparezcan en los `appliedRate` del viaje, aunque no haya tasas propias;
- al duplicar, aplica la misma regla;
- al restablecer, **vacía** las tasas sin borrar la fila.

En todos los casos, el primer cambio posterior usa una versión que nadie ha usado.

## 4. Dónde guarda la app los viajes con cuenta

Una base IndexedDB aparte, `serbaros-traveler-account-copy`, además de la actual `serbaros-traveler` (`TV2-022`). La propuesta inicial era una base por cuenta. Es una sola, con la cuenta en la clave, para que guardar y comprobar que la copia sigue abierta sean una misma transacción (`D-142`): así una pestaña con una lectura a medias no la recupera después de salir en otra.

- La base local de la Beta no cambia de esquema y el modo sin cuenta sigue igual (`D-85`).
- Cerrar sesión borra la réplica entera sin tocar los viajes locales. Así `D-20` («cerrar sesión no borra los viajes») sigue siendo cierta para los locales.
- Dos cuentas en el mismo navegador no mezclan datos: cada lectura va por cuenta.
- «Borrar todos los datos» también vacía la réplica (`D-141`).
- La réplica es de **solo lectura** sin conexión. Los repositorios de escritura con cuenta son HTTP.

Reglas de la réplica:

| Regla                                         | Motivo                                                                       |
| --------------------------------------------- | ---------------------------------------------------------------------------- |
| No contiene `member_personal_data`            | `D-82` pide consultar itinerario, reservas, localizadores y balances, no PII |
| Se borra al cerrar sesión                     | Dispositivos compartidos                                                     |
| El viaje se borra al recibir `404`            | La persona perdió el acceso o el viaje ya no existe                          |
| Se bloquea tras 30 días sin conexión (`D-92`) | Limita la lectura de quien perdió el acceso y no vuelve a conectarse         |
| Muestra la fecha de la última actualización   | El dato puede estar anticuado. Es la de la parte más antigua del viaje       |

## 5. Subida única (`0.1.x` → `1.0.0`)

La persona elige qué viajes sube (`D-82`). Nada sube solo.

### Dos orígenes, un solo camino

- **Viajes del dispositivo:** se leen con los repositorios de la app, que ya los validan.
- **Respaldo `v6`:** se importa antes en la app, con su vista previa, y después se sube como cualquier viaje local.

El servidor recibe así un único formato, `TripBundle v1`: los agregados de un viaje en JSON, sin archivos. No hay un segundo lector de formatos legacy en `api/`.

**Límite conocido:** importar un `v6` crea una copia con ids nuevos (ADR-014). Quien importe y suba dos veces el mismo respaldo tendrá dos viajes. La app avisa si en la cuenta ya hay uno con el mismo título y fechas, pero no lo impide: el título nunca es clave.

### Pasos

1. **Preparar en el dispositivo.** Se consumen los datos legacy pendientes de ese viaje (`legacyPayloads`) con los casos de uso que ya existen. Si algo no se puede leer, no se sube y se explica por qué.
2. **Revisar.** La pantalla enumera lo que sube, lo que se queda y lo que supera los límites del servidor.
3. **Elegir.** Casillas para datos personales, localizadores y adjuntos. Se muestra quién podrá verlos. De inicio van marcados los localizadores y los adjuntos, no los datos personales (`D-143`). La de adjuntos llega con `TV2-027` (`D-144`, `D-156`).
4. **Enviar el viaje** con `Idempotency-Key`, el SHA-256 del contenido y los **saldos netos** calculados en el dispositivo.
5. **Validar y guardar** en una transacción. El servidor aplica sus reglas y recalcula los saldos. **Si algún saldo difiere en un céntimo, no guarda nada** y responde `422`. Esto detecta también divergencias entre las reglas de `app/` y `api/`. En la misma transacción crea las fichas de los archivos elegidos, en `pending`; las referencias a los no elegidos quedan vacías.
6. **Subir los archivos** uno a uno, cada uno con su `fileId`. Hasta que terminan, el viaje muestra «adjuntos pendientes» y se puede reanudar.
7. **Terminar.** Quien sube queda como `owner` y confirma qué integrante es. El original local queda intacto, marcado como «subido» y en solo lectura (`D-94`).

### Casos de repetición y conflicto

Los UUID de los viajes migrados son deterministas (`D-24`): dos personas que migraron el mismo respaldo legacy tienen **el mismo `TripId`**. No es un caso raro en un viaje en grupo.

| Situación                                                                                        | Respuesta                                                                                                                                     |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Misma clave de idempotencia y mismo contenido                                                    | El resultado de la primera vez, si sigue siendo miembro                                                                                       |
| Misma clave y contenido distinto                                                                 | `422`                                                                                                                                         |
| El mismo usuario ya lo subió **y sigue siendo miembro**                                          | Devuelve el viaje existente, sin cambiar nada, aunque el contenido local sea otro                                                             |
| El viaje existe y el usuario es miembro, pero no lo subió                                        | Avisa de que ya está en su cuenta y lo abre                                                                                                   |
| El viaje existe y el usuario **no** es miembro, **aunque lo subiera él** y después lo expulsaran | `409` genérico, sin título, dueño ni fechas. **No se une ni se sobrescribe.** Ofrece pedir una invitación o subirlo como copia con ids nuevos |
| Se corta la red a mitad                                                                          | El viaje se guarda entero o no se guarda. Los archivos se reanudan                                                                            |
| El viaje subido se borró después del servidor                                                    | Se puede subir otra vez, con confirmación                                                                                                     |

La **membresía actual se comprueba siempre primero**, antes que el registro de la subida.

La copia con ids nuevos la hace la app con `DuplicateTrip`, que ya remapea referencias, archivos y claves de agenda.

### Datos locales incoherentes

La Beta tolera referencias a integrantes que no existen, sobre todo en datos del legacy. PostgreSQL no. El paso 1 los trata así, según cómo afectan hoy al saldo:

| Dato                                              | Qué hace hoy la app                                   | Al subir                                                                    |
| ------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------- |
| Participante inexistente o repetido               | Lo ignora                                             | Se quita, con aviso. Si el reparto es desigual, la persona lo corrige antes |
| Pagador inexistente                               | Ignora el gasto en los saldos                         | Pasa a «sin pagador», con aviso: los saldos no cambian                      |
| Pago con un integrante inexistente                | **Cuenta para la otra persona**                       | No se corrige solo: la persona decide antes de subir                        |
| Aporte de un integrante inexistente               | Forma parte del fondo                                 | Igual: decide la persona                                                    |
| Tasa que no corresponde a la moneda de la partida | La ignora y usa `legacy-2026-11` en los gastos reales | Se sube sin tasa, que significa lo mismo                                    |

La comparación de saldos del paso 5 confirma que ninguna corrección ha cambiado una cifra.

### Lo que no sube

| Dato                                                   | Motivo                                                                                  |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Historial importado del legacy                         | Es texto libre y puede contener nombres. La bitácora de la Beta sí sube, porque usa ids |
| Respaldos, trazas de migración y `legacyId`            | Solo sirven en el dispositivo                                                           |
| Datos personales, localizadores o adjuntos no marcados | Elección de la persona. Se avisa de que quien reciba la invitación no los verá          |

### Límites de tamaño

Varios textos no tienen máximo en la Beta: título del viaje, nombres, reseñas, notas de agenda, `returnTo` y lugares. El servidor necesita uno. **Nunca se recorta en silencio**: el paso 2 señala cada campo que no cabe y la persona lo corrige.

Confirmado en `D-104` (lista completa en [09, §6](09-convenciones-api-y-transicion.md#6-límites)): 200 caracteres en títulos y nombres, 2.000 en ubicaciones y textos medios, 10.000 en reseñas y notas de agenda, y 5 MB para el viaje sin archivos.

## 6. Dependencias de calendario

- La API ya admite los adjuntos (`TV2-016`); la app los enviará con `TV2-027` (S12). La subida ya está construida sin ellos (`TV2-023`, `D-144`), pero **no se abre a usuarios reales sin adjuntos ni backups** (`TV2-018`, también en S12): hasta entonces, `ACCOUNT_ENABLED` sigue en `false` en `production`.
- `TV2-002` define `TripBundle v1` y sus errores.
- `TV2-010` comprueba los saldos con los fixtures ampliados.
