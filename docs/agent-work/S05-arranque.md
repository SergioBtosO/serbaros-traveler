# S05 · Arranque técnico (fase 1)

> Rama `chore/S05-arranque`, 28-nov-2026. Fija lo que comparten las tres sesiones de la fase 2 (bookings, agenda y fotos), para que puedan trabajar en paralelo sin tocar los mismos archivos. **No implementa reglas de negocio.**
> Decisiones del PO: `S05-decisiones-po.md` (D-42 a D-45 y RN-45 asumida). Contratos: `docs/architecture/hexagonal-architecture.md` §5.1.

## 1. Qué queda fijado

| Pieza | Archivos (en `app/src/app/`) |
|---|---|
| Eventos in-process (ADR-020) | `shared/kernel/domain/domain-event.ts`, `shared/kernel/application/domain-event-publisher.ts`, `shared/infrastructure/in-process-event-publisher.ts`, `shared/kernel/testing/recording-event-publisher.ts` |
| `AgendaRouteChanged` publicado en la transacción | `features/planning/application/route.use-cases.ts` (`SetAgendaRoute`, `DeleteRoute`), `features/planning/domain/trip-plan.ts` (`AGENDA_ROUTE_CHANGED`) |
| ¿Hay trabajo en la ruta de agenda? (D-43) | `features/planning/application/agenda-route-work.ts`, `features/planning/infrastructure/acl/bookings-agenda-route-work.ts` |
| Ruta de agenda para bookings y agenda | `features/planning/application/agenda-route-plan.query.ts` (`GetAgendaRoutePlanQuery`) |
| IDs del kernel | `BookingItemId`, `AgendaEntryId` en `shared/kernel/domain/ids.ts` |
| Dexie v5 | `shared/infrastructure/db/traveler-db.ts`, `bookings-tables.ts`, `agenda-tables.ts`, `files-tables.ts`; `files` se borra con el viaje en `dexie-trip-scoped-data-eraser.ts` |
| Adjuntos (ADR-017), solo contrato | `shared/kernel/application/file-storage.ts`, `image-compressor.ts`, `shared/infrastructure/files/unavailable-file-storage.ts`, `shared/kernel/testing/in-memory-file-storage.ts` |
| Feature bookings | `features/bookings/**`: contratos `abstract` en `application/`, adaptadores nulos en `infrastructure/null/`, ACL del payload legacy, suscriptor de `AgendaRouteChanged`, página vacía, `bookings.providers.ts`, `bookings.routes.ts`, `public-api.ts` |
| Feature agenda | `features/agenda/**`: `ScheduleItemKey` (`domain/`), `BookingItemsReader` + ACL sobre bookings, ACL del payload legacy, contratos y nulos, página vacía, providers, routes, `public-api.ts` |
| Payload legacy (B1) | `features/data-portability/application/pending-trip-payload.query.ts`, `pending-payload.providers.ts`, `public-api.ts` (nuevo) |
| Consumidores ya conectados | trips: `infrastructure/acl/feature-trip-dependents.ts`, `bookings-member-references.ts` (sustituyen a `planning-trip-dependents.ts` y `no-member-references.ts`); notifications: `infrastructure/trips-alert-source.ts` |
| Shell y rutas | `core/shell/shell.routes.ts` (providers), `core/trip-workspace/trip-workspace.routes.ts` (`reservas`, `agenda`) |

## 2. Evidencia (ejecutada en `app/` el 28-nov-2026)

| Comando | Resultado |
|---|---|
| `npm run lint` | `All files pass linting.` |
| `npm run typecheck` | Sin errores (app, spec y e2e) |
| `npm run arch` | `✔ no dependency violations found (602 modules, 2850 dependencies cruised)` |
| `npm run arch:selftest` | `66 infracciones sembradas detectadas (29 reglas) y ningún falso positivo` |
| `npm run format:check` | `All matched files use Prettier code style!` |
| `npm run check:cases` | `18 casos con esquema válido; 17 bloques "net" suman 0.00` |
| `npm run test:ci` | `Test Files 90 passed (90)`, `Tests 631 passed (631)` |
| `npm run build` | `Application bundle generation complete`. Inicial 517,32 kB (129,05 kB transferidos; 516,66 kB antes de añadir los adjuntos provisionales). Lo que crece es el kernel de la raíz (bus de eventos y adjuntos provisionales); bookings y agenda van en chunks diferidos |
| `npm run e2e` | `70 passed (1.4m)`, `4 skipped` (las mismas omisiones de antes del arranque) |

## 3. Riesgos

