# Arquitectura hexagonal de Traveler V1

> Estado: **Aceptado por el PO** el 25-nov-2026 (D-19). Complementa `architecture-overview.md` y `domain-model.md`. Decisiones: ADR-006, 009, 016, 019 y 020.

## 1. Capas y responsabilidades

| Capa | Contiene | Puede importar | No puede importar |
|---|---|---|---|
| `domain` | Entidades, VOs, invariantes, servicios de dominio puros, eventos de dominio (tipos) | Su propio `domain` y `shared/kernel/domain` | Angular, RxJS, Zard, Dexie, D3, MapLibre/`ng-mapcn`, `fetch`, globales del DOM (`window`, `document`, `localStorage`, `indexedDB`, `crypto`), otras features, `application`, `infrastructure`, `presentation` |
| `application` | Casos de uso (puertos de entrada), puertos de salida (`abstract class`), DTOs, políticas de orquestación | Su `domain`, su `application` y `shared/kernel` | Lo mismo que domain, más `infrastructure` y `presentation`. **Tampoco Angular ni RxJS**: devuelve `Promise` y DTOs |
| `infrastructure` | Adaptadores: Dexie, Nominatim, Blob y Canvas, LocalStorage (legacy y tema), exportadores, ACL hacia otras features | Su `application` y `domain`, `shared/kernel`, `shared/infrastructure`, la `public-api.ts` de otras features, librerías | `presentation` |
| `presentation` | Componentes standalone, rutas, formularios, view models, stores de UI con Signals, puerto `WorldMapRenderer` y su adaptador de motor (ADR-004) | Su `application` (casos de uso y DTOs), los tipos de su `domain` (solo lectura), `shared/ui`, `shared/kernel` | `infrastructure` (salvo el archivo de composición), Dexie, `localStorage`/`indexedDB` |

Dejo `application` sin Angular a propósito, por tres motivos: los tests unitarios no necesitan TestBed, el código se puede reutilizar en un worker o en V2, y la composición queda explícita. Los puertos se declaran como `abstract class` porque Angular los acepta como token de DI sin que la capa importe `InjectionToken`.

## 2. Estructura de carpetas

```text
src/app/
  app.config.ts               # composición raíz: provideRouter, provideZard, provide<Feature>()
  app.routes.ts               # rutas lazy por feature
  core/                       # cross-cutting Angular: arranque del tema, manejador global de errores,
                              # logger sin PII, guard "requiere Viajero", bus de eventos in-process
  shared/
    kernel/
      domain/                 # VOs comunes: ids, Money, Currency, LocalDate, DateRange, Instant,
                              # SafeUrl, FileRef, Result, DomainError, DomainEvent (tipo)
      application/            # puertos transversales: Clock, IdGenerator, TransactionRunner,
                              # DomainEventPublisher, ActivityRecorder
    infrastructure/           # TravelerDb (schema Dexie), DexieTransactionRunner, SystemClock,
                              # CryptoIdGenerator, IndexedDbFileStorage, CanvasImageCompressor,
                              # InProcessEventPublisher, DexieActivityLog, DexieDataEraser
    ui/                       # composiciones de marca sobre Zard (sin lógica de negocio)
    components/map/           # solo si ADR-004 adopta Zard Map: código copiado por zard-cli; provideZardMap solo en la ruta lazy de planning
  features/
    trips/
      domain/ application/ infrastructure/ presentation/
      trips.providers.ts      # composición DI de la feature
      public-api.ts           # contratos de consulta y DTOs publicados a otras features
    planning/                 # + infrastructure/geocoding (Nominatim, ciudades populares),
                              #   infrastructure/catalogs (tarifas, países, atlas),
                              #   presentation/map/ (componente host + puerto WorldMapRenderer + adaptador D3 o Zard Map según ADR-004)
    bookings/
    agenda/
    finance/
    profile/
    notifications/            # application + presentation (sin domain propio salvo la política)
    reporting/                # application + infrastructure (exportadores) + presentation
    data-portability/         # domain (ImportPlan, política) + application + infrastructure (ACL legacy)
```

## 3. Puertos de entrada (casos de uso)

