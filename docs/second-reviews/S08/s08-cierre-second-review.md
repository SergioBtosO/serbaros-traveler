# Segunda opinión de cierre · Sprint 8 (backend V1 `1.0.0`)

**Fecha:** 22-dic-2026 · **Commit:** `a074cba` (`development`), rama `chore/S08-cierre` · **Modo:** solo lectura
**Veredicto:** **LISTO CON OBSERVACIONES.** 0 bloqueantes, 10 mayores y 8 menores.

S08 cumple su DoD. S09 puede empezar por `TV2-004` en cuanto se cierre `P-7`. Antes de la primera migración de `TV2-005` conviene corregir el modelo 02: el contrato aceptado pide datos que sus tablas no guardan.

## 1. Alcance y artefactos revisados

- `AGENTS.md`, `S08-arranque.md` y `S08-decisiones-po.md` (`D-82` a `D-110`).
- `docs/architecture/backend/README.md` y 01 a 09, completos. ADR-010 y ADR-026, completos. ADR-022, solo las alternativas.
- `api/openapi/traveler-v1.yaml`: las 115 operaciones y todos los esquemas, con un volcado estructurado. No leí uno a uno los ejemplos ni los parámetros.
- `domain-model.md`, solo la parte de Booking.
- Código de la Beta: partes de `trips`, `planning`, `bookings`, `agenda`, `finance` y `data-portability`.
- Criterios de `TV2-001` a `TV2-019` en el backlog.

No revisé los archivos sin seguimiento (`.claude/launch.json`, `docs/release/UAT-*`).

**Abreviaturas:** «01» a «09» son los documentos de `docs/architecture/backend/`; «YAML» es `api/openapi/traveler-v1.yaml`. Las rutas de código son relativas a `app/src/app/features/`.

## 2. Historias y DoD

| Historia  | Criterio                                                 | Estado   | Observación                                                           |
| --------- | -------------------------------------------------------- | -------- | --------------------------------------------------------------------- |
| `TV2-001` | Modelo revisado; riesgos, privacidad y límites aprobados | Cumplida | `D-95`. El modelo 02 se quedó atrás respecto al contrato (M2, M3, M7) |
| `TV2-003` | ADR de proveedor; flujos seguros y matriz aprobados      | Cumplida | `D-101`. Sigue la condición de Logto, que se comprueba en S10         |
| `TV2-002` | Contratos, errores y paginación definidos                | Cumplida | `D-110`. Hay reglas que chocan con la Beta o con 02 (M1, M2, M7)      |

| DoD                         | Estado                                                                              |
| --------------------------- | ----------------------------------------------------------------------------------- |
| Contratos revisados         | Verificado: `D-110` y PR #118 fusionado                                             |
| Ownership y permisos claros | Verificado. Excepción: `removeMember` (M2)                                          |
| Amenazas priorizadas        | Verificado: `T-01` a `T-26` con prioridad y prueba. Faltan controles en M4, M8 y m1 |
| ADR aprobados               | Verificado: ADR-010 y ADR-026 aceptados                                             |

**Ajustes de `D-110`, comprobados en el YAML:**

- `getTripImport` distingue `TRIP_NOT_FOUND` de `RESOURCE_NOT_FOUND`.
- `confirmContribution` declara `ROUTE_NOT_APPROVED`.
- `clearMemberPersonalData` usa `personal-data.own` y, si la ficha no es la propia, `personal-data.any`.

## 3. Coherencia y guardarraíles

| Comprobación                                                               | Resultado                                                                                              |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `cd legacy && sha256sum -c SHA256SUMS`                                     | 2 de 2 `OK`                                                                                            |
| `git status -sb`, `git diff --quiet`                                       | Sin cambios en archivos con seguimiento                                                                |
| `git config core.hooksPath`                                                | `.githooks`                                                                                            |
| `gh pr view 118`                                                           | Fusionado, con los dos jobs de la CI en verde                                                          |
| `node tools/check-financial-cases.mjs`                                     | 18 casos válidos; 17 bloques `net` a 0,00                                                              |
| Script propio sobre el YAML                                                | 2.127 `$ref`, 0 rotas; 115 operaciones en 90 rutas, como dice 09                                       |
| YAML ↔ 09                                                                  | Coinciden método, ruta y capacidad principal. Cada código está en el catálogo y su `status`, declarado |
| YAML ↔ 08                                                                  | Mismas capacidades. `trip.export` no tiene operación, como fija `D-108`                                |
| Ejemplos contra su esquema (`ajv` 2020, sin validar formatos)              | 93 de 93 correctos                                                                                     |
| `openapi-typescript` 7.13.0 y `tsc --noEmit --strict` con TypeScript 6.0.3 | Genera y compila sin errores                                                                           |

