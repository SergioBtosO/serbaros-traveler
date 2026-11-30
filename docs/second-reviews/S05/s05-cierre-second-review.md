# Segunda opinión de cierre de S05 · Traveler by Serbaros (PR #45 a #50)

- **Fecha:** 2026-11-30
- **Rol ejecutado (modo solo lectura sobre clon aislado):** `second-reviewer`
- **Commit auditado en `origin/main`:** `c69b127` (`c69b127b8be8a48c7961ead9f67f949131dee790`, `Merge #50: S05 cierre, respaldo v6 con reservas, agenda y fotos sin duplicados (D-46)`)
- **Informe previo relacionado:** [s05-pr45-46-second-review.md](s05-pr45-46-second-review.md) (continúa la numeración de hallazgos `M`, `m`, `O`)

---

## Resumen ejecutivo

La entrega completa de **S05** (`PR #45`–`#50`) cierra la funcionalidad nuclear de **Reservas**, **Agenda**, **Adjuntos/Portada** y **Respaldo nativo v6** manteniendo intactos los límites hexagonales (`710` módulos, `3739` dependencias, `0` infracciones), la suite determinista y de componentes (`118` archivos / `925` tests), el presupuesto inicial de bundle (`531.82 kB` raw / `132.27 kB` transferidos, muy por debajo de `650 kB` / `180 kB`), las `6` fusiones en CI verde y `2` pasadas E2E paralelas seguidas (`88 passed, 4 skipped` cada una).

El principal avance de este cierre es **`#50` (`c69b127`)**, que resuelve el riesgo abierto de exportación/importación sin duplicar lo consumido de `legacyPayloads` (`[M4]` cerrado) mediante el formato nativo v6 y la incrustación opcional de fotos (`D-46`), con una batería sólida en `s05-export.integration.spec.ts` y `e2e/s05-export.spec.ts`. Para dar el sprint por cerrado sin cabos sueltos de DoD conviene resolver antes **`[M3]`** (gestión recuperable de errores y cuota en `SetExperiencePhoto`), migrar `PhotoViewerComponent` a `<tr-lightbox>` (`[m4]`) y actualizar las filas S05 rezagadas en `parity-matrix.md` (`M04`, `RN-36`, `RN-54`, `P06`, `P10`) y `ADR-023`. La exportación de la portada V1 (`[M2]`) y la copia del `legacyPayloads` no consumido en `DuplicateTrip` quedan inventariadas como pendientes conocidos de S06 (`ADR-005:121,160`, `ADR-017:82,96`).

---

## 1. Alcance: commits, PR y archivos revisados

Rango auditado en `origin/main`: `34baec8..c69b127` (`git log --first-parent origin/main`):