Convención: hay un caso de uso por intención. Los comandos devuelven `Promise<Result<…>>`. Las consultas devuelven DTOs y llevan el sufijo `Query`.

| Feature | Comandos | Consultas |
|---|---|---|
| trips | `CreateTrip`, `UpdateTripDefinition`, `DuplicateTrip`, `DeleteTrip`, `SetTripCover`, `AddMember`, `UpdateMember`, `ToggleMemberStatus`, `RemoveMember` (política F-Q6), `ConfigureMemberFields`, `AddOrigin`, `UpdateOrigin`, `RemoveOrigin`, `SaveGroup`, `RemoveGroup`, `ClearTripHistory` | `ListTripsQuery`, `GetTripQuery`, `GetTripHistoryQuery`, `GetAutoOriginGroupsQuery` |
| planning | `CreateRoute` (vacía o duplicada), `RenameRoute`, `SelectEditingRoute`, `SetAgendaRoute`, `DeleteRoute`, `AddRouteStop`, `RemoveRouteStop`, `MoveRouteStop`, `SetStopTransport`, `SetStopNights`, `ToggleLegConnection`, `ConvertStopToOrigin`, `ToggleCountry`, `ClearMap`, `SetBudgetSettings`, `SetCustomRate`, `ResetCustomRates`, `UpdateRouteStyle`, `LoadSampleRoute` (F-Q16) | `SearchPlacesQuery`, `GetRoutePlanQuery`, `EstimateBudgetQuery`, `GetPresenceQuery`, `GetTripReadinessQuery` (RN-09) |
| bookings | `ApproveBooking`, `ToggleApprovalCheck`, `ReopenApprovalGate`, `SyncRouteToBookings`, `AddBookingItem`, `RegisterExpense` (alta con categoría comida, J18), `UpdateBookingItem`, `ChangeBookingStatus`, `RemoveBookingItem`, `AddChecklistTask`, `ToggleChecklistTask`, `RemoveChecklistTask` | `GetBookingOverviewQuery`, `GetBookingsByStopQuery` |
| agenda | `AddAgendaEntry`, `UpdateAgendaEntry`, `RemoveAgendaEntry`, `MarkExperienceDone`, `RateExperience`, `ClearExperienceRating` | `GetScheduleQuery` (día, semana, mes), `GetReviewsQuery`, `GetTripProgressQuery` |
| finance | `RegisterPayment`, `RemovePayment`, `ContributeToFund`, `RemoveContribution`, `CloseFund`, `ReopenFund` | `GetSettlementQuery` (simplificado o uno a uno), `GetExpenseControlQuery`, `GetFundStatusQuery`, `GetGroupBalancesQuery` |
| profile | `StartAsTraveler`, `RenameTraveler`, `SetTheme`, `SignOut` (T-Q11), `EraseAllData` (F-Q11), `MarkNotificationsSeen` | `GetProfileQuery`, `GetProfileStatsQuery` |
| notifications | — (delega en `MarkNotificationsSeen`) | `GetNotificationsQuery` (RN-66) |
| reporting | `ExportTripReport` (doc, html, print), `ExportMapImage` | `GetDashboardSummaryQuery`, `GetFinanceOverviewQuery`, `GetTravelStatsQuery` |
| data-portability | `ExportBackup` (opciones de PII y adjuntos), `PreviewImport`, `ApplyImport`, `MigrateLegacyStorage`, `RestoreBackup` | `ListLocalBackupsQuery`, `GetMigrationStatusQuery` |

## 4. Puertos de salida y adaptadores