Todo se ejecutó con herramientas ya presentes en el equipo. Los archivos temporales quedaron fuera del repositorio.

## 4. Hallazgos

### Bloqueantes

Ninguno.

### Mayores

#### M1 · `BOOKING_SOURCE_DUPLICATED` impide un flujo real de la Beta

- **Contrato:** `createBookingItem` responde `409` si `sourceKey` ya existe (YAML:4285; 09:165, «Abre la partida existente»).
- **Beta:** «Por destino» usa la misma clave para todas las actividades de una parada (`bookings/domain/booking-people.ts:57-58`, `addActivity` en `booking-destinations.component.ts`). El botón sigue visible aunque ya haya partidas (`booking-destinations.component.html:119-137`). `SaveBookingItem` no comprueba duplicados (`booking.use-cases.ts:299-313`). 02:204 deja el índice **no único**.
- **Fallo:** se guarda una visita en Sevilla; la segunda actividad de Sevilla da `409`. Lo mismo ocurre con un segundo transporte del tramo, o con un hotel si la sincronización ya creó `lodging_<parada>`.
- **Corrección:** quitar ese `409` de `createBookingItem`. La sincronización ya evita duplicar las claves existentes.
- **Cuándo:** antes de `TV2-010`. Cambia un contrato aceptado, así que requiere el visto bueno del PO.

#### M2 · Quitar un integrante con cuenta vinculada: dos reglas opuestas

- **Contrato:** `removeMember` dice «La cuenta vinculada conserva su acceso» y no declara ningún error por vínculo (YAML:1076 y sus códigos).
- **Modelo:** «Borrar un integrante exige desvincular antes su cuenta» (02:93). La FK de `member_id` no indica qué hace al borrar (02:85). 01:105 solo permite a `RemoveMember` escribir en `trips`, y la membresía es de `access`.
- **Fallo:** un `owner` quita a alguien vinculado y sin gastos. La FK rechaza el borrado y la API no tiene un código para explicarlo.
- **Mismo hueco:** `trip_invitation.member_id` (02:102) tampoco define qué pasa al borrar.
- **Corrección:** elegir una regla. Propuesta: `ON DELETE SET NULL (member_id)` en membresía e invitación, subiendo la versión de la membresía mediante un puerto de `access`.
- **Cuándo:** antes de `TV2-005`.

#### M3 · Al modelo 02 le faltan datos que el contrato exige

| Contrato                                                                                            | Modelo                                                                              | Consecuencia                                                                                                        |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Cuatro `purpose` (YAML:9992 y 10019); `verifyUpload` autoriza según él y `pendingFiles` lo devuelve | `file_object.kind` solo tiene `cover`, `photo` y `receipt` (02:248)                 | No se distingue un recibo de reserva de uno de pago                                                                 |
| `TripImport.createdAt` obligatorio (YAML:10702)                                                     | `trip_import` no tiene fecha (02:250) y no es raíz                                  | `getTripImport` no puede responder                                                                                  |
| Al pasar de 2.000 avisos «se olvidan los más antiguos» (YAML:7233, 09:517)                          | `user_seen_notification (user_id, notification_key)`, sin fecha ni orden (02:67)    | No se sabe cuáles olvidar                                                                                           |
| `Me.displayName` admite `null` (YAML:7233)                                                          | `display_name` es `text`, 1–60, sin «anulable», que sí figura en `email` (02:61-62) | La cuenta se crea antes de que la persona escriba su nombre (07:13 y 07:21). Con `NOT NULL`, falla el primer acceso |

- **Corrección:** cuatro valores en `kind` (o una columna `purpose`), `trip_import.created_at`, `seen_at` y `display_name` anulable.
- **Cuándo:** antes de `TV2-005`.

#### M4 · Un archivo se puede enlazar dos veces, y eso permite saltarse `D-90`