- **PR #45 (`4e7497b`, commit `0b53998`):** arranque técnico S05 (`D-42..D-45`, `Dexie v5`, `DomainEventPublisher`, contratos y adaptadores nulos de `bookings`/`agenda`, `FileStorage`/`ImageCompressor`).
- **PR #46 (`9e5d69f`, incl. `9b6e5ae`, `591a60c`, `fe6c3ca`):** `IndexedDbFileStorage`, `CanvasImageCompressor`, `LightboxComponent`, `BlobImageComponent`, `ObjectUrls`, `SetTripCover`, clonado de portada en `DuplicateTrip`, portadas en tarjetas de Mis viajes y cabecera del viaje, y `blob:` en `connect-src` (`ADR-016`).
- **PR #47 (`345da26`):** `BookingGate`, `BookingItem`, `RouteToBookingSync`, `ParticipantResolver`, pestañas de Reservas, `Por destino`, `GetTripPresenceQuery`, confirmación `D-43` en el Planificador (`RouteBarComponent`/`PlannerStore`), suscriptor perezoso `AgendaRouteChanged` y `ScheduleBookingItem.legacyId`.
- **PR #48 (`e67b1ad`, incl. `48a5bcd`):** `ScheduleBuilder`, `AgendaEntry`, `Experience`, consumo `localStorage#agenda-v1`, vistas Hoy/Día, Semana, Mes (`role="grid"`) y Calificaciones, y ajuste de integración en `app.spec.ts`.
- **PR #49 (`89be92f`):** actualización de comentarios en `file-storage.ts` e `image-compressor.ts`, ampliación completa de `ADR-017` y actualización de `parity-matrix.md` (`RN-07`, `RN-50`, `RN-64`, `D1c-1`, `M02`, `M11`).
- **PR #50 (`c69b127`):** respaldo nativo v6 (`ExportTripBookings`/`RestoreTripBookings`, `ExportTripAgenda`/`RestoreTripAgenda`, `native-sections.ts`, `consumed-legacy.ts`, `parse-native-sections.ts`, `data-url.ts`, `DexieTripDataGateway`), `D-46` (fotos de agenda incrustadas y topes `D-27`, aviso de 50 MB en `/respaldo`), adenda S05 de `ADR-005`, `hexagonal-architecture.md` §5.1, `s05-export.integration.spec.ts` (`619` líneas) y `e2e/s05-export.spec.ts` (`138` líneas).

---

## 2. Estado de hallazgos previos (`#45`–`#48`)

| ID | Origen | Estado actual en `c69b127` | Evidencia verificada |
|---|---|---|---|
| **`[M1]`** | Informe #46 | **Resuelto** | `9b6e5ae` (`duplicate-trip.use-case.ts:57-83`, `e2e/photos.spec.ts:247`). `DuplicateTrip` clona el binario de la portada con `FileId` y `tripId` propios. |
| **`[M2]`** | Informe #46 | **Pendiente conocido** | Aceptado fuera de `#50` en `ADR-005:160` y `ADR-017:82,96`. La portada V1 (`Trip.definition.cover`) sigue sin exportarse (`portable-trip-mapper.ts:207,241`); M02 avisa «no entra en el respaldo», pero `RestoreBackup`/reemplazo la pierde. |
| **`[M3]`** | Ampliación #48 | **Pendiente** | `SetExperiencePhoto` (`experience.use-cases.ts:24-34,107-145`) y `agenda-labels.ts:111-123` siguen sin cambios: oculta `FILE_QUOTA_EXCEEDED`, `IMAGE_TOO_MANY_PIXELS` y `FILE_MIME_MISMATCH`. |
| **`[M4]`** | Ampliación | **Resuelto** | Resuelto en **`#50` (`c69b127`)**: respaldo v6 exporta `v1.bookings`, `v1.agenda` y fotos de V1 (`D-46`) sin duplicar `legacyPayloads`, con round-trip completo verificado. |
| **`[m1]`** | Informe #46 | **Resuelto parcialmente** | `#49` y `#50` actualizaron `ADR-017`, `parity-matrix.md` (`RN-07`, `RN-50`, `RN-64`, `D1c-1`, `M02`, `M11`), puertos y §5.1 de `hexagonal-architecture.md`. Siguen pendientes `ADR-023` (cifras S05) y §7.1 `hexagonal-architecture.md:200` (`BookingItemId`, `AgendaEntryId`). |
| **`[m2]`** | Informe #46 | **Resuelto parcialmente** | `fe6c3ca` movió `GetTripCoverQuery` a `trips.providers.ts:17` y `trips/public-api.ts`; `SetTripCover` sigue compuesto en `TripFormDialogComponent` (`trip-form-dialog.component.ts:86,101-112`). |
| **`[m3]`** | Informe #46 | **Pendiente** | `TripFormDialogComponent` (`:238,266`) mantiene la guarda asimétrica entre `busy()` y `coverBusy()`. |
| **`[m4]`** | Ampliación #48 | **Pendiente** | Agenda sigue usando `PhotoViewerComponent` provisional en lugar de `shared/ui/lightbox` (`M11`, reconocido en `ADR-017:94` y `parity-matrix.md:63`). |
| **`[m5]`** | Ampliación | **Resuelto en `main`** | `48a5bcd` resolvió la colisión de `app.spec.ts` y `#47`/`#48`/`#49` integraron `parity-matrix.md` (quedan filas S05 rezagadas listadas en §4.2). |
| **`[m6]`** | Ampliación #48 | **Pendiente** | Agenda no escribe en `ActivityLog` (`RN-10`) y `CountAgendaSummaries` no consulta `LegacyAgendaPayloadReader`. |
| **`[m7]`** | Ampliación #48 | **Pendiente** | `WorkspaceCopyTripBookings` conserva `source.routeId` del origen; `DeleteBookingItem` no limpia una `Experience` `booking:<id>` ya calificada. |
| **`[O1]`** | Informe #46 | **Resuelto parcialmente** | `fe6c3ca` añadió portada en tarjetas full de `Mis viajes` (`P03`, `trip-card.component.html:37-53`) y cabecera del viaje (`trip-workspace.component.html:39-51`); sigue sin mostrarse en `Inicio` (`P02`, `variant === 'recent'`). |
| **`[O2]`–`[O5]`** | Informe/Amp. | **Vigentes** | `RN-45` asumida sigue pendiente de validación del PO (`S05-decisiones-po.md:21`). |