| Puerto (dueño) | Propósito | Adaptador V1 | Futuro |
|---|---|---|---|
| `TripRepository` (trips) | Raíz Trip | `DexieTripRepository` | `ApiTripRepository` (V2) |
| `TripPlanRepository` (planning) | Raíz TripPlan | `DexieTripPlanRepository` | API |
| `BookingItemRepository`, `BookingGateRepository` (bookings) | Partidas y aprobación | Dexie | API |
| `AgendaEntryRepository`, `ExperienceRepository` (agenda) | Entradas y experiencias | Dexie | API |
| `PaymentRepository`, `CommonFundRepository` (finance) | Pagos y fondo | Dexie | API |
| `TravelerProfileRepository` (profile) | Perfil local | Dexie | API + OIDC |
| `ThemePreferenceStore` (profile) | Tema con lectura síncrona | `LocalStorageThemeStore` (`serbaros_traveler_theme_v1`) | Capacitor Preferences |
| `Clock` (kernel) | `now(): Instant`, `today(): LocalDate` | `SystemClock` | — |
| `IdGenerator` (kernel) | UUID | `CryptoIdGenerator` (`crypto.randomUUID`) | — |
| `TransactionRunner` (kernel) | Atomicidad local entre raíces | `DexieTransactionRunner` | — |
| `DomainEventPublisher` (kernel) | Eventos in-process (ADR-020) | `InProcessEventPublisher` | Outbox (V2.x) |
| `ActivityRecorder` (kernel) | Bitácora (RN-10, máx. 50) | `DexieActivityLog` | API |
| `Geocoder` (planning) | Buscar lugares | `CompositeGeocoder` = `PopularCitiesGeocoder` (offline) + `NominatimGeocoder` | Proxy propio (V2) |
| `TravelRateCatalog` (planning) | Tarifas por ciudad, país y tramo (RN-33/35) | `StaticRateCatalog` (tablas legacy versionadas) | API |
| `CountryCatalog` (planning) | Nombres ES/EN, total de países (RN-32) | `BundledCountryCatalog` | — |
| `WorldAtlasSource` (planning/presentation) | Geometría TopoJSON (convertida a GeoJSON local si el motor es MapLibre) | `BundledWorldAtlas` (asset autoalojado) | — |
| `WorldMapRenderer` (planning/presentation) | Pintar `MapViewModel` y emitir intenciones | `D3WorldMapRenderer` (base); `ZardMapRenderer` si gana el spike (ADR-004) | Adaptador nativo o WebView (V3, a evaluar) |
| `ExchangeRateProvider` (shared kernel) | Tasas versionadas | `StaticExchangeRateTable` (`legacy-2026-11`) | Fuente externa (F-Q14) |
| `FileStorage` (kernel) | Blobs (portada, foto, recibo) | `IndexedDbFileStorage` | S3 (V2), Filesystem (V3) |
| `ImageCompressor` (kernel) | Redimensionar y recomprimir | `CanvasImageCompressor` (OffscreenCanvas si está disponible) | Cámara nativa (V3) |
| `FileExporter` / `FilePicker` (data-portability, reporting) | Descargar y leer archivos | `BrowserFileExporter` (`<a download>`, `Blob`) | Share (V3) |
| `LegacyStorageReader` (data-portability) | Leer claves legacy **solo lectura** | `BrowserLegacyStorageReader` | — |
| `BackupStore` (data-portability) | Snapshots previos a importar o migrar | `DexieBackupStore` | — |
| `Hasher` (data-portability) | Checksum SHA-256 | `WebCryptoHasher` | — |
| `ReportRenderer` (reporting) | Informe Word (.doc HTML), HTML e impresión | `SafeHtmlReportRenderer` y `PrintRouteRenderer` | DOCX real (T-Q8) |
| `MapImageRenderer` (reporting) | PNG del mapa a partir del `MapViewModel` | `SvgToPngRenderer` (D3: iconos como `<path>`, fondo según tema) o `WebGlCanvasPngRenderer` (MapLibre: captura en el evento `render`, con marcadores y marca de agua compuestos en un canvas 2D) | — |
| `DataEraser` (profile) | Borrar todo | `DexieDataEraser` (+ claves legacy según F-Q11) | — |
| `NotificationGateway` | Push | **No existe en V1** | FCM/APNs (V3) |

**Puertos ACL entre contextos**: los declara el consumidor y el adaptador vive en su `infrastructure/`.

| Consumidor | Puerto | Upstream (vía `public-api.ts`) |
|---|---|---|
| trips | `CurrentTravelerReader` | profile |
| profile | `LinkedMemberRenamer` (RN-65) | trips |
| planning | `MembersReader` (integrantes, orígenes, plan personal) | trips |
| bookings | `RoutePlanReader`, `PresenceReader`, `BudgetEstimateReader`, `MembersReader` | planning, trips |
| agenda | `RoutePlanReader`, `BookingItemsReader`, `PresenceReader` | planning, bookings |
| finance | `ExpenseSource`, `MembersReader`, `GroupsReader` | bookings, trips |
| reporting, notifications | Lectores de proyección | todas |
| data-portability | `TripSnapshotStore` (lee y escribe el snapshot completo de un viaje) | adaptador en `shared/infrastructure` sobre `TravelerDb` |

