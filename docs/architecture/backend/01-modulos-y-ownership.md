# Backend V1: módulos, dependencias y dueños de los datos

> **Aceptado** por el PO el 22-dic-2026 con ADR-010 (`TV2-001`, `D-95`). Revisado en el cierre de S08 (`D-111` a `D-116`). Sigue abierta `P-10` ([índice](README.md#pueden-esperar-a-s09s12)). Desarrolla [ADR-010](../decisions/ADR-010-arquitectura-backend-v1.md), con el stack de [ADR-027](../decisions/ADR-027-stack-backend-spring-boot.md), sobre el [modelo de dominio](../domain-model.md) de la Beta.

## 1. Módulos

Un solo proceso Spring Boot. Cada módulo es un paquete Java de `api/`, bajo el paquete raíz `com.serbaros.traveler` (`TV2-004`), con `domain`, `application`, `infrastructure` y `presentation`, salvo los de soporte que no tienen dominio.

### Contextos de negocio

| Módulo     | Contexto             | Raíces                                       | Responsabilidad                                                                  |
| ---------- | -------------------- | -------------------------------------------- | -------------------------------------------------------------------------------- |
| `identity` | Identity & Profile   | `UserAccount`                                | Cuenta, vínculo con el proveedor OIDC, nombre visible y notificaciones vistas    |
| `access`   | Trip Access (nuevo)  | `TripMembership`, `TripInvitation`           | Quién entra en cada viaje y con qué rol; vínculo entre cuenta e integrante       |
| `trips`    | Trip Management      | `Trip`, `MemberPersonalData`                 | Definición, integrantes, orígenes, grupos y PII                                  |
| `planning` | Planning             | `TripPlan`                                   | Rutas, paradas, países pintados y presupuesto; puerto `Geocoder`                 |
| `bookings` | Booking              | `BookingGate`, `BookingItem`                 | Puerta de aprobación, checklist, partidas y sincronización con la ruta           |
| `agenda`   | Agenda & Experiences | `AgendaEntry`, `Experience`                  | Entradas propias y experiencias. El calendario se calcula y no se guarda         |
| `finance`  | Finance              | `Payment`, `CommonFund`, `TripExchangeRates` | Pagos, fondo, tasas y cálculo del balance. Los gastos los lee de `bookings` (C3) |

### Soporte

| Módulo        | Responsabilidad                                                                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `files`       | Metadatos de adjuntos, puerto `FileStorage`, verificación y cola de borrado                                                                                  |
| `geocoding`   | Adaptador de `Geocoder` hacia Nominatim: caché, límite global e interruptor                                                                                  |
| `trip-import` | Subida única de viajes locales                                                                                                                               |
| `activity`    | Bitácora visible del viaje (RN-10, 50 entradas)                                                                                                              |
| `audit`       | Registro de seguridad, solo de inserción. No es la bitácora                                                                                                  |
| `platform`    | Configuración, salud, logs, `correlationId`, transacciones, idempotencia, `Clock` e IDs. Los puertos que usan los casos de uso están en `shared` (`TV2-005`) |

**Lo que no existe en el servidor:** Reporting y Notifications siguen siendo consultas del cliente sobre los datos que ya tiene. No hay `NotificationGateway` hasta Mobile (C6), ni un módulo «Settlement»: la liquidación es un cálculo.

### Paquetes que no son módulos

| Paquete     | Contenido                                                                                                                                                                                                                                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared`    | Kernel pequeño: `ProblemCode`; en `application`, `CurrentUser` y los puertos comunes, como `TransactionRunner`; y, en `presentation`, `PatchField`, `EntityVersion`, `@Text` y `TripParts`, con el que cada módulo aporta su parte a la lectura en bloque (`TV2-024`). Lo pueden usar todos y no depende de ninguno |
| `bootstrap` | Raíz de composición: clases `@Configuration` y configuración tipada. Conecta puertos y adaptadores; ningún módulo depende de ella                                                                                                                                                                                   |

En Java, `trip-import` es el paquete `tripimport`.

Las clases que genera jOOQ están en `com.serbaros.travelerdb`, fuera del paquete raíz: no son un módulo ni se guardan en Git. ArchUnit comprueba que cada módulo use solo las de sus tablas y que toda tabla tenga dueño (§3).

### Por qué `access` es un módulo propio

`Member` es una persona del viaje, tenga cuenta o no. `TripMembership` es el permiso de una cuenta. Cambian por motivos distintos: un viaje puede tener diez integrantes y dos cuentas, o un `viewer` que no viaja. `D-84` exige separarlos.

## 2. Dependencias permitidas

```
 shared    ◄── todos; platform implementa sus puertos

 identity ◄── access ◄── trips ◄── planning ◄── bookings ◄── finance
                                       ▲            ▲
                                       └── agenda ──┘

 files, activity, audit   ◄── los contextos de negocio, por puerto
 geocoding                ──► implementa el puerto Geocoder de planning
 cada contexto            ──► implementa su parte de la subida (puerto de trip-import)
```

La flecha apunta al módulo del que se depende. Todos los contextos de negocio consultan además `access` para autorizar.

Cuatro casos podrían crear un ciclo y se resuelven así:

- **`CreateTrip` y `DeleteTrip`** escriben datos de otros contextos. `trips` declara el puerto (`TripDependents`, como en la Beta) y cada contexto lo implementa; se conectan en la raíz de composición.
- **La vista previa de una invitación enseña el título del viaje.** `access` declara el puerto `TripTitles`, `trips` ofrece el dato y `bootstrap` los conecta.
- **La subida única escribe en todos los contextos.** `tripimport` declara el puerto de cada parte y su formato (`TripBundle`); cada contexto lo implementa y `bootstrap` los conecta. `tripimport` solo depende de `shared` y `access` (`TV2-023`).
- **`access` guarda un `member_id`** de `trips`. No lee el módulo: la clave foránea comprueba que el integrante existe en ese viaje. `trips` ya depende de `access`, así que `RemoveMember` puede llamar a su puerto sin crear un ciclo.

| Regla  | Descripción                                                                                                                                                                                           |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BR-1` | `domain` y `application` son Java puro: no importan `org.springframework.*`, `java.sql.*`, `org.jooq.*`, `software.amazon.awssdk.*` ni `jakarta.*`, ni leen variables de entorno                      |
| `BR-2` | jOOQ, sus clases generadas y JDBC solo se usan en `infrastructure/persistence`. Cada módulo usa solo las clases de sus tablas (§3); se prohíbe la clase global `Tables`, que da acceso a todas        |
| `BR-3` | Un módulo usa otro solo por su API pública (su paquete `application`, sin `application/port`) y a través de un puerto que declara él mismo (ADR-020). Nunca importa su dominio ni consulta sus tablas |
| `BR-4` | No hay ciclos entre módulos                                                                                                                                                                           |
| `BR-5` | Un controlador invoca casos de uso. No contiene reglas ni usa puertos de salida (`application/port`)                                                                                                  |
| `BR-6` | Todo caso de uso con `tripId` declara la capacidad que exige. Un test recorre los casos de uso y falla si alguno no la declara                                                                        |
| `BR-7` | `api/` no importa nada de `app/`, ni al revés (`D-88`)                                                                                                                                                |

Son el equivalente de `DR-01…DR-14` para `api/`. Se verifican en la CI con **ArchUnit** (`archunit-junit6`) desde `TV2-004`; las que dependen de las tablas, desde `TV2-005`. `BR-6`, desde `TV2-008`: un método público de `application` que recibe un `tripId` debe llamar al puerto `TripAccess` con su `Capability`. Los dos están en `shared`; el adaptador y la tabla de permisos, en `access`.

## 3. Dueño de cada dato

Solo el módulo dueño escribe sus tablas. Los nombres son los del [modelo relacional](02-modelo-relacional.md).

| Módulo        | Tablas                                                                                                                      |
| ------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `identity`    | `user_account`, `user_seen_notification`; `auth_session`, `revoked_session`, `login_attempt`, `identity_deletion` (ADR-026) |
| `access`      | `trip_membership`, `trip_invitation`                                                                                        |
| `trips`       | `trip`, `trip_member`, `member_personal_data`, `trip_origin`, `trip_group`, `trip_group_member`                             |
| `planning`    | `trip_plan`, `route`, `route_stop`, `painted_country`, `trip_user_state`                                                    |
| `bookings`    | `booking_gate`, `booking_checklist_task`, `booking_item`, `booking_item_participant`                                        |
| `agenda`      | `agenda_entry`, `experience`                                                                                                |
| `finance`     | `payment`, `common_fund`, `fund_contribution`, `trip_exchange_rates`, `trip_exchange_rate`                                  |
| `files`       | `file_object`, `file_deletion`                                                                                              |
| `geocoding`   | `geocode_cache`                                                                                                             |
| `trip-import` | `trip_import`                                                                                                               |
| `activity`    | `activity_log`                                                                                                              |
| `audit`       | `security_audit_event`                                                                                                      |
| `platform`    | `idempotency_key`, `removal_log`                                                                                            |

Las claves foráneas sí cruzan módulos: por ejemplo, el pagador de una partida apunta a `trip_member`. Es una garantía de integridad de la base de datos, no un permiso para leer o escribir la tabla ajena desde el código.

## 4. Transacciones y concurrencia

- **Puerto `TransactionRunner`** (`shared/application`), como en la Beta. El adaptador abre la transacción de Spring y los repositorios jOOQ la usan sin que `application` la conozca. Los casos de uso no llevan `@Transactional` ni `@Service`: se crean en clases `@Configuration`.
- **Eventos in-process** dentro de la misma transacción (ADR-020). El único sigue siendo `AgendaRouteChanged`.
- **Bloqueo por viaje.** El puerto `TripLock` (`SELECT … FOR UPDATE` sobre `trip`) serializa los cambios de un mismo viaje durante la transacción. Lo toman **todos los cambios de viaje, integrantes, plan y membresías** (`TV2-009`), **y los de reservas, agenda y finanzas** (`TV2-010`), y no solo los que dependen de varias filas: así la versión, las reglas entre agregados (una parada citada, la ruta de agenda y la puerta) y el recorte de la bitácora se comprueban sin carreras. `version` sigue detectando que alguien cambió el dato mientras otra persona lo editaba. Leer el viaje, el plan o el balance toma `FOR SHARE` en su raíz, para no mezclar dos versiones. El puerto está en `shared/application`; el adaptador, en `trips`, dueño de la tabla; y `bootstrap` los conecta.
- **Nadie espera sin fin.** Cada conexión de la API espera como mucho 5 s a un bloqueo (`lock_timeout`) y 15 s a una consulta (`statement_timeout`), menos de los 20 s que espera la app. Al agotarse, `503 SERVICE_UNAVAILABLE` y no se guarda nada. La migración no tiene esos límites.
- **Sin llamadas externas con la transacción abierta.** Los virtual threads no amplían el pool: con 10 conexiones, esperar a S3, Logto o Nominatim dentro de una transacción dejaría sin base de datos al resto.

| Caso de uso                                             | Escribe en                                | Protección                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CreateTrip`                                            | `trips`, `planning`, `bookings`, `access` | Una transacción; quien crea queda como `owner`                                                                                                                                                                                                                                                                                    |
| `SetAgendaRoute`, `DeleteRoute` (de agenda)             | `planning`, `bookings` (por evento)       | `TripLock` + versión de `TripPlan`. La puerta solo cambia de versión si la ruta estaba aprobada. Devuelve las dos versiones nuevas                                                                                                                                                                                                |
| `SyncBookingsFromRoute`, `ApproveBookingGate`           | `bookings`                                | `TripLock`: `sourceKey` no es único y dos ejecuciones a la vez duplicarían partidas. Aprobar la puerta también las genera si no hay ninguna                                                                                                                                                                                       |
| `RegisterPayment`, `SettleDeficit`                      | `finance`                                 | `TripLock` + revisión del balance (véase abajo)                                                                                                                                                                                                                                                                                   |
| `RemoveMember`                                          | `trips` y `access`                        | Claves foráneas: si tiene partidas, pagos o aportes, no se borra (`D-16`). Su cuenta no lo impide (`D-115`): antes de borrar la ficha, y en la misma transacción, `trips` llama al puerto de `access`, que vacía el vínculo, las propuestas y las invitaciones que lo citan y sube sus versiones. La cuenta conserva acceso y rol |
| `DuplicateTrip`                                         | Todos los contextos del viaje             | Una transacción, **después de copiar los archivos** (véase abajo). Cualquier miembro, **también `viewer`**, puede duplicar y queda como `owner` de la copia (`D-89`). **La PII solo se copia si es `owner` del original**; si no, como mucho la de su propia ficha                                                                |
| `ChangeMembershipRole`, `RemoveMembership`, `LeaveTrip` | `access`                                  | `TripLock`: siempre queda al menos un `owner`. Si la persona deja de ser `owner`, se revocan sus invitaciones pendientes (`D-115`)                                                                                                                                                                                                |
| Borrar la cuenta (`deleteMe`)                           | `identity`, `access` y los viajes propios | Una transacción con `TripLock` en cada viaje ([04, §4](04-datos-privacidad-y-retencion.md#borrar-la-cuenta))                                                                                                                                                                                                                      |
| `ImportTrip`                                            | Todos los contextos del viaje             | Una transacción                                                                                                                                                                                                                                                                                                                   |
| `DeleteTrip`                                            | Todos, en cascada                         | Una transacción; los archivos pasan antes a `file_deletion`                                                                                                                                                                                                                                                                       |
| Purga de archivos `pending`                             | `files` y el dueño de la referencia       | Una transacción por archivo, con el puerto `FileReferences` ([02, §8](02-modelo-relacional.md#8-agenda-y-soporte))                                                                                                                                                                                                                |

**Revisión del balance.** Si dos personas liquidan la misma deuda a la vez, se crean dos pagos distintos y ningún control de `version` lo detecta. Por eso la consulta del balance devuelve `balanceRevision`, un valor opaco calculado con los ids y versiones de partidas, pagos y fondo, y con la versión de `Trip`: un gasto sin participantes guardados se reparte entre todos los integrantes, así que añadir uno mueve el saldo. Registrar un pago o liquidar un déficit exige enviarlo. Si ha cambiado, el servidor responde `409` y la persona ve el balance nuevo antes de decidir.

**Duplicar copia primero los archivos (`D-115`).** S3 no participa en la transacción de PostgreSQL, y la copia no puede apuntar a los objetos del original: al borrar uno, el otro los perdería. El orden es este:

1. Autorizar y comprobar la idempotencia y el espacio de la cuenta ([09, §6](09-convenciones-api-y-transicion.md#6-límites)).
2. Apuntar las claves nuevas en `file_deletion`, con `delete_after` a 24 h, y copiar los objetos. Si el proceso se cae aquí, la limpieza normal los borra.
3. Abrir la transacción y comprobar otra vez la membresía y que los archivos citados siguen siendo los copiados. Registrar la clave de idempotencia, guardar el viaje y retirar esas claves de `file_deletion`. La clave no se gasta antes: si falla el almacén, se puede reintentar con la misma.

Si falla una copia, o los archivos cambian dos veces seguidas mientras se copian, responde `503 STORAGE_UNAVAILABLE` y no crea nada. Los adjuntos que en el original siguen `pending` no se copian: la referencia y `receipt_name` quedan vacíos. **Medido en local (`TV2-016`, `D-120`):** un viaje con 301 adjuntos (300 MB) se duplica en menos de 1 segundo, con 8 copias a la vez. Falta medirlo en el VPS.

`tripimport` hace las dos operaciones que mueven un viaje entero, subirlo y duplicarlo: cada módulo sabe leer y guardar su parte (`BundlePart`), y los ids se cambian en un solo sitio (`BundleCopy`). Quien duplica sigue siendo el mismo integrante en la copia (`D-159`).

**Puerta única (`D-70`).** Con `routeApproved = false`, el servidor rechaza registrar o eliminar pagos y aportes, confirmar un aporte pendiente (`D-110`), liquidar el déficit y cerrar el fondo, igual que la app. Reabrirlo sí se permite. La subida de un viaje existente no pasa por esta comprobación.

## 5. Autorización

La matriz completa está en [08](08-matriz-de-permisos.md) (`TV2-003`). Aquí se fijan los puntos en que `D-84` parte un agregado, porque obligan a separar comandos.

| Agregado             | `editor`                                                                                  | Solo `owner`                                                                                          |
| -------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `Trip`               | Meta de presupuesto, **solo con `UpdateBudgetGoal`** (`D-90`)                             | Baja de integrantes y borrado del viaje (`D-84`); definición, integrantes, orígenes y grupos (`D-90`) |
| `MemberPersonalData` | Solo la ficha vinculada a su cuenta (también `viewer`)                                    | La de cualquier integrante                                                                            |
| `TripPlan`           | Rutas, paradas, países y presupuesto                                                      | Cambiar `agendaRouteId`, **también borrando la ruta de agenda** (RN-25)                               |
| `BookingGate`        | Checklist (`D-90`)                                                                        | Aprobar y reabrir; los tres checks (`D-90`)                                                           |
| `BookingItem`        | Todo                                                                                      | —                                                                                                     |
| `CommonFund`         | Aportar                                                                                   | Cerrar y reabrir                                                                                      |
| `Payment`            | Registrar; borrar los pagos y aportes que registró; confirmar aportes pendientes (`D-90`) | Borrar pagos y aportes de otros; liquidar el déficit (`D-90`)                                         |
| `TripExchangeRates`  | Leer                                                                                      | Cambiar y restablecer                                                                                 |

- **La meta de presupuesto necesita su propio comando.** `goal_scope`, `goal_minor` y `goal_currency` viven en la tabla `trip`, junto a la definición que solo cambia un `owner`. Un `editor` puede cambiarla (`D-90`): `UpdateBudgetGoal` escribe únicamente esas tres columnas, y `UpdateTripDefinition` (solo `owner`) no acepta la meta. Los dos comparten la `version` de `Trip`. Hay un efecto permitido: al cambiar la moneda base, `UpdateTripDefinition` convierte la meta, como hoy en la app.
- **Duplicar no cambia el viaje original.** Por eso también puede hacerlo un `viewer` (`D-89`), que ya consulta todo lo que se copia. La copia incluye localizadores y recibos, y **sigue siendo suya aunque después lo expulsen**.
- **La tasa aplicada la pone el servidor.** `appliedRate` no se acepta en las altas ni ediciones de partidas, pagos y aportes. Si el cliente la enviara, un `editor` cambiaría el saldo sin tocar las tasas. Solo la subida única conserva las tasas ya guardadas.
- **La «ficha propia»** es el integrante de `trip_membership.member_id`. `travelerProfileId` no autoriza nada: lo escribe el cliente.
- **Añadir un integrante admite su ficha en el mismo comando.** Si el viaje exige algún dato (RN-11), sin esa ficha el alta se rechaza. Se escriben los dos en una transacción.
- **Invitar no puede dar el rol `owner`.** Un co-`owner` se nombra después, sobre una membresía ya aceptada.

## 6. Límites con las otras historias de S08

| Tema         | `TV2-001` (este documento)                                            | `TV2-003`                                                         | `TV2-002`                                       |
| ------------ | --------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------- |
| Identidad    | Puerto `IdentityVerifier` → `{issuer, subject}`; tabla `user_account` | Proveedor, flujo, sesión, refresh, revocación y borrado de cuenta | Esquema de seguridad en OpenAPI                 |
| Permisos     | Dónde se comprueban y qué comandos se separan                         | Matriz de roles por operación                                     | Códigos `403` y `404` por operación             |
| Invitaciones | Tabla, estados y reglas                                               | Caducidad, canal y aceptación con sesión                          | Recursos y errores                              |
| Concurrencia | `version`, `If-Match`, `409`, `balanceRevision` e idempotencia        | —                                                                 | Cabeceras, formato del error y cuerpo del `409` |
| Recursos     | Lista de recursos por agregado                                        | —                                                                 | Rutas, DTO, paginación, filtros y versionado    |

`D-82` fija `409` para el conflicto de versión. En HTTP, un `If-Match` que falla se responde normalmente con `412 Precondition Failed`. Se mantiene `409`; `TV2-002` debe documentarlo para que ningún cliente genérico espere `412`.