- **Stubs con apariencia de dato real.** Mientras la fase 2 no se fusione, Reservas responde «sin partidas» y `MemberReferences` responde «sin referencias». Es lo mismo que antes (`NoMemberReferences`); el payload legacy de reservas sigue intacto en `legacyPayloads`.
- **El manejador de `AgendaRouteChanged` corre dentro de la transacción de planning.** Si la fase 2 hace IO ajeno a Dexie en `InvalidateRouteApproval`, la transacción de IndexedDB se cerrará. Regla: solo repositorios.
- **El índice `[tripId+sourceKey]` no es único.** La idempotencia la garantiza `RouteToBookingSync` (consulta antes de añadir), no la base de datos, porque el legacy puede traer claves repetidas.
- **Consumir el payload legacy** (B1) no debe borrar ni reescribir `legacyPayloads`: el export lo sigue uniendo con `mergePendingPayload`. Cada feature registra su propio `MigrationRecord`. Falta decidir cómo se exporta lo ya consumido: hoy `TripDataGateway.exportAll` solo une `Trip`, `TripPlan` y el payload pendiente, así que las tablas nuevas no saldrían en el respaldo, y si se añaden sin más, las partidas legacy saldrían dos veces. **Lo resuelve la sesión de bookings con la de agenda vía el coordinador**: es el único punto que toca `data-portability`.
- **Orden de fusión.** Fotos debería fusionarse antes de que agenda active la subida de fotos en la UI; agenda puede programar contra `FileStorage` desde el primer día con `InMemoryFileStorage`.

## 4. Fase 2: archivos por sesión (sin solapes)

Regla general: **nadie** añade versiones a `traveler-db.ts` ni toca `shared-infrastructure.providers.ts`, `core/shell/shell.routes.ts`, `core/trip-workspace/trip-workspace.routes.ts` o las `public-api.ts` ajenas, salvo lo que se asigna abajo. Si una sesión necesita algo fuera de su lista, lo pide al coordinador.

### 4.1 Sesión bookings (TV1-031 puerta, TV1-032 partidas)

- `app/src/app/features/bookings/**` (todo; borra `infrastructure/null/` al sustituir los nulos).
- `app/src/app/shared/infrastructure/db/bookings-tables.ts` (solo comentarios o tipos de registro; sin cambiar el esquema).
- planning, solo la confirmación de D-43: `features/planning/presentation/stops/route-bar.component.{ts,html}`, `features/planning/presentation/planner.store.ts`, `features/planning/presentation/planner.page.spec.ts`.
- trips, solo lo que bookings necesita leer (integrantes y presencia por parada, D-01/D-18): `features/trips/public-api.ts` y un archivo nuevo `features/trips/application/trip-presence.query.ts` (o similar) con su spec.
- data-portability, solo si hace falta para el punto de riesgo del export: `features/data-portability/infrastructure/trips/**` (coordinar antes).
- E2E: `app/e2e/bookings.spec.ts` (nuevo).
- Docs: `parity-matrix.md` filas P15–P20, RN-38–RN-46; `domain-model.md` §4.3.

### 4.2 Sesión agenda (TV1-033)

- `app/src/app/features/agenda/**` (todo, incluida la foto de la experiencia sobre `FileStorage` e `ImageCompressor` y el consumo de las fotos legacy del payload; borra `infrastructure/null/` al sustituir los nulos).
- `app/src/app/shared/infrastructure/db/agenda-tables.ts` (solo comentarios o tipos de registro).
- Lee la ruta con `GetAgendaRoutePlanQuery` y las partidas con `BookingItemsReader`: **no toca** planning ni bookings.
- E2E: `app/e2e/agenda.spec.ts` (nuevo).
- Docs: `parity-matrix.md` filas P21–P24, RN-47–RN-52; `domain-model.md` §4.4.

### 4.3 Sesión fotos (TV1-034: FileStorage, compresión y lightbox)

- `app/src/app/shared/infrastructure/files/**` (`IndexedDbFileStorage`, `CanvasImageCompressor`, detección de MIME por magic bytes; borra `unavailable-file-storage.*`).
- `app/src/app/shared/infrastructure/shared-infrastructure.providers.ts` (solo las dos líneas de `FileStorage` e `ImageCompressor`).
- `app/src/app/shared/infrastructure/db/files-tables.ts`.
- `app/src/app/shared/kernel/application/file-storage.ts`, `image-compressor.ts` y `shared/kernel/testing/in-memory-file-storage.ts` (solo ampliaciones compatibles; las firmas ya las usa agenda).
- `app/src/app/shared/ui/lightbox/**` (nuevo componente de marca sobre Zard, sin lógica de negocio).
- Portada del viaje (RN-07), si entra en TV1-034: `features/trips/presentation/trip-form-dialog.component.{ts,html}` y un caso de uso nuevo `features/trips/application/set-trip-cover.use-case.ts`. **No** toca `trips/public-api.ts` (es de bookings).
- E2E: `app/e2e/photos.spec.ts` (nuevo).
- Docs: `ADR-017` (estado de los límites D-27), `parity-matrix.md` filas RN-07, RN-50, RN-64.