---

## 3. Checklist de DoD, reglas, integridad, arquitectura y `TV1-031..034`

### 3.1 Cumplimiento funcional, integridad de datos y coherencia entre contextos

| Eje de revisión | Estado | Evidencia verificada |
|---|---|---|
| Reglas S05 (`D-42..D-46`, `RN-40`, `RN-42`, `D-01`, `D-14`, `D-16`, `D-18`, `D-21`) | **Verificado** | `D-42` (`gate-panel.component.ts:65-68`, `ApproveBookingGate`); `D-43` (`RouteBarComponent`/`PlannerStore` + `HasAgendaRouteWorkQuery` + `WorkspaceInvalidateRouteApproval`); `D-44` (`schedule-builder.ts` warning `past-return` en `agenda.page.html:60-68`); `D-45`/`RN-40` (`isRecalculable` en `booking-item.ts:204-205`, `BookingsStore.open`, `SyncRouteBookings`); `D-18`/`D-01` (`route-to-booking-sync.ts`, `headcount` en `bookings.queries.ts:243-247`); `D-14` (`isActualExpense` en `booking-progress.ts:34-35`); `D-16` (`resolveParticipants`, `SaveBookingItem.checkAssignments`); `D-21` (`tr-confirm-dialog` en borrados); `D-46` (`backup.page.html:28-64`, `ExportBackup`, `DexieTripDataGateway`). |
| Integridad de datos v6 (round-trip, medio consumir, reimportación, compatibilidad) | **Verificado** *(con pendientes conocidos `[M2]` y `DuplicateTrip`)* | `s05-export.integration.spec.ts` (`619` líneas) y `e2e/s05-export.spec.ts` cubren: export sin duplicar `legacyPayloads`, round-trip `export → borrar → import → export`, payload a medio consumir (reservas sí/agenda no y al revés), reimportar dos veces (reemplazar idempotente / copia con UUID nuevos vía `remapUuids` + `nativeIds`), snapshots locales con foto, `D-46` con topes `D-27` (`ATTACHMENT_DROPPED`), lectura v5 previa y rollback transaccional todo o nada. |
| Coherencia entre contextos (`bookings` ↔ `agenda` ↔ `trips` ↔ `notifications`) | **Verificado** | `bookings-booking-items-reader.ts:24` lee `item.legacyId ?? null` de `ScheduleBookingItem` y cruza `routeStopRef` (`48a5bcd`); `subscribeBookingsToAgendaRouteChanged` resuelve `InvalidateRouteApproval` de forma perezosa con `injector.get(...)`; `TripsAlertSource` (`trips-alert-source.ts:15-29`) lee `pendingBookings` de `GetBookingSummariesQuery`; `BookingsMemberReferences` (`bookings-member-references.ts`) conecta `HasMemberBookingsQuery`. |
| Arquitectura, `DR-16`, `ADR-016`, a11y, `RES-*`/`PER-*` y bundle `ADR-023` | **Verificado** | `arch` (`710` módulos, `3739` deps, `0` infracciones), `lint` (`DR-12`, `DR-16`), `typecheck` y `check:cases` pasan; `RES-01` (`booking-progress.spec.ts:35-75`), `RES-02` y `PER-01` (`route-to-booking-sync.spec.ts:88-145`, `booking-people.spec.ts:62-80`) cubiertos. A11y verificada en `LightboxComponent` (`z-dialog`, `sr-only`, `aria-live`, teclado), `MonthGridComponent` (`role="grid"`, tabindex móvil, flechas/`Home`/`End`/`PageUp`/`PageDown`) y `BookingsPage`/`GatePanel`. Bundle inicial **`531.82 kB`** raw / **`132.27 kB`** transf. (`≤ 650 kB` / `≤ 180 kB`). |