## 5. Integración entre contextos

- **Lecturas**: siempre a través del puerto ACL del consumidor, que nunca importa el dominio de otra feature. `public-api.ts` solo exporta consultas y DTOs.
- **Reacciones**: mediante eventos in-process mínimos (ADR-020):
  - `AgendaRouteChanged` (planning) lleva a booking a invalidar `routeApproved` (RN-24) y a agenda a recalcular.
  - `AgendaRouteRemoved` se trata igual (RN-25).
  - `MemberRemoved` (trips) queda pendiente de F-Q6: los consumidores marcan o reasignan las referencias huérfanas.

  Los manejadores se ejecutan dentro de la misma transacción local.
- **Cascadas por viaje** (`DeleteTrip`, `DuplicateTrip`): se resuelven con `TripSnapshotStore` y `DataEraser` sobre el índice `tripId` de todas las tablas. No hacen falta eventos en cadena ni ciclos. `DuplicateTrip` = snapshot + "importar como copia" (ADR-014).

## 6. Composición DI

- `features/<f>/<f>.providers.ts` exporta `provide<F>Feature(): EnvironmentProviders`, que hace dos cosas: enlaza los puertos con sus adaptadores (`{ provide: TripRepository, useClass: DexieTripRepository }`) y registra los casos de uso como `useFactory` con `deps` explícitos.
- `app.config.ts` agrega las features y `provideSharedInfrastructure()`. Los proveedores de una feature lazy pueden ir en el `providers` de su ruta.
- Las suscripciones a eventos se registran en la composición de la feature consumidora (`provideEnvironmentInitializer`).
- Prohibido: service locator, `inject()` dentro de domain o application, y proveedores de adaptadores fuera de los archivos `*.providers.ts`.
- Tests: cada caso de uso se instancia con dobles en memoria (`InMemoryTripRepository`, `FixedClock`, `SequentialIdGenerator`), que viven en `testing/` de cada feature.

## 7. Persistencia y transacciones (Dexie)

- Esquema `TravelerDb` en `shared/infrastructure` (único dueño, ADR-009): `trips`, `tripPlans`, `bookingItems` (índice `[tripId+sourceKey]`, RN-40), `bookingGates`, `agendaEntries`, `experiences` (clave `[tripId+itemKey]`), `payments`, `funds`, `profile`, `files`, `activity`, `backups`, `migrations`, `meta`.
- Cada repositorio mapea registro ↔ entidad mediante un mapper propio. Los registros llevan `schemaVersion` y `version`; las actualizaciones de esquema van en `db.version(n).upgrade()` con tests.
- `TransactionRunner.run(scope, fn)` envuelve `db.transaction('rw', …)`. Regla: dentro de la transacción **no se espera IO ajeno a Dexie** (red, canvas, FileReader). Comprimir o geocodificar se hace antes de abrirla.
- Casos de uso multiraíz admitidos en V1: `ConvertStopToOrigin` (TripPlan + Trip), `SetAgendaRoute` (TripPlan + BookingGate vía evento), `ApplyImport`, `MigrateLegacyStorage`, `DeleteTrip` y `DuplicateTrip`. Quedan inventariados para V2.x.
- Los componentes no conocen Dexie ni las tablas (lint y regla de dependencias).

## 8. Flujos clave

### 8.1 Migración LocalStorage → IndexedDB (ADR-005)