- **Hechos:** `registerPayment` acepta cualquier `receiptFileId` en `ready` (YAML:9682). `Payment.receipt` muestra el `fileId` a todos los miembros (YAML:9628). «Desenlazar es borrar» (09:110) y la FK pone a nulo todas las referencias (02:28-29). Ningún documento prohíbe reutilizar un archivo.
- **Fallo:** un `editor` registra un pago con el `fileId` del recibo de un pago ajeno y luego borra el suyo, que sí puede. El archivo se elimina y el pago ajeno pierde su comprobante.
- **Corrección:** regla «un archivo, un solo enlace», con índice único parcial por columna de archivo y comprobación en el caso de uso. El error puede ser `REFERENCE_INVALID` o `FILE_NOT_ALLOWED`, que ya existen.
- **Cuándo:** índice en `TV2-005`; regla antes de `TV2-010`.

#### M5 · `duplicateTrip` no explica cómo se copian los archivos

- **Hechos:** la copia incluye recibos (01:132) y va en «una transacción» (01:106). `object_key` es `UNIQUE` (02:248), así que hay que copiar cada objeto en S3, que no comparte transacción (02:255). La operación no declara `STORAGE_UNAVAILABLE` ni un estado de copia pendiente (YAML:865 y siguientes). `FileStatus.pending` queda reservado a viajes subidos (YAML:7050).
- **Beta:** duplica también los binarios de portada, fotos y recibos de pago (`duplicate-trip.use-case.ts:82-92`, `trip-agenda.use-cases.ts:109-115`, `trip-finance.use-cases.ts:85-97`).
- **Fallo:** con decenas de fotos, la petición mantiene la transacción abierta mientras copia. Si Garage falla a mitad, quedan objetos huérfanos y no hay un error definido.
- **Corrección:** decidir entre copiar antes de abrir la transacción, con `503` y limpieza, o crear la copia con archivos `pending` y completarla después. Definir también qué ocurre si el original tiene adjuntos pendientes.
- **Cuándo:** antes de `TV2-009`.

#### M6 · El aviso de aportes huérfanos (`D-55`) se pierde al subir

- **Hechos:** 03:73 promete que su número e importe pasan a `trip_import.notices`. Ni `BundleFund` (YAML:10528) ni `ImportTripRequest` (YAML:10655) tienen dónde enviarlos, y los dos rechazan campos desconocidos. La Beta sí guarda el dato (`fund.use-cases.ts:105`).
- **Fallo:** un viaje migrado con aportes de alguien que ya no está pierde en la nube el aviso visible que exige `D-55`.
- **Corrección:** añadir a `BundleFund` un campo opcional con número e importe en EUR.
- **Cuándo:** antes de `TV2-009` y `TV2-011`. Hacerlo antes de implementar evita una evolución del contrato.

#### M7 · Las referencias a paradas borradas bloquean ediciones y pueden rechazar subidas

- **Hechos:** la Beta no limpia `joinStopId` ni `leaveStopId` al quitar una parada (`route-stop.use-cases.ts:87-100`), y el formulario conserva el id antiguo. `UpdateMemberRequest` exige enviar todo el `itinerary` (YAML:8140) y `updateMember` declara `REFERENCE_INVALID`. 02:272 exige que las referencias blandas existan al escribirlas.
- **Fallo:** se quita la parada en la que se incorpora alguien. Después, cambiarle solo el nombre da `422`, cuya indicación es «Recarga el viaje» (09:174), y al recargar vuelve el mismo id.
- **En la subida:** 02:272 acepta referencias blandas rotas, pero 09:186 rechaza el paquete entero por «referencias internas rotas», sin distinguirlas.
- **Corrección:** validar solo las referencias que cambian, o limpiarlas al quitar la parada. Precisar en 09 que `IMPORT_BUNDLE_INCONSISTENT` no se aplica a las blandas.
- **Cuándo:** antes de `TV2-009`.

#### M8 · Un `owner` expulsado puede volver con su propia invitación

- **Hechos:** el creador recibe el token (YAML:7484) y vale 7 días. `removeMembership` solo «le quita el acceso» (YAML:2001). Ningún documento revoca sus invitaciones pendientes al expulsarlo o bajarlo de rol; solo se revocan tras un restore (06:90). `Invitation` no muestra quién la creó (YAML:7434). 05:14 cita al antiguo miembro como adversario.
- **Fallo:** un co-`owner` crea un enlace de `editor`, lo expulsan y entra con él. Recupera localizadores, gastos y permiso de edición. No ve PII ajena.
- **Corrección:** al expulsar, bajar de rol o salir, revocar en la misma transacción las invitaciones pendientes creadas por esa cuenta. Añadir el caso a `T-12`.
- **Cuándo:** antes de `TV2-008`.

#### M9 · La lista de borrados para restaurar está incompleta