### 3.2 Valoración de los pendientes conocidos (integridad) y flakiness E2E

1. **Portada V1 (`Trip.definition.cover`) fuera del respaldo (`[M2]`, `ADR-005:160`, `ADR-017:82,96`):** aunque la UI de M02 lo advierte explícitamente, `RestoreBackup` y «Reemplazar todo/coincidentes» ejecutan `DeleteTrip` (que borra `files` del viaje) sin reponer `cover`. Conviene incluir `cover`/`coverData` en `v1` al arrancar S06, aprovechando el mismo patrón `D-46` que ya tiene `agenda` y que necesitarán los recibos de `finance` (`RN-64`).
2. **`DuplicateTrip` no copia el `legacyPayloads` pendiente (`ADR-005:121`):** si un viaje importado del legacy aún no ha abierto Agenda, `CopyTripAgenda` no lee `LegacyAgendaPayloadReader` (a diferencia de `WorkspaceCopyTripBookings`, que sí materializa partidas legacy), por lo que el duplicado pierde `agenda` sin consumir, además de `payments`/`fund`/`subgroups` (S06), `history` importado y portada legacy. Es asumible para cerrar S05 al quedar documentado en `ADR-005`, pero debe resolverse en S06 al consumir `finance`.
3. **Flakiness E2E en local con workers por defecto frente a CI:** en `c69b127` se han ejecutado **2 pasadas completas consecutivas** con los `8` workers por defecto de la máquina local (`retries: 0`) obteniendo `88 passed, 4 skipped` (`1.7m`) en ambas, sin reproducir intermitencias. La diferencia frente a CI (`ubuntu-latest` suele correr con `2` workers por tener `2–4` vCPUs, mientras local lanza `8+`) viene de `playwright.config.ts:12,15,28`: `retries: 0` intencionado (`m4` de S01), `workers` sin tope y `reuseExistingServer: !process.env['CI']` (que en local, si no se pasa `E2E_PORT`, puede reutilizar un servidor de otro worktree/rama o saturar `serve-dist.mjs` e IndexedDB al abrir 8 Chromium simultáneos).

### 3.3 Definition of Done de S05 y tabla `TV1-031..034`

