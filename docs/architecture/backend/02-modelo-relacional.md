# Backend V1: modelo relacional preliminar

> **Aceptado** por el PO el 22-dic-2026 con ADR-010 (`TV2-001`, `D-95`). Siguen abiertas `P-6`, `P-7` y `P-9` a `P-12` ([índice](README.md#pueden-esperar-a-s09s12)). Es un diseño lógico: el esquema Prisma y las migraciones son de `TV2-005`. No se ha ejecutado contra PostgreSQL.
> Fuente: agregados de la Beta `0.1.0` en `app/src/app/features/*/domain`. La correspondencia campo a campo está en [03-mapping-y-subida-unica.md](03-mapping-y-subida-unica.md).

## 1. Convenciones

| Tema            | Regla                                                                                                                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Identificadores | `uuid` generado en el cliente (ADR-019). Las tablas de un viaje tienen **clave primaria compuesta `(trip_id, id)`**                                                                                                      |
| Claves foráneas | Compuestas, con `trip_id`: la base de datos impide apuntar a algo de otro viaje                                                                                                                                          |
| Raíz (**R**)    | `version integer NOT NULL CHECK (version >= 1)`, `created_at`, `updated_at` (`timestamptz`), `created_by` y `updated_by` (`uuid` de `user_account`, anulables)                                                           |
| Escritura       | `UPDATE … WHERE trip_id = ? AND id = ? AND version = <base>` y `version + 1`. Cero filas = conflicto. Cambiar una hija sube siempre la versión de su raíz                                                                |
| Dinero          | Pareja `*_minor bigint` + `*_currency char(3)`. Escala 2 en las 12 monedas, también en `COP`, `JPY` y `CLP` (ADR-024). `CHECK` de moneda y de valor absoluto ≤ `9007199254740991`, porque el cliente usa enteros seguros |
| Tasas           | Numerador y denominador en `bigint`, **sin simplificar la fracción**. Hasta 18 cifras, como valida hoy la app                                                                                                            |
| Listas cerradas | `text` + `CHECK`. Se amplían con una migración simple; un `ENUM` de PostgreSQL es más rígido                                                                                                                             |
| Fechas          | `date` para `LocalDate`, `time` para `LocalTime`, `timestamptz` para `Instant`                                                                                                                                           |
| Orden           | Columna `position` en toda lista ordenada. **Afecta al dinero:** el céntimo sobrante de un reparto se asigna por orden de alta (`D-13`)                                                                                  |
| Borrado         | Físico. Sin tombstones hasta la `1.1` (ADR-019)                                                                                                                                                                          |

**`NO ACTION` y no `RESTRICT`.** Las claves hacia `trip_member` impiden borrar un integrante con historial (`D-16`). Con `RESTRICT`, borrar el viaje entero en cascada también podría fallar, porque PostgreSQL lo comprueba en el acto. `NO ACTION` lo comprueba al final de la sentencia, cuando la cascada ya ha borrado las partidas. `TV2-005` lo prueba con un viaje completo.

**Claves hacia `file_object`.** Son cuatro y todas llevan `ON DELETE SET NULL` **limitado a la columna del archivo**:

| Clave foránea                                                           | Al borrar el archivo                   |
| ----------------------------------------------------------------------- | -------------------------------------- |
| `trip (id, cover_file_id)` → `file_object (trip_id, id)`                | `ON DELETE SET NULL (cover_file_id)`   |
| `booking_item (trip_id, receipt_file_id)` → `file_object (trip_id, id)` | `ON DELETE SET NULL (receipt_file_id)` |
| `payment (trip_id, receipt_file_id)` → `file_object (trip_id, id)`      | `ON DELETE SET NULL (receipt_file_id)` |
| `experience (trip_id, photo_file_id)` → `file_object (trip_id, id)`     | `ON DELETE SET NULL (photo_file_id)`   |

- **La lista de columnas es obligatoria.** Sin ella, PostgreSQL pone a nulo toda la clave compuesta, también `trip_id` (o `trip.id`), que es clave primaria: el borrado fallaría.
- **El ciclo `trip` ↔ `file_object` no bloquea `DeleteTrip`.** `file_object.trip_id` es `ON DELETE CASCADE`. Al borrar el viaje, la cascada borra sus archivos y el `SET NULL` sobre `trip` ya no encuentra la fila.
- **No hace falta `DEFERRABLE`.** Tampoco ayudaría al borrar: PostgreSQL ejecuta `SET NULL` y `CASCADE` con la propia sentencia, aunque la clave sea diferible. Al crear, basta el orden: el viaje sin portada, la ficha del archivo y, por último, `cover_file_id`, todo en una transacción y con una sola versión.
- **`SET NULL` es la red de seguridad, no el procedimiento.** No vacía `receipt_name` ni sube `version`. De eso se encarga la purga (§8).

## 2. Vista general

```
user_account ──< trip_membership >── trip ──1:1── trip_plan ──< route ──< route_stop
                       │              │                └──< painted_country
                       │ member_id    ├──< trip_member ──1:0..1── member_personal_data (PII)
                       └──────────────┘       ▲  ▲  ▲
                                              │  │  │
      trip ──< booking_item ──< booking_item_participant
      trip ──< payment (from, to) ───────────┘  │
      trip ──1:0..1── common_fund ──< fund_contribution
      trip ──1:1── booking_gate ──< booking_checklist_task
      trip ──1:0..1── trip_exchange_rates ──< trip_exchange_rate
      trip ──< agenda_entry · experience · activity_log · file_object · trip_invitation
```

## 3. Identidad y acceso

### `user_account` (R)

| Columna             | Tipo y reglas                                                                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `id`                | `uuid` PK                                                                                                                                                                                                    |
| `issuer`, `subject` | `text NOT NULL`, `UNIQUE (issuer, subject)`                                                                                                                                                                  |
| `display_name`      | `text`, 1–60 (RN-65)                                                                                                                                                                                         |
| `email`             | `text`, **anulable** (ADR-026). Solo se guarda si `email_verified === true`; si no, `NULL`. Se actualiza en cada acceso. Solo sirve para que un `owner` confirme un vínculo. **Sin `UNIQUE`**: no identifica |
| `status`            | `active`, `deleting`                                                                                                                                                                                         |

No guarda contraseñas ni tokens. El correo se guarda solo por el motivo de [07, §5](07-identidad-y-sesiones.md#5-invitaciones) (ADR-026), y nunca sirve para identificar ni autorizar.

`user_seen_notification (user_id, notification_key)`: notificaciones vistas (RN-67).

### Sesiones (ADR-026)

El diseño está en [07](07-identidad-y-sesiones.md). Ninguna de estas tablas guarda tokens del proveedor.

| Tabla               | Clave               | Contenido y reglas                                                                                                                                                                                                                                                                                                   |
| ------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth_session`      | `id`                | `token_hash bytea UNIQUE` (SHA-256), `user_id` (FK, `CASCADE`), `provider_session_id` anulable, `created_at`, `last_seen_at`, `idle_expires_at`, `expires_at`, `revoked_at` anulable, `reauthenticated_at` anulable (solo lo pone un acceso con `purpose = 'reauth'`). Índices por `user_id` y `provider_session_id` |
| `login_attempt`     | `state_hash`        | `purpose` (`login`, `reauth`), `reauth_session_id` anulable (FK a `auth_session`, `CASCADE`) con `CHECK ((purpose = 'reauth') = (reauth_session_id IS NOT NULL))`, `created_at`, `nonce`, `code_verifier`, `return_to`, `browser_hash` (une el intento con la cookie temporal), `expires_at` (10 min). Un solo uso   |
| `identity_deletion` | `(issuer, subject)` | `requested_at`, `attempts`. **Sin FK**: sobrevive a la cuenta hasta borrar la identidad en el proveedor                                                                                                                                                                                                              |

### `trip_membership` (R)

| Columna              | Tipo y reglas                                                                                                                                                                                               |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trip_id`, `user_id` | PK. FK a `trip` (`CASCADE`) y a `user_account` (`NO ACTION`)                                                                                                                                                |
| `role`               | `owner`, `editor`, `viewer`                                                                                                                                                                                 |
| `member_id`          | Anulable. FK `(trip_id, member_id)` → `trip_member`. `UNIQUE (trip_id, member_id)`: una ficha, una cuenta                                                                                                   |
| `proposed_member_id` | Anulable (ADR-026). Vínculo **pendiente** de que un `owner` lo confirme. FK `(trip_id, proposed_member_id)` → `trip_member`, `ON DELETE SET NULL (proposed_member_id)`. No concede ningún acceso a la ficha |

- `CHECK (member_id IS NULL OR proposed_member_id IS NULL)`: vinculado o pendiente, nunca las dos cosas.
- **Confirmar** pasa la propuesta a `member_id` y la vacía. **Rechazar** solo la vacía. Ambas exigen que la propuesta siga siendo la que vio el `owner` (`UPDATE … WHERE proposed_member_id = :memberId`); si no, `409`.
- Varias cuentas pueden tener propuesta la misma ficha. Al confirmar una, las demás propuestas sobre ella se vacían en la misma transacción.
- Índice `(user_id, trip_id)` para «mis viajes».
- **Siempre queda al menos un `owner`.** No cabe en un `CHECK`: lo comprueba el caso de uso con `TripLock`.
- Borrar un integrante exige desvincular antes su cuenta. La baja (`D-16`) conserva el vínculo.

### `trip_invitation` (R)

| Columna                                    | Tipo y reglas                                                                                                                                                          |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trip_id`, `id`                            | PK                                                                                                                                                                     |
| `token_hash`                               | `bytea UNIQUE`. SHA-256 de un token aleatorio de 256 bits. **El token no se guarda**                                                                                   |
| `role`                                     | `editor` o `viewer`. **No admite `owner`**                                                                                                                             |
| `member_id`                                | Integrante **propuesto**, opcional. Al aceptar se copia en `trip_membership.proposed_member_id`, si la ficha sigue libre. No vincula: lo confirma un `owner` (ADR-026) |
| `status`                                   | `pending`, `accepted`, `revoked`. Caducada = `pending` con `expires_at` pasado                                                                                         |
| `expires_at`, `accepted_by`, `accepted_at` | Un solo uso                                                                                                                                                            |

Se acepta con un `UPDATE … WHERE status = 'pending' AND expires_at > now()`: si dos personas usan el enlace a la vez, solo entra una.

## 4. Trips

### `trip` (R)

| Columna                                     | Reglas                                                                                            |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `id`                                        | `uuid` PK                                                                                         |
| `title`                                     | No vacío (RN-01)                                                                                  |
| `start_date`, `end_date`                    | Anulables; `end_date >= start_date` (RN-02, RN-08)                                                |
| `members_min`, `members_max`                | `1 <= min <= max <= 99` (RN-03)                                                                   |
| `base_currency`                             | Una de las 12                                                                                     |
| `goal_scope`, `goal_minor`, `goal_currency` | Las tres nulas o las tres con valor; `goal_minor > 0`; `person` o `group` (RN-06)                 |
| `cover_file_id`                             | FK `(id, cover_file_id)` → `file_object (trip_id, id)`, `ON DELETE SET NULL (cover_file_id)` (§1) |
| `fields_config`                             | `jsonb`: seis campos con `optional` o `required` (RN-11)                                          |

### `trip_member`

| Columna                                       | Reglas                                                                                                                                                                                          |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trip_id`, `id`                               | PK. FK a `trip` (`CASCADE`)                                                                                                                                                                     |
| `position`                                    | `UNIQUE (trip_id, position)`. Orden de alta: no se reutiliza ni se reordena                                                                                                                     |
| `name`                                        | No vacío                                                                                                                                                                                        |
| `role`                                        | `organizer`, `traveler`, `partner`, `guest`. **Descriptivo: no autoriza** (`D-84`)                                                                                                              |
| `status`                                      | `confirmed`, `pending`, `inactive`                                                                                                                                                              |
| `color`                                       | Color hexadecimal                                                                                                                                                                               |
| `lives_in`, `origin_id`                       | `lives_in NOT NULL`: `none`, `origin`, `destination`. `CHECK ((lives_in = 'origin') = (origin_id IS NOT NULL))`. FK `(trip_id, origin_id)` → `trip_origin (trip_id, id)`, `ON DELETE NO ACTION` |
| `join_stop_id`, `leave_stop_id`               | Referencia blanda (§9)                                                                                                                                                                          |
| `arrival_mode`, `departure_mode`, `return_to` | Medio de transporte anulable y texto libre                                                                                                                                                      |

Borrar un origen no puede dejar a nadie en `origin` sin `origin_id`: un `SET NULL` incumpliría el `CHECK`. Por eso la clave es `NO ACTION` y `RemoveOrigin` pasa antes a sus residentes a `none`, en la misma transacción, como hace hoy la app.

### `member_personal_data` (R) — PII

PK `(trip_id, member_id)`, con FK a `trip_member` (`CASCADE`). Columnas anulables: `birth_date`, `document`, `city`, `country`, `phone`, `email`. Sin fila = sin datos.

Tiene versión propia por dos motivos. Un `editor` no la recibe, así que no puede devolverla ni borrarla por error. Y quien edita su ficha no entra en conflicto con quien edita el viaje. La regla RN-11 se comprueba al escribir esta ficha, donde sí están los datos.

### `trip_origin`, `trip_group` y `trip_group_member`

- `trip_origin`: PK `(trip_id, id)`; `position`, `name`, `name_key`, `country_name`, `lat`, `lon` (las dos o ninguna, en rango), `join_stop_id`, `leave_stop_id`, `arrival_mode`, `departure_mode`. `UNIQUE (trip_id, name_key)`: nombre único normalizado (RN-15).
- `trip_group`: PK `(trip_id, id)`; `position`, `name`, `types text[]` (al menos uno, de la lista cerrada).
- `trip_group_member`: PK `(trip_id, group_id, member_id)`; `position`. Que el grupo no quede vacío y que no haya dos grupos con las mismas personas (RN-19) lo garantiza el dominio.

## 5. Planning

### `trip_plan` (R)

PK `trip_id`. Columnas: `agenda_route_id NOT NULL`, `budget_tier` (`budget`, `mid`, `comfort`), `display_currency` y `route_style jsonb`, que es solo visual y se valida en el dominio.

`(trip_id, agenda_route_id)` → `route`, `DEFERRABLE INITIALLY DEFERRED`: el plan y su primera ruta se crean en la misma transacción y se apuntan mutuamente. Esta clave garantiza también que nunca haya cero rutas.

### `route` y `route_stop`

- `route`: PK `(trip_id, id)`; `position smallint CHECK (position BETWEEN 0 AND 2)`; `UNIQUE (trip_id, position) DEFERRABLE`; `name` 1–40; `created_at`. **El `CHECK` y el `UNIQUE` juntos impiden una cuarta ruta** (RN-22), incluso con dos altas a la vez.
- `route_stop`: PK `(trip_id, id)`, que hace único el `StopId` en todo el plan (C7); FK a `route` (`CASCADE`); `UNIQUE (trip_id, route_id, position) DEFERRABLE`.

| Columnas de `route_stop`                                          | Reglas                                                                                           |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `place_name`, `country_key`, `country_name_es`, `country_name_en` | `country_key` anulable                                                                           |
| `lat`, `lon`                                                      | `double precision`, en rango                                                                     |
| `nights`                                                          | `>= 0` (RN-28)                                                                                   |
| `transport_from_prev`, `connected_from_prev`                      | Medio de la lista cerrada; booleano                                                              |
| `lodging_*`, `food_*`, `leg_*`                                    | Importe y moneda, anulables a la vez. **`lodging_minor = 0` es «Casa 0 €» y no equivale a nulo** |
| `paint_color`, `paint_category`                                   | Color hexadecimal; `visited`, `wishlist`, `favorite`, `lived`, `custom`                          |

`painted_country`: PK `(trip_id, country_key)`; `color`, `category`, `name_es`, `name_en`.

### `trip_user_state`

PK `(trip_id, user_id)`; `editing_route_id`, con FK a `route` (`CASCADE`).

La ruta en edición es de quien edita, no del viaje. Si siguiera dentro de `trip_plan`, que una persona cambiara de pestaña movería la ruta de las demás y provocaría conflictos de versión. Un `viewer` ni siquiera podría elegir qué ruta mirar. Si no hay fila, se usa la ruta de agenda. Cambia la invariante de `TripPlan` en el servidor, aprobado en `D-103` (antes `P-8`).

## 6. Bookings

### `booking_gate` (R) y `booking_checklist_task`

- `booking_gate`: PK `trip_id`; `route_approved`, `budget_approved`, `members_confirmed`, `approved`.
- `booking_checklist_task`: PK `(trip_id, id)`; `id` es **texto** (`chk_1`… se repiten en todos los viajes); `position`, `text` (≤ 120), `done`.

### `booking_item` (R)

| Columna                                                                   | Reglas                                                                                                                          |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `trip_id`, `id`                                                           | PK                                                                                                                              |
| `category`                                                                | `lodging`, `transport`, `activities`, `food`, `other`                                                                           |
| `direction`                                                               | `NOT NULL DEFAULT 'expense'`; `expense` o `income`                                                                              |
| `title`                                                                   | 1–120                                                                                                                           |
| `status`                                                                  | `pending`, `reserved`, `paid`                                                                                                   |
| `cost_minor`, `cost_currency`                                             | `cost_minor >= 0`                                                                                                               |
| `payer_kind`, `payer_member_id`                                           | `member`, `fund`, `none`. `CHECK`: hay `payer_member_id` si y solo si `payer_kind = 'member'`. FK a `trip_member` (`NO ACTION`) |
| `participants_mode`                                                       | `auto`, `manual`                                                                                                                |
| `split_kind`                                                              | `equal`, `shares`, `exact`. `CHECK`: si no es `equal`, el modo es `manual`                                                      |
| `start_date`, `end_date`                                                  | Anulables, en orden                                                                                                             |
| `location`, `notes`, `code`                                               | ≤ 2000. `code` es el localizador (dato sensible)                                                                                |
| `url`                                                                     | Solo `http:` o `https:`; lo valida `SafeUrl`                                                                                    |
| `source_key`                                                              | Anulable. **Índice `(trip_id, source_key)` no único**: el legacy puede traer claves repetidas                                   |
| `source_kind`, `source_route_id`, `source_stop_id`, `source_from_stop_id` | Referencias blandas. `lodging` o `leg`                                                                                          |
| `route_stop_ref`                                                          | Referencia blanda                                                                                                               |
| `manually_edited`                                                         | Booleano (`D-45`)                                                                                                               |
| `rate_table_version`, `rate_from`, `rate_to`, `rate_num`, `rate_den`      | Las cinco nulas o las cinco con valor; `num` y `den` > 0; `rate_from = cost_currency`                                           |
| `receipt_file_id`, `receipt_name`                                         | FK a `file_object`, `ON DELETE SET NULL (receipt_file_id)` (§1); nombre ≤ 200                                                   |

**Sin tasa aplicada significa `legacy-2026-11`**, no la tasa actual del viaje. No se rellena al importar: cambiaría saldos ya cerrados.

### `booking_item_participant`

PK `(trip_id, item_id, member_id)`; `position`; `share_hundredths` (1–100000, partes con dos decimales guardadas como entero); `exact_minor` (> 0). `CHECK`: como mucho una de las dos. FK a `booking_item` (`CASCADE`) y a `trip_member` (`NO ACTION`).

Que `exact_minor` sume el total y que la columna usada corresponda a `split_kind` implica varias filas: lo valida el dominio dentro de la transacción.

## 7. Finance

### `payment` (R)

PK `(trip_id, id)`. `from_member_id` y `to_member_id` con FK (`NO ACTION`) y `CHECK (from_member_id <> to_member_id)`; `amount_minor > 0` y moneda; tasa aplicada en cinco columnas, **obligatoria**, con `rate_to = 'EUR'`; `type` (`full`, `partial`); `date`; `method` (los cinco de la app); `notes` ≤ 2000; `receipt_file_id`, con FK a `file_object` y `ON DELETE SET NULL (receipt_file_id)` (§1); `receipt_name` ≤ 200.

### `common_fund` (R) y `fund_contribution`

- `common_fund`: PK `trip_id`; `closed`.
- `fund_contribution`: PK `(trip_id, id)`; `position`; `member_id` (`NO ACTION`); `amount_minor > 0` y moneda; `amount_eur_minor`; tasa aplicada; `date`; `method` 1–40; `notes` ≤ 200; `status` (`paid`, `pending`); `origin` (`manual`, `deficit-share`, `deficit-advance`); `created_by` anulable (ADR-026): `D-90` deja a un `editor` borrar solo los aportes que registró, y el aporte no es una raíz.

`amount_eur_minor` se guarda aunque se podría calcular: es el valor convertido una sola vez al registrar el aporte (`D-13`). Puede ser 0 si el importe es muy pequeño.

Dos personas que aportan a la vez chocan en la versión del fondo. La segunda recibe `409` y reintenta: es lo que se busca, porque el cierre y el déficit necesitan ver un conjunto coherente.

### `trip_exchange_rates` (R) y `trip_exchange_rate`

- `trip_exchange_rates`: PK `trip_id`. Sin fila, o sin ninguna tasa, el viaje usa `legacy-2026-11`. Restablecer borra las tasas, no la fila: la versión nombra la tabla en `appliedRate` y nunca retrocede ([03, §3.1](03-mapping-y-subida-unica.md#31-la-versión-de-las-tasas-no-se-puede-reiniciar)).
- `trip_exchange_rate`: PK `(trip_id, currency)`; `currency <> 'EUR'`; `rate_num`, `rate_den`. Es parcial: las monedas que faltan heredan `legacy-2026-11` (ADR-024).

**No hay tabla de gastos ni de liquidaciones.** Los gastos son `booking_item` (C3) y los saldos se calculan.

## 8. Agenda y soporte

| Tabla                  | Clave                 | Contenido y reglas                                                                                                                                                                                                                       |
| ---------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agenda_entry` (R)     | `(trip_id, id)`       | `date`, `time` anulable, `type` (`activity`, `food`, `lodging`, `transport`, `note`), `title`, `location`, `notes`. Índice `(trip_id, date)`                                                                                             |
| `experience` (R)       | `(trip_id, item_key)` | `done`, `rating` 1–5 anulable, `review`, `photo_file_id` (FK a `file_object`, `ON DELETE SET NULL (photo_file_id)`, §1). `item_key` es una referencia blanda. Hay **una por elemento y viaje**, compartida por el grupo, como en la Beta |
| `activity_log`         | `(trip_id, id)`       | `at`, `category`, `text`, `actor_user_id` anulable. Índice `(trip_id, at DESC)`. Se recorta a 50 (RN-10). Cita a los integrantes por id (`{{m:…}}`), nunca por nombre                                                                    |
| `file_object`          | `(trip_id, id)`       | `kind` (`cover`, `photo`, `receipt`), `mime_type`, `size_bytes`, `sha256`, `object_key UNIQUE`, `status` (`pending`, `ready`, `rejected`), `uploaded_by`, `created_at`                                                                   |
| `file_deletion`        | `object_key`          | `requested_at`, `delete_after`, `attempts`. **Sin FK**: sobrevive al viaje para poder borrar sus objetos                                                                                                                                 |
| `trip_import`          | `(user_id, trip_id)`  | `idempotency_key`, `payload_sha256`, `bundle_version`, `status` (`awaiting_files`, `completed`), `counts jsonb`, `notices jsonb` (sin PII). FK a `trip` (`CASCADE`)                                                                      |
| `geocode_cache`        | `query_key`           | SHA-256 de la consulta normalizada, `results jsonb`, `fetched_at`, `expires_at` (índice). No guarda el texto ni quién buscó                                                                                                              |
| `idempotency_key`      | `(user_id, key)`      | `operation`, `request_sha256`, `resource_id`, `resource_version`, `expires_at` (24 h). No guarda la respuesta, que podría llevar PII                                                                                                     |
| `security_audit_event` | `id`                  | `at`, `actor_user_id`, `trip_id`, `action`, `outcome`, `target_id`, `correlation_id`. **Sin FK**, solo inserción, sin PII. Índices `(trip_id, at)` y `(actor_user_id, at)`                                                               |

La cola `file_deletion` no es un outbox de sincronización. Solo evita dejar archivos huérfanos, porque PostgreSQL y S3 no comparten transacción.

**Purga de archivos `pending`.** La subida única enlaza archivos que aún no han llegado ([05, §3](05-threat-model.md#3-archivos)). Si se abandonan, la limpieza hace todo esto en **una transacción** por archivo:

1. Bloquea la fila de `file_object` y comprueba que sigue en `pending` y ha caducado. Si la subida acaba de terminar, no la toca.
2. Quita la referencia en la entidad que lo enlaza. En `booking_item` y `payment` vacía **a la vez** `receipt_file_id` y `receipt_name`; si no, quedaría el nombre de un recibo que no existe. Sube la `version` de esa raíz, para que nadie guarde encima con datos antiguos.
3. Apunta el objeto en `file_deletion` y borra la fila de `file_object`.
4. Si era el último pendiente de la subida, `trip_import` pasa a `completed` con un aviso de los adjuntos que no llegaron.

Un archivo `rejected` que ya estaba enlazado sigue los pasos 2 a 4. `files` no escribe tablas ajenas (`BR-3`): declara un puerto `FileReferences` que implementa cada módulo dueño, como `TripDependents`.

## 9. Referencias blandas

No llevan clave foránea a propósito. Una partida reservada o una experiencia deben sobrevivir aunque se borre la parada de la que salieron.

`trip_member.join_stop_id` y `leave_stop_id`, sus equivalentes en `trip_origin`, `booking_item.source_*` y `route_stop_ref`, y `experience.item_key`.

El servidor exige que existan al escribirlas en una operación normal. La subida única las acepta rotas si ya lo estaban en el dispositivo, y lo indica en sus avisos.

## 10. Lo que garantiza cada capa

| Regla                                     | PostgreSQL             | Dominio            |
| ----------------------------------------- | ---------------------- | ------------------ |
| Referencias dentro del mismo viaje        | Sí (claves compuestas) | Sí                 |
| 1–3 rutas y ruta de agenda válida         | Sí                     | Sí                 |
| Integrante con historial no se borra      | Sí                     | Sí                 |
| Importes, monedas y fechas en rango       | Sí                     | Sí                 |
| Reparto exacto que suma el total          | No                     | Sí                 |
| Fusión de grupos iguales                  | No                     | Sí                 |
| Al menos un `owner`                       | No                     | Sí, con `TripLock` |
| Puerta única (`D-70`) y permisos (`D-84`) | No                     | Sí                 |

La autorización por filas de PostgreSQL (RLS) no se usa en la `1.0.0`. Las reglas de `D-84` son por campo y por comando, y RLS solo cubriría la pertenencia al viaje. Se puede añadir más adelante como segunda barrera.

## 11. Para `TV2-005`

- Escribir en SQL, dentro de las migraciones, lo que Prisma no expresa: `CHECK`, claves diferibles, `SET NULL` por columna e índices parciales.
- Convertir `bigint` a entero seguro en el mapper y fallar si no cabe.
- Probar con un viaje completo: borrado en cascada **con portada, recibos y fotos**, purga de un recibo `pending` enlazado, borrado de un origen con residentes, cuarta ruta, integrante con historial y dos escrituras con la misma versión base.
- Indexar las columnas de integrante de `booking_item`, `booking_item_participant`, `payment` y `fund_contribution`: PostgreSQL no indexa las claves foráneas por sí solo.