- **Sin tabla:** debe enviarse «con cada borrado, con reintentos» (06:76), pero 02 §8 y 01 §3 no definen dónde se guarda lo pendiente ni qué módulo es el dueño.
- **Sin fecha:** se describe como una lista de ids (06:76, 04:76). Un viaje borrado se puede volver a subir con el mismo `TripId` (03:147). **Fallo:** se borra el domingo, se sube otra vez el lunes y se restaura la copia del lunes; al reaplicar la entrada del domingo se borra un viaje válido. Lo mismo ocurre con alguien expulsado y readmitido.
- **Contenido desigual:** 06:76 solo cita cuentas, viajes y fichas; 04:76 y 06:90 añaden expulsiones, bajadas de rol y desvinculaciones. Falta en todos la salida voluntaria (`leaveTrip`).
- **Corrección:** tabla propia con tipo, ids, instante y estado de envío. Reaplicar solo lo posterior al instante del dump.
- **Cuándo:** tabla en `TV2-005`; proceso en `TV2-018`.

#### M10 · Defecto de la Beta: restaurar un respaldo `v6` omite partidas válidas

- **Hechos:** al importar, la segunda partida con la misma `sourceKey` se descarta (`dexie-trip-bookings-portability.ts:100-106`). Solo queda un aviso genérico `INVALID_RECORD_SKIPPED` (`dexie-trip-data-gateway.ts:258`). Como explica M1, esas claves repetidas son normales.
- **Fallo:** un viaje con dos actividades en la misma parada pierde una al importar su respaldo. La vía «respaldo `v6` → app → subida» (03:119) la pierde también en la nube, y la comparación de saldos no lo detecta: el dispositivo ya calcula sin ella.
- **Alcance:** es anterior a S08 y no afecta a su DoD. Lo he comprobado leyendo el código, **sin ejecutarlo**.
- **Corrección:** tarea propia en `app/`: descartar solo por `id` repetido y añadir un test de ida y vuelta con dos actividades en una parada.
- **Cuándo:** cuanto antes; imprescindible antes de `TV2-011`.

### Menores

| ID     | Hallazgo y evidencia                                                                                                                                                                        | Impacto                                                                                                                             | Corrección                                                                                                                     |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **m1** | `T-16` pide límite por usuario e IP y «de espacio por cuenta» (05:41). Solo 7 operaciones declaran `429`; el YAML solo exime a `500` y `503` (descripción inicial), y 09 §6 no fija espacio | Una cuenta puede llenar el disco que comparte con PostgreSQL. Añadir `429` más tarde no está entre los cambios permitidos de 09:487 | Declarar `429` como respuesta general y fijar un tope de espacio por cuenta, con `COLLECTION_LIMIT_REACHED` en `requestUpload` |
| **m2** | Al borrar la cuenta, la copia offline «se borra» (07:89). Pero la sesión desaparece en cascada (02:75) y una sesión desconocida solo **bloquea** la copia (07:91)                           | Otro dispositivo conserva itinerario y localizadores bloqueados                                                                     | Corregir 07:89 o conservar una marca de revocación sin datos personales                                                        |
| **m3** | 04:70 no menciona `file_object.uploaded_by`, `trip_invitation.accepted_by` ni `trip_import.user_id`, que forma parte de la PK (02:248, 02:250)                                              | `TV2-005` tendría que inventar la regla; una FK sin ella impediría borrar la cuenta                                                 | Tabla con todas las columnas de usuario y su acción al borrar                                                                  |
| **m4** | 01:103 solo pone `TripLock` en la sincronización. `approveBookingGate` también genera partidas (YAML:3945 y siguientes) y 02:204 no impide repetir claves                                   | Aprobar y sincronizar a la vez puede duplicar partidas previstas                                                                    | Añadir `TripLock` a la aprobación                                                                                              |
| **m5** | 04:54 limpia archivos `pending` y 04:53, los de entidades borradas. Un archivo `ready` que nunca se enlaza no tiene plazo ni operación de borrado (09:110)                                  | Recibos y fotos abandonados se quedan indefinidamente                                                                               | Purgar los `ready` sin referencia, por ejemplo a las 24 h                                                                      |
| **m6** | `TV2-004` exige health endpoints y 06:113 define dos comprobaciones, pero 09:11-12 solo prevé `/api/v1/*` y `/api/auth/*`                                                                   | S09 tendría que decidir ruta y exposición                                                                                           | Una línea en 06 y 09: rutas internas, no publicadas por el proxy                                                               |
| **m7** | `duplicateTrip` no recibe título (YAML:8100). La Beta añade « (Copia)» (`duplicate-trip.use-case.ts:18` y `:62`) y el máximo es 200                                                         | Un título de 193 a 200 caracteres supera el límite, y 09:94 prohíbe acortar en silencio                                             | Aceptar un título opcional o definir la regla                                                                                  |
| **m8** | Textos desfasados, detallados abajo                                                                                                                                                         | Confunden a quien empiece S09                                                                                                       | Actualizarlos en este cierre                                                                                                   |