| Criterio / Historia | Estado | Evidencia (`archivo:línea` o test) | Qué falta para cerrar S05 |
|---|---|---|---|
| **DoD · Estados válidos y costes reconciliados** | **Hecho** | `booking-gate.ts`, `booking-item.ts`, `booking-progress.ts` (`RES-01`), `route-to-booking-sync.ts` (`RES-02`, `PER-01`), `booking-people.ts`, `booking.use-cases.spec.ts` (`14/14`). | Confirmar `RN-45` con el PO cuando proceda (`[O3]`). |
| **DoD · Agenda coherente con la ruta de agenda** | **Hecho** | `PlanningAgendaRouteReader` usa `GetAgendaRoutePlanQuery` (`C2`); `schedule-builder.ts` (`23` tests); `agenda-progress.ts`; `HasAgendaRouteWorkQuery` + `AgendaRouteChanged` (`D-43`). | — |
| **DoD · Fotos limitadas y errores recuperables** | **Parcial** | **Portadas (`M02`) y respaldo (`#50`):** `SetTripCover`, `IndexedDbFileStorage` (magic bytes, 15/5 MB `D-27`, 50 MP, cuota `D1c-1`), `inspectDataUrl` (`D-46`), `e2e/photos.spec.ts` (`12` ejecuciones OK). | **Agenda (`M10`):** `SetExperiencePhoto` oculta el error de cuota/formato (`[M3]`) y el visor usa `PhotoViewerComponent` en lugar de `LightboxComponent` (`[m4]`). |
| `TV1-031` · Puerta y resumen Reservas (`P15`, `P16`, `D-42`, `D-14`, `D-43`) | **Hecho** | `gate-panel.component.*`, `booking-summary.component.*`, `route-bar.component.*`, `planner.store.ts`, `e2e/bookings.spec.ts` (`2/2`). | Actualizar filas `RN-36`, `RN-54`, `P10` en `parity-matrix.md`. |
| `TV1-032` · Partidas y sync (`P17`–`P20`, `M04`, `D-45`, `D-18`, `D-21`, respaldo v6) | **Hecho** | `booking-item-dialog.component.*`, `booking-destinations.component.*`, `booking-item-list.component.*`, `dexie-trip-bookings-portability.ts`, `s05-export.integration.spec.ts`. | Actualizar `M04`, `RN-36`, `RN-54` en `parity-matrix.md`; validar `RN-45` con PO. |
| `TV1-033` · Agenda y experiencias (`P21`–`P24`, `M09`–`M11`, `D-44`, `RN-52`, respaldo v6) | **Parcial** | `agenda.page.*`, `day-timeline`, `week-grid`, `month-grid`, `reviews-panel`, `entry-dialog`, `experience-dialog`, `consume-legacy-agenda.use-case.spec.ts`, `e2e/agenda.spec.ts`, `e2e/s05-export.spec.ts`. | Resolver **`[M3]`** (`SetExperiencePhoto`) y **`[m4]`** (`<tr-lightbox>`). |
| `TV1-034` · `FileStorage`, compresión, lightbox, portada (`M02`, `M11`, `RN-07`, `D-27`, `D1c-1`) | **Hecho** *(con `[m2]`, `[m3]`, `[M2]` a S06)* | `files/*.ts`, `lightbox.component.*`, `blob-image.component.*`, `trip-card.component.*`, `trip-workspace.component.*`, `ADR-016`/`017`, `e2e/photos.spec.ts` (`12/12`). | Alinear `M11` en agenda (`[m4]`) y actualizar `ADR-023` (`[m1]`). |

---

## 4. Consistencia documental, matriz de paridad y guardarraíles