1. `MigrateLegacyStorage` se ejecuta tras el arranque si `migrations` no tiene un registro con el checksum actual.
2. `LegacyStorageReader` lee como texto, sin modificar nada: `serbaros_tracker_multitrip_v4`, `geotracker_saved_map_v3/v2` (solo si v4 no tiene viajes, igual que el legacy) y `serbaros_traveler_profile_v1`.
3. `Hasher` calcula el SHA-256 de cada valor. Se guarda un snapshot crudo en `BackupStore` y se ofrece descargarlo.
4. `LegacyFormatReader` (ACL, en `data-portability/infrastructure/legacy-format`) valida el esquema y aplica los mismos defaults que `normalizeTripObject` (noches 0/2, `plane`, `connectFromPrev!==false`, máx. 3 rutas, nombres ≤40, rutas válidas) y `migrateV30Origins` (RN-21).
5. El ACL traduce a raíces nuevas con UUID y `legacyId`. Los dataURL se validan (MIME por magic bytes, tamaño) y pasan a Blob en `FileStorage`. Las URLs se sanean; las inválidas se descartan **con aviso**.
6. Se genera un `ImportPlan` con recuentos, avisos (referencias huérfanas, nombres de parada ambiguos, imágenes recomprimidas) y la vista previa.
7. Tras la confirmación, se escribe todo en una sola transacción y se registra `MigrationRecord {sourceKey, checksum, appliedAt, counts, idMap}`.
8. Verificación: recuentos posteriores a la escritura. En CI, round-trip v4 → modelo → v4 con fixtures.
9. Las claves legacy **no se tocan**. Para borrarlas hace falta una acción explícita posterior (F-Q11).

### 8.2 Importación de un respaldo (ADR-014)

`FilePicker` → límite de tamaño → `LegacyFormatReader` o lector de formato nativo v5 → `PreviewImport` (detección de conflictos por `id`/`legacyId`; el título solo sirve como pista) → el usuario elige estrategia → `BackupStore` guarda un snapshot automático → `ApplyImport` en transacción → `RestoreBackup` disponible.

### 8.3 Geocodificación (ADR-015)

`SearchPlacesQuery` → `CompositeGeocoder`:

1. Primero se filtra `PopularCitiesGeocoder` localmente al escribir.
2. Al pulsar **Buscar** o Enter, se consulta `NominatimGeocoder`, que tiene: una cola de 1 petición/s, `AbortController`, comprobación de `res.ok`, caché por consulta normalizada (memoria + IndexedDB con TTL), timeout y un mapeo a `PlaceCandidate`.
3. El puerto expone `attribution` y la presentación la muestra.

El dominio solo recibe `PlaceCandidate` → `Stop`.

### 8.4 Mapa (ADR-004)

- `WorldMapComponent` (`planning/presentation/map/`) es el host. Depende del puerto `WorldMapRenderer` (interfaz TS), que recibe un `MapViewModel` inmutable (países y colores, paradas, orígenes, tramos con medio y estado conectado, proyección, tema y viewport) y emite intenciones (`countryClicked`, `stopClicked`, `viewportChanged`). El componente las traduce a casos de uso.
- Adaptadores: `D3WorldMapRenderer` (base de paridad: `d3-geo`, `d3-selection`, `d3-zoom`, `d3-drag`, `topojson-client`; solo su subárbol `<svg>`) y, si el spike de S04 lo aprueba, `ZardMapRenderer` (`ng-map` de Zard/MapLibre con una fuente GeoJSON local, **sin mapa base ni teselas**, build CSP y `provideZardMap` solo en la ruta lazy). Los dos pasan la misma batería de tests de contrato.
- El teardown se hace con `DestroyRef`: listeners, `ResizeObserver`, transiciones, zoom y, con MapLibre, `map.remove()`.
- La distancia de los tramos (RN-27, RN-29) se calcula en el **dominio** con Haversine propio, no con el motor.
- Como alternativa accesible, y como fallback sin WebGL2, se mantiene la lista lateral de países.

### 8.5 Informes y PNG

- `ExportTripReport` construye un `TripReportModel` (DTO puro) a partir de los lectores. La ruta usada es parametrizable (F-Q13).
- `SafeHtmlReportRenderer` usa un builder que escapa siempre y solo acepta imágenes `blob:` o `data:image` generadas internamente.
- La impresión va por una ruta Angular `/print/trip/:id` con CSS de impresión, sin `window.open` + `document.write`.
- `MapImageRenderer` genera el PNG a partir del `MapViewModel`. Con D3 (`SvgToPngRenderer`) incrusta los iconos como `<path>` (corrige los glyphs de Font Awesome). Con MapLibre captura el canvas WebGL en el evento `render` y compone en un canvas 2D los marcadores y la marca de agua. En ambos casos usa el fondo del tema.