**Textos de m8:**

- `S08-arranque.md:3`, `:44`, `:51` y `:59`: el PR #118 figura como abierto o pendiente.
- 01:114: omite que confirmar un aporte exige la ruta aprobada (`D-110`).
- 02:141: «Sin fila = sin datos», sin citar que borrar una ficha deja la fila vacía (09:516).
- `api/README.md`: no menciona el contrato y deja abierto el código compartido, cerrado en `D-88`.

## 5. Mejoras opcionales

Son propuestas, no incumplimientos.

| Propuesta                                                                 | Motivo                                                                                                                                                                                           | Esfuerzo                          | Cuándo             |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- | ------------------ |
| Que `TripImport` indique si el contenido coincide con lo ya subido        | Con la misma copia migrada en dos dispositivos, el segundo recibe `alreadyInAccount` «sin cambiar nada» (03:143). Si allí hay gastos distintos, la app no puede avisar. El original no se pierde | Bajo; el PO debe aprobar el campo | Antes de `TV2-011` |
| Dar una etiqueta `P-n` a la duda de la tasa al cambiar de estado (09:502) | Está documentada, pero no figura entre las decisiones abiertas del README. Afecta a `TV2-010`, no a S09                                                                                          | Mínimo                            | Ahora              |
| Llevar a la CI las comprobaciones YAML ↔ 08 ↔ 09                          | Hoy coinciden, pero nada lo mantiene                                                                                                                                                             | Bajo                              | `TV2-006`          |
| Ampliar los fixtures con reparto desigual e ingresos                      | Ya previsto en ADR-010. Es la defensa de `T-18`                                                                                                                                                  | Medio                             | Antes de `TV2-010` |

## 6. Preparación para S09

| Historia  | Falta antes de empezar o cerrar                                                                                       |
| --------- | --------------------------------------------------------------------------------------------------------------------- |
| `TV2-004` | Cerrar `P-7` (plazos de logs y auditoría). Fijar la ruta de los health endpoints (m6)                                 |
| `TV2-005` | Cerrar `P-12`. Corregir 02 con M2, M3, M4 (índice), M9 (tabla) y m3                                                   |
| `TV2-006` | Cerrar `P-9` (Garage) y `P-11` (compilar fuera). Medir memoria y disco del VPS, que 06:57 pide hacer **antes de S09** |

- `P-6` y `P-10` pueden esperar a `TV2-011` y `TV2-018`.
- M1, M5, M6, M7 y M8 no frenan S09, pero deben resolverse antes de las historias de S10 indicadas.
- No veo requisitos de 06 imposibles para S09. Que los tres entornos quepan en el VPS sigue siendo una estimación sin medir.

**Orden recomendado para el cierre:**

1. Corregir los textos de m8.
2. Llevar al PO `P-7`, `P-9`, `P-11` y `P-12`, junto con M1, M2 y M5, que admiten más de una solución.
3. Actualizar 02, 09 y el YAML en un solo PR y repetir las validaciones.
4. Abrir una tarea aparte para M10.

## 7. Veredicto

**LISTO CON OBSERVACIONES.** El sprint se puede cerrar. La arquitectura, la identidad y los permisos son coherentes, y el contrato es válido y trazable. Los hallazgos son correcciones de diseño acotadas y baratas ahora; varias costarían una migración o una ruptura si llegan a S10.

## 8. Lo que no he podido comprobar

- **Redocly:** no está disponible sin instalarlo. Mi script cubre referencias, códigos y ejemplos, pero no sustituye a sus reglas.
- **Suite de `app/`:** no la ejecuté. Me apoyo en la CI en verde del PR #118.
- **M10:** no lo reproduje en ejecución.
- **PostgreSQL y Prisma:** el modelo 02 no se ha ejecutado contra una base de datos, como él mismo indica.
- **VPS, Coolify, Garage y Logto:** no consulté ninguno. Tampoco volví a verificar las fuentes externas de los ADR.
- **Cobertura del código:** contrasté las reglas citadas, no los 115 comandos uno a uno.