### 4.1 Consistencia entre documentos (`c69b127`)
- **`S05-decisiones-po.md` (`D-42`..`D-46`):** todas las decisiones (incluida la nueva `D-46`) coinciden con `ADR-005`, `ADR-017` y el código en `c69b127`. `RN-45` consta explícitamente como asumida pendiente del PO (`:21`).
- **`ADR-005` (adenda S05) y `ADR-017`:** actualizados en `#49` y `#50`, reflejando fielmente v6, `D-27`, `D-46`, el pendiente de `PhotoViewerComponent` (`ADR-017:94`) y la ausencia temporal de la portada V1 en el respaldo (`ADR-005:160`, `ADR-017:82,96`).
- **`hexagonal-architecture.md`:** §5.1 (`:165-167`) añade `ExportTripBookings`/`RestoreTripBookings` y `ExportTripAgenda`/`RestoreTripAgenda`. *Rezago menor (`[m1]`):* la columna «Hoy» de §5.1 (`:157-164`) conserva la redacción del arranque (`Stub`) y §7.1 (`:200`) omite `BookingItemId` y `AgendaEntryId`.
- **`ADR-023-presupuesto-bundle-inicial.md`:** sigue detenido en el cierre de S04 (`:83-85`, `515.66 kB`) sin incorporar la medición real de cierre de S05 (`531.82 kB` raw / `132.27 kB` transferidos; `≤ 650 kB` / `≤ 180 kB`).

### 4.2 Filas de `parity-matrix.md` que requieren actualización al cerrar S05
- **`M04` (`parity-matrix.md:56`):** sigue en **`Pendiente`** aunque `BookingItemDialogComponent` + `SaveBookingItem` + `SafeUrl` ya están implementados para `bookings` (debe pasar a **Parcial / Hecho en S05 para `bookings`**, quedando `finance` en S06).
- **`RN-36` (`parity-matrix.md:89`):** sigue diciendo *"Reservas (S05) y Balance (S06) pendientes"* aunque Reservas ya implementa `D-01` y `D-18` (`headcount`, `chosenPeople`, `RES-02`, `PER-01`); solo queda Balance (S06).
- **`RN-54` (`parity-matrix.md:101`):** sigue en **`Pendiente`** aunque la distinción `D-03`/`D-14` (`isActualExpense`) ya gobierna el KPI «Real» de `P16` (`RES-01`), quedando `finance` para S06.
- **`P06` (`parity-matrix.md:23`) y `P10` (`parity-matrix.md:27`):** `P06` sigue diciendo *"reservas pendientes y bitácora en S05"* (las reservas pendientes ya están conectadas en `TripsAlertSource`, falta solo bitácora en notificaciones) y `P10` mantiene *"Pendiente: la confirmación «hay trabajo» al cambiar la agenda (S05)"*, ya hecha con `HasAgendaRouteWorkQuery` (`#47`).
- *(Nota: `M11` `:63` y `D1c-7` `:127` están bien descritas salvo que en `D1c-7` `SafeUrl` ya está en `bookings` y `lightbox`, quedando solo `/print` y `SafeHtmlReportRenderer` en S06).*

### 4.3 Guardarraíles verificados
- `origin/main` en `c69b127b8be8a48c7961ead9f67f949131dee790`; `legacy/index.html` SHA-256 = `5279957D444F335B423BAEF5505614F165C748113024BBB80C02FAF40B228001` (idéntico a `legacy/SHA256SUMS:1`).
- CI GitHub Actions en `main`: `#45` (`46190477439`), `#46` (`46271121798`), `#47` (`46271848892`), `#48` (`46318486116`), `#49` (`46457713183`) y `#50` (`46460519543`) en estado `completed / success`.

---

## 5. Nuevos hallazgos y seguimiento (`m8`, `O6`)

*(Los hallazgos `M1`–`M4`, `m1`–`m7` y `O1`–`O5` se evalúan en la tabla §2. En `#50` y la configuración de E2E se añaden dos notas menores/oportunidad):*