## 9. Reglas de dependencia verificables en CI

Herramienta propuesta: **dependency-cruiser** (reglas y ciclos) más reglas de **ESLint** (`no-restricted-imports`, `no-restricted-globals`, `no-restricted-syntax`). Se valida en S01 (TVA-004).

| ID | Regla |
|---|---|
| DR-01 | `features/*/domain/**` solo importa su `domain` y `shared/kernel/domain`. |
| DR-02 | `domain` y `application` no importan `@angular/*`, `rxjs`, `dexie`, `d3*`, `topojson*`, `maplibre-gl`, `ng-mapcn`, el paquete o alias de Zard, `zod` ni `legacy/**`. |
| DR-03 | `domain` y `application` no usan los globales `window`, `document`, `localStorage`, `sessionStorage`, `indexedDB`, `fetch`, `crypto`, `navigator` ni `Date.now` (el tiempo viene de `Clock`). |
| DR-04 | `application` no importa `infrastructure` ni `presentation`. |
| DR-05 | `presentation` no importa `infrastructure` ni `dexie`. |
| DR-06 | `infrastructure` no importa `presentation`. |
| DR-07 | Entre features solo se importa `features/<x>/public-api.ts`, y solo desde `infrastructure` o `*.providers.ts`. |
| DR-08 | `shared/**` no importa `features/**`. `shared/kernel` no importa Angular ni Dexie. |
| DR-09 | Sin ciclos (`no-circular`), ni entre features ni dentro de una feature. |
| DR-10 | Las referencias a adaptadores (`Dexie*`, `Nominatim*`, `Browser*`, `Canvas*`) solo están permitidas en `infrastructure/**` y en `*.providers.ts`. |
| DR-11 | Las librerías del motor de mapa (`d3*`, `topojson*`, `maplibre-gl`, `ng-mapcn`) solo se importan en `features/planning/presentation/map/**`, `features/reporting/infrastructure/map-image/**` y, si ADR-004 adopta Zard Map, `shared/components/map/**`. `provideZardMap` solo aparece en los providers de la ruta lazy de planning, nunca en `app.config.ts`. |
| DR-12 | Están prohibidos `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `bypassSecurityTrust*` y `[innerHTML]` en plantillas. Excepción: lista blanca con justificación. |
| DR-13 | `localStorage` solo en `profile/infrastructure/theme` y `data-portability/infrastructure/legacy-storage`; `indexedDB` y Dexie solo en `shared/infrastructure`. |
| DR-14 | La CI verifica `legacy/SHA256SUMS`. |

## 10. Estrategia de pruebas por capa

| Capa | Pruebas | Notas |
|---|---|---|
| domain | Unitarias puras, más **caracterización** de RN-33–37, RN-41, RN-53–62 y RN-47 con fixtures aprobados | Sin TestBed ni IndexedDB |
| application | Unitarias con dobles en memoria | Incluyen eventos y `TransactionRunner` falso |
| infrastructure | Contrato por puerto (la misma batería contra el doble en memoria y contra Dexie con `fake-indexeddb`). ACL legacy con round-trip. Nominatim con HTTP simulado (cola de 1/s, abort, `!ok`) | Fixtures sintéticos sin PII |
| presentation | TestBed y tests de componente; tests de contrato de `WorldMapRenderer` comunes a todos los adaptadores; teardown del mapa verificado | — |
| e2e | Playwright: migración desde LocalStorage sembrado, import/restore, offline | — |
| arquitectura | dependency-cruiser + ESLint en CI | DR-01…DR-14 |

## 11. Errores y logging

- Los errores esperados son `Result<T, DomainError>` con códigos estables (por ejemplo `TRIP_END_BEFORE_START`) que la presentación traduce a mensajes.
- Las excepciones quedan para defectos de programación.
- `Logger` (core) no registra el payload de las entidades. Solo registra IDs, códigos y recuentos.
- Los errores de cuota de IndexedDB (`QuotaExceededError`) se muestran siempre al usuario con opciones (exportar o liberar adjuntos). **Nunca** se borra nada automáticamente.