1. **[m8] Fotos incrustadas (`D-46`) guardadas con `this.files.put` dentro de la transacción de `ApplyImport` (`ADR-005:154`).**
   - **Dónde:** `app/src/app/features/data-portability/infrastructure/dexie/dexie-trip-data-gateway.ts:292-296,320-337` y `docs/architecture/decisions/ADR-005-migracion-localstorage-indexeddb-sin-perdida.md:154`.
   - **Escenario:** `conformPhoto` filtra antes MIME/tamaño/blobs ausentes (`ATTACHMENT_DROPPED`), pero un `FILE_QUOTA_EXCEEDED` o `QuotaExceededError` dentro de `withStoredPhotos` (`:327`) en mitad de la transacción aborta toda la importación en lugar de omitir la foto con aviso (el error es visible y no corrompe datos gracias al rollback, pero impide importar el viaje sin adjuntos salvo reexportando).
   - **Propuesta:** documentado ya en `ADR-005:154`; en S06 (si se añaden portadas V1 y recibos a `v1`), valorar ofrecer reintento directo «importar sin adjuntos» desde el diálogo de error de cuota de `/respaldo`.

2. **[O6] Evitar reutilización accidental de servidor local y parametrizar workers E2E en `playwright.config.ts`.**
   - **Dónde:** `app/playwright.config.ts:12,25-29` y `.github/workflows/ci.yml:110-111`.
   - **Por qué:** en local con varios worktrees, `reuseExistingServer: !process.env['CI']` puede conectar con un `serve-dist.mjs` previo en el puerto `4300` si no se exporta `E2E_PORT`, y la ausencia de límite en `workers` dispara 8+ navegadores contra un único proceso Node cuando en CI corre con 2.
   - **Cuándo / Coste:** muy bajo (~5 min) en cierre S05 o inicio S06 (p. ej. documentar `E2E_PORT` o ajustar `reuseExistingServer: !!process.env['E2E_REUSE_SERVER']`).

---

## 6. Lista priorizada «Para cerrar S05»

### Bloqueantes para dar S05 por cerrado (breve PR de cierre antes de S06)
1. **Corregir `[M3]` en `SetExperiencePhoto` (`experience.use-cases.ts:107-145` y `agenda-labels.ts:111-123`):** delegar la validación MIME/tamaño/píxeles en `ImageCompressor` y mapear `FileStorageError.code` y `QuotaExceededError` a mensajes recuperables con aviso explícito de cuota (`D1c-1`, `ADR-017`), equivalente a `SetTripCover`.
2. **Sustituir `PhotoViewerComponent` por `<tr-lightbox>` + `ObjectUrls` (`[m4]`):** completar la integración `M11` de `agenda` con `shared/ui/lightbox` (`ADR-016/017`, navegación teclado y revocación segura de `blob:`).
3. **Actualizar las filas S05 en [parity-matrix.md](../../functional-specification/parity-matrix.md) (`M04`, `RN-36`, `RN-54`, `P06`, `P10`) y añadir la medición real de cierre S05 (`531.82 kB` / `132.27 kB`) en [ADR-023](../../architecture/decisions/ADR-023-presupuesto-bundle-inicial.md) (`[m1]`).**

### No bloqueantes (pueden pasar al arranque / ejecución de S06)
4. **Validar `RN-45` con el Product Owner (`S05-decisiones-po.md:21`):** confirmar si comida y otros siguen ocultos en las pestañas de Reservas.
5. **Ampliar respaldo v6 a `Trip.definition.cover` (`[M2]`) y copia de `legacyPayloads` en `DuplicateTrip` (`ADR-005:121`)** junto con los recibos de `finance` (`RN-64`) al inicio de S06.
6. **Limpieza técnica en `trips`, `agenda` y `bookings`:** mover `SetTripCover` a `trips.providers.ts` (`[m2]`), unificar guarda `busy() || coverBusy()` en `TripFormDialogComponent` (`[m3]`), añadir `ActivityLog` en `agenda` y lectura legacy en `CountAgendaSummaries` (`[m6]`), revisar §5.1/§7.1 de `hexagonal-architecture.md` (`[m1]`), `[m7]`, `[m8]`, `[O1]` (`P02`), `[O4]` (`ownleg_*`), `[O5]` (`fallbackCurrency` / B1) y `[O6]`.

---

## 7. Veredicto para cerrar S05 y empezar S06

- **Veredicto:** **LISTO CON OBSERVACIONES** (cierre técnico y funcional sólido en `c69b127`; se recomienda un breve PR de cierre para **`[M3]`**, **`[m4]`** y la actualización de **`parity-matrix.md` / `ADR-023`** antes de abrir `finance` en S06).
- **Justificación:** los flujos principales de Reservas (`TV1-031`/`032`), Agenda (`TV1-033`), Adjuntos/Portada (`TV1-034`) y Respaldo nativo v6 (`#50`, `D-46`) están integrados en `main`, cumplen la arquitectura hexagonal (`710` módulos, `0` infracciones), las reglas financieras (`RES-01`, `RES-02`, `PER-01`) y las pruebas (`925/925` unitarios y `88/88` E2E activos en `2` pasadas seguidas, CI `#45`–`#50` en verde). Únicamente el manejo genérico de errores de foto en `agenda` (`[M3]`) y el visor provisional (`[m4]`) dejan sin rematar el criterio de «errores recuperables» del DoD en `M10`/`M11`.

---

## 8. Registro de comandos ejecutados en `c69b127` (clon aislado de Gemini)

| Paso / Entorno | Comando | Resultado real observado |
|---|---|---|
| Git / HEAD / Diffs | `git fetch origin --prune; git checkout --detach origin/main; git log --first-parent -n 8` | Exit 0 · HEAD `c69b127b8be8a48c7961ead9f67f949131dee790` (`Merge #50`); inspeccionados diffs `#46..#50` |
| Guardarraíl legacy | `Get-FileHash legacy/index.html -Algorithm SHA256` | Exit 0 · `5279957D444F335B423BAEF5505614F165C748113024BBB80C02FAF40B228001` (idéntico a `legacy/SHA256SUMS`) |
| CI de `main` *(unsandboxed)* | `gh run list --repo SergioBtosO/serbaros-traveler --branch main --limit 6` | Exit 0 · `#50` (`46460519543`), `#49` (`46457713183`), `#48` (`46318486116`), `#47` (`46271848892`), `#46` (`46271121798`), `#45` (`46190477439`): todos `completed success` |
| Estáticos, arch y casos | `npm run format:check && npm run lint && npm run typecheck && npm run arch && npm run arch:selftest && npm run check:cases` | Exit 0 · Prettier OK; ESLint OK; `tsc` (app/spec/e2e) OK; `depcruise` **`710` módulos / `3739` deps** `0` infracciones; `arch:selftest` `66` infracciones (`29` reglas); `check:cases` `18` casos (`17` bloques `net = 0.00`) |
| Tests unitarios e integración | `npm run test:ci` | Exit 0 (`37.57s`) · **`Test Files 118 passed (118)`**, **`Tests 925 passed (925)`** |
| Build producción | `npm run build` | Exit 0 (`9.331s`) · Inicial **`531.82 kB`** (`132.27 kB` transf.: `main` `424.44 kB` / `117.80 kB` + `styles` `107.38 kB` / `14.46 kB`); `planner-page` `173.14 kB`, `shell-routes` `166.74 kB`, `data-portability-routes` `59.71 kB`, `bookings-page` `51.10 kB`, `agenda-page` `49.27 kB`, `trip-form-dialog-component` `21.77 kB` |
| E2E Playwright · Pasada 1 *(unsandboxed, `E2E_PORT=4311`, 8 workers)* | `npm run e2e` | Exit 0 (`1.7m`) · **`88 passed, 4 skipped`** (`escritorio` + `movil`, incluye `bookings`, `agenda`, `photos` y `s05-export`) |
| E2E Playwright · Pasada 2 *(unsandboxed, `E2E_PORT=4311`, 8 workers)* | `npm run e2e` | Exit 0 (`1.7m`) · **`88 passed, 4 skipped`** (sin fallos ni flakiness observados) |
