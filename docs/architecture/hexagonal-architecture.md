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

El proyecto Angular vive en `app/` (ADR-022). Las rutas de este documento son relativas a esa carpeta.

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
                              # DomainEventPublisher, ActivityLog (ActivityRecorder), LocalDataEraser
    infrastructure/           # TravelerDb (schema Dexie), DexieTransactionRunner, SystemClock,
                              # CryptoIdGenerator, IndexedDbFileStorage, CanvasImageCompressor,
                              # InProcessEventPublisher, DexieActivityLog, DexieLocalDataEraser
    ui/                       # composiciones de marca sobre Zard (sin lógica de negocio)
    components/ core/ utils/  # código de Zard copiado por zard-cli (ADR-021): no se edita a mano
  features/
    trips/
      domain/ application/ infrastructure/ presentation/
      trips.providers.ts      # composición DI de la feature
      public-api.ts           # contratos de consulta y DTOs publicados a otras features
    planning/                 # + infrastructure/geocoding (Nominatim, ciudades populares),
                              #   infrastructure/catalogs (tarifas, países, atlas),
                              #   presentation/map/ (componente host + puerto WorldMapRenderer + D3WorldMapRenderer, ADR-004/D-10)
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

**Excepción: puertos síncronos para el arranque previo al primer pintado.** El tema (`ThemePreferenceStore`, `GetThemeQuery`, `SetTheme`) es síncrono: se lee antes de que Angular pinte, y la escritura es una sola clave. En V3, si se usa un almacenamiento nativo asíncrono, se mantiene un espejo síncrono en `localStorage`, que también funciona en el WebView de Capacitor. Cualquier otra excepción necesita justificación en la revisión.

| Feature | Comandos | Consultas |
|---|---|---|
| trips | `CreateTrip`, `UpdateTripDefinition`, `DuplicateTrip`, `DeleteTrip`, `ImportTrip` (interno, data-portability), `SetTripCover`, `AddMember`, `UpdateMember`, `SetMemberStatus` (confirmado/pendiente y reactivación D-32; antes `ToggleMemberStatus`), `DeactivateMember` (baja D-16), `RemoveMember` (borrado físico solo sin referencias, puerto `MemberReferences`), `ConfigureMemberFields` (S04, TV1-029, con el servicio de aplicación `TripEditor`), `AddOrigin`, `UpdateOrigin`, `RemoveOrigin`, `SetResidents` (quién vive en un origen o en el destino; S04, TV1-029), `SaveGroup`, `RemoveGroup` (S04, TV1-029, RN-19), `ClearTripHistory` | `ListTripsQuery`, `GetTripQuery`, `GetTripHistoryQuery`, `GetAutoOriginGroupsQuery` |
| planning | `CreateRoute` (vacía o duplicada), `RenameRoute`, `SelectEditingRoute`, `SetAgendaRoute`, `DeleteRoute` (S04, TV1-028), `AddRouteStop`, `RemoveRouteStop`, `MoveRouteStop`, `SetStopTransport` y `SetLegConnection` (TV1-028; en el inventario, `ToggleLegConnection`), `SetStopNights` (S04, TV1-027: añadir, quitar, mover y noches sobre la ruta en edición, con el servicio de aplicación `PlanEditor`, que carga o crea el plan y guarda con control optimista), `ConvertStopToOrigin` (S04, TV1-029: quita la parada y crea el origen por `TripOrigins`, en una transacción), `ToggleCountry` (S04, TV1-027: crea el plan si el viaje aún no tiene), `SetBudgetSettings`, `SetCustomRate`, `ResetCustomRates` y la consulta `GetBudgetContextQuery` (TV1-030), `UpdateRouteStyle` (S04, TV1-028: «Ver ruta» y «Ajustar línea»), `ClearMap` (M01, cierre de S04: países y ruta en edición). Pendiente: `LoadSampleRoute` (F-Q16). Internos de S03: `CopyTripPlan`, `RemoveTripPlan` (cascadas de trips) e `ImportTripPlan` (data-portability) | `SearchPlacesQuery`, `GetTripPlanQuery`, `GetPlanSummariesQuery` (resumen para reporting y notifications, con el estimado por persona de la ruta de agenda, TV1-030), `GetAgendaStopsQuery` (paradas de la ruta de agenda para trips, C11). El presupuesto de la ruta en edición es la función `budgetOf` sobre el plan (TV1-030). `GetTripReadinessQuery` (Resumen, P08: RN-08, RN-09 y definición, sobre la ruta de agenda) |
| bookings | `ApproveBooking`, `ToggleApprovalCheck`, `ReopenApprovalGate`, `SyncRouteToBookings`, `AddBookingItem`, `RegisterExpense` (alta con categoría comida, J18), `UpdateBookingItem`, `ChangeBookingStatus`, `RemoveBookingItem`, `AddChecklistTask`, `ToggleChecklistTask`, `RemoveChecklistTask` | `GetBookingOverviewQuery`, `GetBookingsByStopQuery` |
| agenda | `AddAgendaEntry`, `UpdateAgendaEntry`, `RemoveAgendaEntry`, `MarkExperienceDone`, `RateExperience`, `ClearExperienceRating` | `GetScheduleQuery` (día, semana, mes), `GetReviewsQuery`, `GetTripProgressQuery` |
| finance | `RegisterPayment`, `RemovePayment`, `ContributeToFund`, `RemoveContribution`, `CloseFund`, `ReopenFund` | `GetSettlementQuery` (simplificado o uno a uno), `GetExpenseControlQuery`, `GetFundStatusQuery`, `GetGroupBalancesQuery` |
| profile | `StartAsTraveler`, `RenameTraveler` (solo en el inyector del shell, con `LinkedMemberRenamer`, RN-65; la raíz no lo provee), `SetTheme`, `SignOut` (T-Q11), `MarkNotificationsSeen`, `RestoreTravelerProfile` (interno, data-portability, m9) | `GetProfileQuery`, `GetProfileStatsQuery` |
| notifications | `MarkPendingAsSeen` (delega en `MarkNotificationsSeen`) | `GetNotificationsQuery` (RN-66) |
| reporting | `ExportTripReport` (doc, html, print), `ExportMapImage`, `DuplicateTripFromDashboard` y `DeleteTripFromDashboard` (acciones de la tarjeta, que delegan en trips por `TripCatalog`) | `GetDashboardSummaryQuery`, `GetFinanceOverviewQuery`, `GetTravelStatsQuery` |
| data-portability | `ExportBackup` (opciones de PII y adjuntos), `PreviewImport`, `ApplyImport`, `RestoreBackup`, `ExportLegacyData` (volcado completo de las claves legacy, D-30), `DismissLegacyNotice` (D-30), `EraseLegacyStorage` (borra las claves legacy de viajes y mapas tras exportar y confirmar, D-37), `EraseAllData` (F-Q11, D-26, m11) | `ListLocalBackupsQuery`, `GetLegacyDataStatusQuery` (D-30) |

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
| `SeenNotificationsStore` (notifications) | Notificaciones vistas en el perfil (RN-67) | `ProfileSeenNotificationsStore` (ACL sobre `profile`) | API |
| `TripAlertSource` (notifications) | Alertas y actividad de viajes (RN-66) | `TripsAlertSource`, ACL sobre `trips` (S03) y, desde el arranque de S05, sobre `GetBookingSummariesQuery` de bookings (reservas pendientes) | API |
| `TripMetricsSource` (reporting) | Métricas de viajes para el dashboard | `TripsMetricsSource`, ACL sobre `trips` y `planning` (S03); `finance` en S06. S05 no lo amplía: el dashboard legacy no usa reservas (`computeTripMetricsEur`); si S06 necesita el gasto real, lo leerá de finance | API |
| `Clock` (kernel) | `now(): Instant`, `today(): LocalDate` | `SystemClock` | — |
| `IdGenerator` (kernel) | UUID | `CryptoIdGenerator` (`crypto.randomUUID`) | — |
| `TransactionRunner` (kernel) | Atomicidad local entre raíces: `run(work)` sobre todas las tablas, con rollback y anidamiento (O2) | `DexieTransactionRunner` | — |
| `LocalStoreStatus` (kernel) | Avisos `outdated`/`blocked` cuando otra pestaña cambia la versión de IndexedDB (O4) | `DexieLocalStoreStatus` (aviso en el shell, sin recarga automática) | — |
| `TripScopedDataEraser` (kernel) | Borrar por `tripId` lo que cuelga de un viaje sin dueño en trips ni planning (hoy `legacyPayloads`, datos legacy aún no modelados), dentro de la transacción de `DeleteTrip` | `DexieTripScopedDataEraser` | Se amplía con cada tabla de ese tipo |
| `DomainEventPublisher` (kernel) | Eventos in-process (ADR-020): `publish` dentro de la transacción del emisor y `subscribe` desde la composición del consumidor. Si un manejador lanza, la transacción se deshace | `InProcessEventPublisher` (`shared/infrastructure`, en la raíz; arranque de S05) | Outbox (V2.x) |
| `ActivityLog` (kernel; en el diseño, `ActivityRecorder`) | Bitácora (RN-10, máx. 50). La escriben `PlanEditor`, `TripEditor` y `UpdateTripDefinition` tras guardar, con el texto de cada comando (`activity-notes.ts`); los integrantes se citan por id (ADR-007). Si la bitácora falla, el cambio sigue guardado | `DexieActivityLog` (tabla `activity`, v4); lee también el historial legacy importado de `legacyPayloads` sin reescribirlo; «Borrar historial» guarda el corte (`clearedAt`), que aplican el Resumen y el respaldo, para que restaurar no devuelva lo borrado | API |
| `PlanTripReader` (planning) | Moneda base del viaje para crear su plan la primera vez que se pinta un país (TV1-027); personas efectivas con su origen y meta de presupuesto, para el total del grupo y la meta (TV1-030) | `TripsPlanTripReader`, ACL sobre `GetTripQuery` y `headcountOf` de `trips/public-api.ts` | API |
| `Geocoder` (planning) | Buscar lugares: `popular` al escribir, `world` al pulsar «Buscar» (ADR-015) | `CompositeGeocoder` = lista rápida del legacy (offline, `searchPopularCities`) + `NominatimGeocoder` (S04, TV1-027) | Proxy propio (V2) |
| `TravelRateCatalog` (planning) | Tarifas por ciudad, país y tramo (RN-33/35), con `version` | `StaticRateCatalog` (tablas legacy versionadas, `legacy-2026-11`, en `infrastructure/rates`; TV1-030) | API |
| ~~`CountryCatalog` (planning)~~ | Nombres ES/EN, total de países (RN-32) | **No es un puerto (S04, TV1-027):** los nombres en español son datos de referencia fijos del dominio (`planning/domain/country-names-es.ts`, tabla del legacy) y el total sale del atlas que ya carga `WORLD_ATLAS_LOADER`. Un puerto con un único adaptador estático no aportaba nada | — |
| `WORLD_ATLAS_LOADER` (planning/presentation/map) | Geometría TopoJSON de los países (`CountryShape`) | Carga de `/atlas/countries-110m.json`, asset autoalojado copiado de `world-atlas` (S04) | — |
| `WorldMapRenderer` (planning/presentation) | Pintar `MapViewModel` y emitir intenciones | `D3WorldMapRenderer` (D-10 / ADR-004) | Adaptador nativo, WebView o MapLibre para mapas de calle con nuevo ADR |
| `ExchangeRateProvider` (shared kernel) | Tasas versionadas | `StaticExchangeRateTable` (`legacy-2026-11`) | Fuente externa (F-Q14) |
| `FileStorage` (kernel) | Blobs (portada, foto, recibo): `put`, `get`, `delete`, `usage` | `IndexedDbFileStorage` sobre la tabla `files` (Dexie v5, `FilesDbTables`). El puerto y la tabla se fijan en el arranque de S05 con un adaptador provisional (`UnavailableFileStorage`); el real llega con TV1-034 | S3 (V2), Filesystem (V3) |
| `ImageCompressor` (kernel) | Redimensionar y recomprimir | `CanvasImageCompressor` (OffscreenCanvas si está disponible) | Cámara nativa (V3) |
| `FileExporter` / `FilePicker` (data-portability, reporting) | Descargar y leer archivos | `BrowserFileExporter` (`<a download>`, `Blob`) | Share (V3) |
| `LegacyStorageReader` (data-portability) | Leer claves legacy **solo lectura** | `BrowserLegacyStorageReader` | — |
| `LegacyStorageEraser` (data-portability) | Borrar solo `serbaros_tracker_multitrip_v4` y `geotracker_saved_map_v3/v2`, tras descargar el volcado y confirmar (D-37). Nunca el tema ni el perfil | `BrowserLegacyStorageEraser` (misma carpeta que el lector, DR-13) | — |
| `BackupStore` (data-portability) | Snapshots previos a importar o restaurar, con retención de 5 por motivo (m8) | `DexieBackupStore` | — |
| `MigrationLog` (data-portability) | `MigrationRecord`; `RestoreBackup` revoca los posteriores al respaldo (M3). Con D-30 no hay registros ligados a `localStorage` | `DexieMigrationLog` | — |
| `PendingTripPayloadStore` (data-portability) | Lectura del payload pendiente de cada viaje (reservas, pagos, agenda, bitácora, portada, traza legacy), para S05/S06 (B1). Otras features lo leen con `GetPendingTripPayloadQuery` de `data-portability/public-api.ts` (§5.1) | `DexiePendingTripPayloadStore` (tabla `legacyPayloads`), compuesto en el shell por `providePendingTripPayloads()` | — |
| `LegacyNoticeState` (data-portability) | Si el aviso de datos de la versión anterior se cerró (D-30) | `DexieLegacyNoticeState` (tabla `meta`) | — |
| `Hasher` (data-portability) | Checksum SHA-256 | `WebCryptoHasher` | — |
| `ReportRenderer` (reporting) | Informe Word (.doc HTML), HTML e impresión | `SafeHtmlReportRenderer` y `PrintRouteRenderer` | DOCX real (T-Q8) |
| `MapImageRenderer` (reporting) | PNG del mapa a partir del `MapViewModel` | `SvgToPngRenderer` (D3: iconos como `<path>`, fondo según tema) | — |
| `LocalDataEraser` (kernel) | Borrar todo TravelerDb en una transacción (D-26). No toca las claves legacy | `DexieLocalDataEraser` (`shared/infrastructure/db`) | — |
| `NotificationGateway` | Push | **No existe en V1** | FCM/APNs (V3) |

**Puertos ACL entre contextos**: los declara el consumidor y el adaptador vive en su `infrastructure/`.

| Consumidor | Puerto | Upstream (vía `public-api.ts`) |
|---|---|---|
| trips | `CurrentTravelerReader` (el Viajero entra como primer integrante) | profile |
| trips | `TripDependents` (`copy`/`remove` de lo que cuelga del viaje, dentro de la transacción de `DuplicateTrip`/`DeleteTrip`) | `FeatureTripDependents`: planning (S03), bookings y agenda (arranque de S05); finance en S06 |
| trips | `MemberReferences` (¿tiene el integrante partidas, pagos o aportes? D-16) | `BookingsMemberReferences` sobre `HasMemberBookingsQuery` (arranque de S05); finance en S06 |
| planning | `AgendaRouteWork` (¿hay trabajo ligado a la ruta de agenda? D-43) | `BookingsAgendaRouteWork` sobre `GetBookingSummariesQuery` (bookings) y `GetAgendaSummariesQuery` (agenda) |
| trips | `RouteStopsReader` (paradas de la ruta de agenda para el recorrido de cada persona, C11) | planning (`GetAgendaStopsQuery`, S04, TV1-029) |
| planning | `TripOrigins` (orígenes y residentes, que viven en Trip Management) | trips (`GetTripQuery`, `AddOrigin`, `UpdateOrigin`, `RemoveOrigin`, `SetResidents`, S04, TV1-029) |
| reporting | `TripCatalog` (duplicar y eliminar desde la tarjeta) | trips |
| profile | `LinkedMemberRenamer` (RN-65) | trips |
| planning | `PlanTripReader` (moneda base, personas efectivas y meta, y resumen del viaje para P08; TV1-027, TV1-030 y cierre de S04) | trips (`GetTripQuery`, `headcountOf`, `confirmedMembers`, `registeredMembers`) |
| bookings | `RoutePlanReader` y `BudgetEstimateReader` sobre `GetAgendaRoutePlanQuery`; `PresenceReader` y `MembersReader` (fase 2 de S05) | planning, trips |
| bookings | `LegacyBookingPayloadReader` (puerta, checklist y partidas legacy, B1) | data-portability (`GetPendingTripPayloadQuery`) |
| agenda | `RoutePlanReader`, `PresenceReader` (fase 2 de S05) y `BookingItemsReader` (arranque de S05, cruce por `routeStopRef`) | planning, bookings (`ListScheduleBookingItemsQuery`) |
| agenda | `LegacyAgendaPayloadReader` (entradas y experiencias legacy, B1) | data-portability (`GetPendingTripPayloadQuery`) |
| finance | `ExpenseSource`, `MembersReader`, `GroupsReader` | bookings, trips |
| notifications | `SeenNotificationsStore` (RN-67) | profile |
| reporting, notifications | `TripMetricsSource`, `TripAlertSource` (lectores de proyección) | `TripsMetricsSource` y `TripsAlertSource` sobre `trips` y `planning` (S03); bookings y finance en S05–S06 |
| data-portability | `TripSnapshotStore` / `TripDataGateway` (lee y escribe el snapshot completo de N viajes) | S03: `DexieTripDataGateway` compone `TransactionRunner` con `ListTripsQuery`, `GetTripQuery`, `ImportTrip` y `DeleteTrip` (trips), `GetTripPlanQuery` e `ImportTripPlan` (planning) y `RestoreTravelerProfile` (profile, m9). En la misma transacción escribe el payload pendiente en `legacyPayloads` (B1, opción A) y revoca `MigrationRecord` |
| data-portability | `ProfileGateway` (perfil actual para los respaldos) | profile |

## 5. Integración entre contextos

- **Lecturas**: siempre a través del puerto ACL del consumidor, que nunca importa el dominio de otra feature. `public-api.ts` solo exporta consultas y DTOs.
- **Reacciones**: mediante eventos in-process mínimos (ADR-020):
  - `AgendaRouteChanged` (planning) lleva a booking a invalidar `routeApproved` (RN-24) y a agenda a recalcular.
  - `AgendaRouteRemoved` se trata igual (RN-25).
  - La baja de un integrante (`D-16`) se resuelve marcando `status = baja` dentro de `Trip`, por lo que las referencias históricas se conservan y en V1 no requiere emisión ni manejadores de `MemberRemoved`.

  Los manejadores se ejecutan dentro de la misma transacción local.
- **Cascadas por viaje** (`DeleteTrip`, `DuplicateTrip`): se resuelven con `TripDependents` y `TripScopedDataEraser` sobre el índice `tripId` de todas las tablas. No hacen falta eventos en cadena ni ciclos. `DuplicateTrip` = snapshot + "importar como copia" (ADR-014).

### 5.1 Contratos de S05 (arranque, 28-nov-2026)

El arranque de S05 fija lo que comparten las tres sesiones de la fase 2 (bookings, agenda y fotos). La columna «Hoy» está al día al cierre de S05 (30-nov-2026): todos los stubs tienen ya su implementación real. Los consumidores ya están conectados; la fase 2 solo rellena los **stubs** de su feature, sin cambiar tokens ni firmas. Un stub es una clase de `application` sin dependencias que responde el valor neutro (sin partidas, sin agenda, `false`); la fase 2 le añade sus repositorios en el constructor y en su `*.providers.ts`.

| Contrato | Dueño (archivo) | Consumidor | Hoy | Fase 2 |
|---|---|---|---|---|
| `DomainEventPublisher` + `InProcessEventPublisher` | kernel (`shared/kernel/application/domain-event-publisher.ts`, `shared/infrastructure/in-process-event-publisher.ts`) | planning publica; bookings se suscribe | Real | — |
| `AgendaRouteChanged` (`AGENDA_ROUTE_CHANGED`) | planning (`domain/trip-plan.ts`, exportado en `public-api.ts`) | bookings | `SetAgendaRoute` y `DeleteRoute` lo publican dentro de `TransactionRunner.run`; si un manejador falla, el comando devuelve `PLAN_NOT_PERSISTED` y no se guarda nada | — |
| Suscriptor `subscribeBookingsToAgendaRouteChanged` → `InvalidateRouteApproval` | bookings (`infrastructure/events/`, `application/invalidate-route-approval.use-case.ts`) | — | Real: `WorkspaceInvalidateRouteApproval` pone `routeApproved = false` (D-43), resuelto de forma perezosa | Hecho (PR #47) |
| `AgendaRouteWork` / `HasAgendaRouteWorkQuery` | planning (`application/agenda-route-work.ts`, `infrastructure/acl/bookings-agenda-route-work.ts`) | presentación de planning | Real: responde con las puertas, partidas y entradas de agenda reales | Hecho (PR #47): confirmación en `route-bar`/`planner.store` (D-43, D-21) |
| `GetBookingSummariesQuery` (`BookingSummary`) | bookings (`application/booking-summaries.query.ts`) | notifications (`TripsAlertSource`), planning (`BookingsAgendaRouteWork`) | Real: `WorkspaceBookingSummariesQuery` lee puertas y partidas, también las legacy sin consumir | Hecho (PR #47) |
| `ListScheduleBookingItemsQuery` (`ScheduleBookingItem`) | bookings (`application/schedule-booking-items.query.ts`) | agenda (`BookingsBookingItemsReader` → `BookingItemsReader`) | Real: `WorkspaceScheduleBookingItemsQuery`, partidas con `routeStopRef` y `legacyId` | Hecho (PR #47, #48) |
| `HasMemberBookingsQuery` | bookings (`application/member-booking-references.query.ts`) | trips (`BookingsMemberReferences` → `MemberReferences`, D-16) | Real: `WorkspaceHasMemberBookingsQuery` (pagador o participante, D-16) | Hecho (PR #47) |
| `CopyTripBookings` / `RemoveTripBookings` | bookings (`application/trip-bookings.use-cases.ts`) | trips (`FeatureTripDependents`) | Real: `WorkspaceCopyTripBookings` (copia con el mapa de paradas y devuelve el de partidas) y `RepositoryRemoveTripBookings` | Hecho (PR #47) |
| `GetAgendaSummariesQuery` (`AgendaSummary`) | agenda (`application/agenda-summaries.query.ts`) | planning (`BookingsAgendaRouteWork`) | Real: `CountAgendaSummaries` cuenta entradas y experiencias guardadas (no lee el payload legacy sin consumir: m6 de la segunda opinión, S06) | Hecho (PR #48) |
| `CopyTripAgenda` / `RemoveTripAgenda` | agenda (`application/trip-agenda.use-cases.ts`) | trips (`FeatureTripDependents`) | Real: `CopyTripAgendaWithRepositories` y `RemoveTripAgendaWithRepositories` (con fotos) | Hecho (PR #48) |
| `GetPendingTripPayloadQuery` | data-portability (`application/pending-trip-payload.query.ts`, `public-api.ts`, `pending-payload.providers.ts`) | bookings (`PendingPayloadBookingReader`), agenda (`PendingPayloadAgendaReader`) | Real (solo lectura) | Cada feature consume su parte con su propia marca (la puerta de reservas; el `MigrationRecord` `localStorage#agenda-v1`), sin borrar ni reescribir el payload. El export v6 solo saca del payload lo no consumido (adenda S05 de ADR-005) |
| `ExportTripBookings` / `RestoreTripBookings` (`PortableTripBookings`) | bookings (`application/trip-bookings-portability.ts`, `public-api.ts`) | data-portability (`DexieTripDataGateway`) | Real (`Repository*TripBookings`, validan con los mappers de registro) | Respaldo v6: la puerta restaurada es la marca de «consumido» |
| `ExportTripAgenda` / `RestoreTripAgenda` (`PortableTripAgenda`) | agenda (`application/trip-agenda-portability.ts`, `public-api.ts`) | data-portability (`DexieTripDataGateway`) | Real (`Repository*TripAgenda`) | Respaldo v6: entradas, experiencias (foto como `FileRef`) y el `MigrationRecord` restaurado |
| `GetAgendaRoutePlanQuery` (`AgendaRoutePlan`) | planning (`application/agenda-route-plan.query.ts`, `public-api.ts`) | bookings (`RoutePlanReader`, generar partidas) y agenda (`RoutePlanReader`, calendario) | Real: ruta de agenda con noches, tramos y estimación por persona de cada parada, con las reglas de Presupuesto | Cada feature declara su `RoutePlanReader` con su DTO y su ACL; **no** hace falta tocar planning |
| `FileStorage`, `ImageCompressor` (`IMAGE_PROFILES`: portada 1280×800/0,8, foto 960/0,72) | kernel (`shared/kernel/application/file-storage.ts`, `image-compressor.ts`) | agenda (foto de la experiencia, fotos legacy del payload), trips (portada), finance (recibos, S06) | Real: `IndexedDbFileStorage` (tabla `files`, MIME por magic bytes, límites D-27, error de cuota visible sin borrado) y `CanvasImageCompressor`. Los casos de uso traducen `FileStorageError.code` y `QuotaExceededError` a errores recuperables (`SetTripCover`, `SetExperiencePhoto`). Doble de test: `InMemoryFileStorage` (`shared/kernel/testing`) | Hecho (PR #46; la agenda, en el cierre de S05) |
| `ScheduleItemKey` (`serialize`/`parse`) | agenda (`domain/schedule-item-key.ts`) | tabla `experiences` (`itemKey`) | Real | — |
| Tablas Dexie v5 | `shared/infrastructure/db` (`bookings-tables.ts`, `agenda-tables.ts`, `files-tables.ts`) | repositorios de bookings y agenda, `IndexedDbFileStorage` | Creadas y vacías; `files` ya se borra con el viaje (`DexieTripScopedDataEraser`) | Mappers y repositorios |

Orden de las cascadas: `copy` = plan → reservas (con el mapa de paradas) → agenda (con los mapas de paradas y partidas); `remove` = agenda → reservas → plan. Los adjuntos (`files`) los borra `TripScopedDataEraser` por `tripId`.

Composición: `SHELL_FEATURE_PROVIDERS` (`core/shell/shell.routes.ts`) añade `provideBookingsFeature()`, `provideAgendaFeature()` y `providePendingTripPayloads()`. Las fases `reservas` y `agenda` de `core/trip-workspace/trip-workspace.routes.ts` cargan `BOOKINGS_ROUTES` y `AGENDA_ROUTES`. Entre bookings y planning (y entre agenda y bookings) hay dependencias en los dos sentidos **entre features**, pero no entre archivos: cada lado importa solo la `public-api.ts` del otro desde su `infrastructure`, y DR-09 (sin ciclos) lo comprueba en CI.

### 5.2 Contratos de S06 (arranque, 30-nov-2026)

Mismo patrón que §5.1: la fase 2 rellena los stubs de su feature sin cambiar tokens ni firmas. Reparto de archivos en `docs/agent-work/S06-arranque.md`.

| Contrato | Dueño (archivo) | Consumidor | Hoy | Fase 2 |
|---|---|---|---|---|
| `ListTripExpensesQuery` (`TripExpenses`, `TripExpense`) | bookings (`application/trip-expenses.query.ts`, `public-api.ts`) | finance (`BookingsExpenseSource` → `ExpenseSource`) | Real: `WorkspaceListTripExpensesQuery` reutiliza `isActualExpense` (D-14), `resolveParticipants` (D-16/D-18) y `headcount` (D-01). Incluye las partidas legacy sin consumir. Sin `code` ni `url` | — (C3: sin `ExpenseRepository`) |
| `ExpenseSource` (`Expense`, `TripExpenseSet`) | finance (`application/expense-source.ts`, `domain/expense.ts`, `infrastructure/acl/bookings-expense-source.ts`) | casos de uso de Balance | Real (solo traduce) | finance-saldos |
| `ExchangeRateProvider.forTrip` (`AppliedExchangeRate`) | kernel (`shared/kernel/application/exchange-rate-provider.ts`, `domain/exchange-rates.ts`) | finance; bookings cuando guarde la tasa (D-48) | `FixedExchangeRateProvider` (`shared/infrastructure`): siempre `legacy-2026-11`, compuesto en `finance.providers.ts` | finance-saldos: adaptador Dexie sobre `tripExchangeRates` con la fija de respaldo |
| `LegacyFinancePayloadReader` (`LegacyFinancePayload`) | finance (`application/legacy-finance-payload-reader.ts`, `infrastructure/acl/pending-payload-finance-reader.ts`) | consumo de pagos (finance-saldos), fondo y subgrupos (finance-fondo) | Real (solo lectura de `GetPendingTripPayloadQuery`) | Cada sesión consume su parte con su `MigrationRecord` (`localStorage#finance-payments-v1`, `localStorage#finance-fund-v1`), sin borrar ni reescribir el payload |
| `HasMemberFinanceReferencesQuery` (D-16) | finance (`application/trip-finance.contracts.ts`, `public-api.ts`) | trips (`MemberReferences`) | Stub `false`. **Sin conectar todavía** en trips | finance-saldos (pagos) y finance-fondo (aportes); la conexión en trips va tras fusionar «S06 deudas de datos» |
| `CopyTripFinance` | finance (ídem) | trips (`TripDependents`, `DuplicateTrip`) | Stub sin efecto. **Sin conectar todavía** en trips | Ídem, en `feature-trip-dependents.ts`. El borrado no necesita contrato: `DexieTripScopedDataEraser` ya borra `payments`, `commonFunds` y `tripExchangeRates` por `tripId` |
| `GetFinanceSummariesQuery` (`FinanceSummary`) | finance (ídem) | reporting (`TripsMetricsSource` → `TripMetrics.actualSpentEurCents`) | Stub a 0. Conectado | finance-saldos |
| `ReportTripReader`, `ReportRouteReader` (D-49), `MapImageRenderer`, `TripReportRenderer`, `GetTripReportQuery` (`TripReportModel`) | reporting (`application/report-ports.ts`, `trip-report-model.ts`, `get-trip-report.query.ts`) | página `imprimir/viajes/:tripId`, descarga .doc/.html | Nulos (`infrastructure/null/null-report-adapters.ts`); `GetTripReportQuery` real (solo orquesta) | reporting |
| Tablas Dexie v6 | `shared/infrastructure/db/finance-tables.ts` (`payments`, `commonFunds`, `tripExchangeRates`) | repositorios de finance | Creadas y vacías; se borran con el viaje | Mappers y repositorios |

`TripAlertSource` no se amplía: el legacy no avisa de pagos, aportes ni saldos (`buildNotifications`, L14540-14564).

## 6. Composición DI

- `features/<f>/<f>.providers.ts` exporta `provide<F>Feature(): EnvironmentProviders`, que hace dos cosas: enlaza los puertos con sus adaptadores (`{ provide: TripRepository, useClass: DexieTripRepository }`) y registra los casos de uso como `useFactory` con `deps` explícitos.
- `app.config.ts` agrega `provideSharedInfrastructure()` y lo que se necesita antes del primer pintado (profile: guard `requireTraveler` y tema). Las features del shell (trips, planning, reporting, notifications y las de S04–S06) se componen en el `providers` de la ruta diferida `core/shell/shell.routes.ts` (`loadChildren` con `import()`), para no entrar en el bundle inicial (ADR-023, segunda opinión S03 M1). La raíz importa de profile solo `profile.routes.ts` y `profile.providers.ts`: el barril `ui.ts` arrastraba componentes del shell al bundle inicial.
- **Modales enlazables:** el shell tiene un outlet con nombre `modal`. Una feature declara sus modales como rutas con `outlet: 'modal'` (M02: `nuevo-viaje`, `editar-viaje/:tripId`) y otras features los abren por URL (`['/', { outlets: { modal: [...] } }]`) sin importar su código. Abrir o cerrar el outlet no mueve el foco al título: el diálogo lo devuelve a quien lo abrió (O5).
- Las suscripciones a eventos se registran en la composición de la feature consumidora (`provideEnvironmentInitializer`).
- Prohibido: service locator, `inject()` dentro de domain o application, y proveedores de adaptadores fuera de los archivos `*.providers.ts`.
- Tests: cada caso de uso se instancia con dobles en memoria (`InMemoryTripRepository`, `FixedClock`, `SequentialIdGenerator`), que viven en `testing/` de cada feature.

## 7. Persistencia y transacciones (Dexie)

- Esquema `TravelerDb` en `shared/infrastructure` (único dueño, ADR-009): `trips`, `tripPlans`, `bookingItems` (índices `tripId` y `[tripId+sourceKey]` no único, RN-40), `bookingGates` (clave `tripId`), `agendaEntries` (índices `tripId` y `[tripId+date]`), `experiences` (clave `[tripId+itemKey]`), `payments`, `funds`, `profile`, `files` (índice `tripId`), `activity`, `backups`, `migrations`, `legacyPayloads` (S03, clave `tripId`), `meta`. Versiones: v1 `profile`; v2 `trips`, `tripPlans`, `backups`, `migrations`, `legacyPayloads`; v3 `meta`; v4 `activity`; **v5 (arranque de S05)** `bookingGates`, `bookingItems`, `agendaEntries`, `experiences` y `files`. `payments` y `funds` llegan en S06.
- Cada repositorio mapea registro ↔ entidad mediante un mapper propio. Los registros llevan `schemaVersion` y `version`; las actualizaciones de esquema van en `db.version(n).upgrade()` con tests.
- `TransactionRunner.run(fn)` envuelve `db.transaction('rw', db.tables, fn)`: todas las tablas, y las transacciones anidadas reutilizan la exterior.
- Control optimista (O2): `save` exige que lo guardado tenga `meta.version − 1` (o que no exista si es 1). Si no, lanza `ConcurrencyConflictError`, que el caso de uso traduce a un error estable (`TRIP_CHANGED_ELSEWHERE`). Nunca last-write-wins. `RootRecordMeta` (registro) extiende `EntityMetadata` del kernel y solo añade `schemaVersion` y `legacyId`.
- Regla: dentro de la transacción **no se espera IO ajeno a Dexie** (red, canvas, FileReader). Comprimir o geocodificar se hace antes de abrirla.
- Casos de uso multiraíz admitidos en V1: `ConvertStopToOrigin` (TripPlan + Trip), `SetAgendaRoute` (TripPlan + BookingGate vía evento), `ApplyImport`, `RestoreBackup`, `EraseAllData`, `DeleteTrip` y `DuplicateTrip`. `MigrateLegacyStorage` ya no es un caso de uso activo (D-30). Quedan inventariados para V2.x.
- Los componentes no conocen Dexie ni las tablas (lint y regla de dependencias).

### 7.1 Convenciones sincronizables sin sync (TVA-006)

Aplican ADR-019 sin cambiarlo. El código está en `shared/kernel/domain` (`ids.ts`, `entity-metadata.ts`).

| Convención | Regla en V1 |
|---|---|
| IDs | UUID con marca de tipo: `TripId`, `MemberId`, `OriginId`, `GroupId`, `RouteId`, `StopId`, `BookingItemId`, `AgendaEntryId`, `FileId` y `TravelerProfileId`. Viven en el kernel porque cruzan contextos (`TripPlan.tripId`, `Member.itinerary.joinStopId`). Los genera `IdGenerator`; `parseId` rechaza los ids legacy |
| `LegacyId` | Id original (`trip_…`, `trv_…`, `stop_…`, `vjr_…`) guardado como campo opcional `legacyId`. Solo traza la migración y el `idMap`; nunca es clave ni referencia |
| Metadatos | Cada raíz lleva `meta: EntityMetadata` = `createdAt` y `updatedAt` (`Instant` de `Clock`) y `version` entera ≥ 1. `newMetadata(at)` al crear; `touch(meta, at)` sube `version` en 1 y actualiza `updatedAt`. Los comandos del dominio **no** tocan `meta`: el caso de uso llama a `touch` una vez por transacción antes de guardar. `schemaVersion` es del registro Dexie, no del dominio |
| Tombstones | **No** en V1: cambiarían la semántica local (todas las consultas tendrían que filtrarlos). Los borrados son físicos. La baja de un integrante (`status: 'inactive'`, D-16) es un estado de negocio, no un tombstone |
| Forma de comando | Los IDs se deciden antes de escribir y llegan al dominio como parámetros (también los `StopId` nuevos al duplicar una ruta, C7), para envolver los casos de uso en operaciones idempotentes en V2.x |

## 8. Flujos clave

### 8.1 Datos de la versión anterior: migración manual (ADR-005, D-30)

No hay migración automática al arrancar: la versión actual tiene 2 o 3 usuarios reales y el PO gestiona su paso a V1.

1. `GetLegacyDataStatusQuery` comprueba con `LegacyStorageReader` (solo lectura) si existen `serbaros_tracker_multitrip_v4`, `geotracker_saved_map_v3/v2` o `serbaros_traveler_profile_v1`, y con `LegacyNoticeState` (tabla `meta`) si el aviso ya se cerró.
2. Si hay datos y el aviso no se cerró, `LegacyDataNoticeComponent` (raíz, `@defer`) muestra «Hemos encontrado datos de la versión anterior» con dos opciones:
   - **«Exportar mis datos»** → `ExportLegacyData`: tras el aviso de PII (ADR-007), descarga el volcado `serbaros-traveler-legacy-dump` v1 con las claves **tal cual**. Solo debe enviarse a Serbaros.
   - **«Empezar de cero»** → `DismissLegacyNotice`: confirmación D-21; cierra el aviso para siempre y V1 empieza vacío.
3. Mientras existan claves legacy, `/respaldo` mantiene «Exportar datos de la versión anterior». `ExportLegacyData` anota la descarga en `LegacyNoticeState` (tabla `meta`).
4. **Carga:** el PO importa el volcado con el flujo de §8.2. `LegacyFormatReader` (ACL, `data-portability/infrastructure/legacy-format`) lo lee con la prioridad del legacy (v4 > v3/v2; un v4 ilegible pasa a v3/v2 con el aviso `LEGACY_V4_UNREADABLE` y, si no hay v3/v2, la importación se rechaza con `IMPORT_LEGACY_V4_UNREADABLE`), valida el esquema y aplica los mismos defaults que `normalizeTripObject` y `migrateV30Origins` (RN-21).
5. `ApplyImport` asigna UUID nuevos (con `legacyId` e `idMap` en la traza), ajusta con `conform` y escribe `Trip`, `TripPlan` y el payload pendiente en una sola transacción. Los avisos se muestran en la vista previa y al terminar.
6. Las claves legacy **no se escriben** en ningún paso y **nunca se borran automáticamente**. D-37 permite borrarlas solo a petición del Viajero:
   - `EraseLegacyStorage` exige que se haya descargado antes el volcado (paso 3) y una confirmación explícita (D-21);
   - borra únicamente `serbaros_tracker_multitrip_v4` y `geotracker_saved_map_v3/v2` con `LegacyStorageEraser`, y cierra el aviso;
   - el tema y el perfil legacy se conservan;
   - «Borrar todos los datos» (D-26) vacía también la tabla `meta`, así que tras usarlo hay que volver a exportar antes de poder borrar las claves legacy.

### 8.2 Importación de un respaldo (ADR-014)

`FilePicker` → límite de tamaño → `LegacyFormatReader` o lector de formato nativo v5 → `PreviewImport` (detección de conflictos por `id`/`legacyId`; el título solo sirve como pista) → el usuario elige estrategia → `BackupStore` guarda un snapshot automático → `ApplyImport` en transacción → `RestoreBackup` disponible.

### 8.3 Geocodificación (ADR-015)

`SearchPlacesQuery` → `CompositeGeocoder`:

1. Primero se filtra `PopularCitiesGeocoder` localmente al escribir.
2. Al pulsar **Buscar** o Enter, se consulta `NominatimGeocoder`, que tiene: una cola de 1 petición/s, `AbortController`, comprobación de `res.ok`, caché por consulta normalizada (hoy, 50 búsquedas en memoria; la caché en IndexedDB con TTL y `/config/features.json` pasan a S07), timeout y un mapeo a `PlaceCandidate`.
3. El puerto expone `attribution` y la presentación la muestra.

El dominio solo recibe `PlaceCandidate` → `Stop`.

### 8.4 Mapa (ADR-004, D-10)

- `WorldMapComponent` (`planning/presentation/map/`) es el host. Depende del puerto `WorldMapRenderer` (interfaz TS), que recibe un `MapViewModel` inmutable (países y colores, paradas, orígenes, tramos con medio y estado conectado, proyección, tema y viewport) y emite intenciones (`countryClicked`, `stopClicked`, `viewportChanged`). El componente las traduce a casos de uso.
- Adaptador V1: `D3WorldMapRenderer` (`d3-geo`, `d3-selection`, `d3-zoom`, `d3-drag`, `topojson-client`; solo su subárbol `<svg>`), cumpliendo la batería de tests de contrato. El puerto permite añadir en el futuro otro adaptador (por ejemplo, MapLibre para mapas de calle) con su propio ADR.
- El teardown se hace con `DestroyRef`: listeners, `ResizeObserver`, transiciones y zoom.
- La distancia de los tramos (RN-27, RN-29) se calcula en el **dominio** con Haversine propio, no con el motor.
- Como alternativa accesible, se mantiene la lista lateral de países.

### 8.5 Informes y PNG

- `GetTripReportQuery` construye un `TripReportModel` (DTO puro, `reporting/application/trip-report-model.ts`) a partir de los lectores `ReportTripReader` (cabecera e integrantes sin PII) y `ReportRouteReader`, más la portada (`TripCoverSource`) y el PNG del mapa (`MapImageRenderer`). **La ruta es siempre la de agenda (D-49)**, la de Reservas, Agenda y Balance; el legacy usaba la ruta en edición. El contenido es el del legacy (estimación, itinerario, integrantes, países, mapa), sin gasto real.
- Formatos (D-49): Word como .doc HTML (paridad, `application/msword`) y HTML, generados por `TripReportRenderer`; el PDF es la impresión del navegador de la página `imprimir/viajes/:tripId`. Sin DOCX real.
- Estado (S06, `TV1-037`): hecho. `TripExportMenuComponent` en `trip-workspace`, `ExportTripReport`, `PlanningReportPlanReader` (`GetReportPlanQuery`, D-49), `TripsReportTripReader`, `SafeHtmlReportRenderer` y `D3MapImageRenderer` (en diferido vía `LazyTripReportRenderer` y `LazyMapImageRenderer`), y `TripReportPrintPage` (`imprimir/viajes/:tripId`). Finanzas: `FinanceReportFinanceSource` sobre `GetFinanceSummariesQuery` (consulta real de Balance, TV1-035), conectado tras fusionar `finance-saldos` por petición del coordinador; amplía el contenido legacy (D-49 no lo incluía) y la sección solo sale si hay gasto real o pagos. Nombres de archivo `serbaros-traveler-{informe,mapa}-AAAA-MM-DD` con fecha local.
- `SafeHtmlReportRenderer` usa un builder que escapa siempre y solo acepta imágenes `blob:` o `data:image` generadas internamente.
- La impresión va por una ruta Angular `imprimir/viajes/:tripId` (antes `/print/trip/:id`; se usa la convención de rutas en español de la app) con CSS de impresión, sin `window.open` + `document.write`.
- `MapImageRenderer` genera el PNG a partir del `MapViewModel` mediante `SvgToPngRenderer` (D3), incrustando los iconos como `<path>` (corrige los glyphs de Font Awesome) y usando el fondo del tema.

## 9. Reglas de dependencia verificables en CI

Herramientas: **dependency-cruiser** (reglas y ciclos) más reglas de **ESLint** (`no-restricted-imports`, `no-restricted-globals`, `no-restricted-syntax`). Implementadas en S01 (TVA-004) y endurecidas en S02 tras la segunda opinión de S01 (`docs/second-reviews/S01/`).

**Autoprueba:** `npm run arch:selftest` ejecuta las dos herramientas sobre `tools/arch-selftest/fixtures/`, con infracciones sembradas, y exige exactamente las de `expected.json`. Si una regla se rompe o se abre un hueco, la CI falla. Al añadir o cambiar una regla, añade su fixture.

| ID | Regla |
|---|---|
| DR-01 | `features/*/domain/**` solo importa su `domain` y `shared/kernel/domain`. `shared/kernel/domain` solo importa `shared/kernel/domain` (DR-01b). Los `*.spec.ts` pueden usar los dobles de `testing/`. |
| DR-02 | `domain` y `application` no importan `@angular/*`, `rxjs`, `dexie`, `d3*`, `topojson*`, `maplibre-gl`, `ng-mapcn`, el paquete o alias de Zard, `zod` ni `legacy/**`. Además, solo pueden importar los paquetes npm o módulos de Node de la lista blanca `NUCLEO_NPM_PERMITIDO`, vacía en S02 (DR-02b). Añadir uno exige un ADR. |
| DR-03 | `domain` y `application` no usan los globales `window`, `document`, `localStorage`, `sessionStorage`, `indexedDB`, `fetch`, `crypto`, `navigator`, `performance`, `setTimeout` ni `setInterval`, ni `Date.now`, `new Date()`, `Date()` o `Math.random` (el tiempo viene de `Clock` y los IDs de `IdGenerator`). |
| DR-04 | `application` no importa `infrastructure` ni `presentation`. |
| DR-05 | `presentation` no importa `infrastructure` ni `dexie`. |
| DR-06 | `infrastructure` no importa `presentation`. |
| DR-07 | Entre features solo se importa `features/<x>/public-api.ts`, y solo desde `infrastructure` o `*.providers.ts`. |
| DR-08 | `shared/**` no importa `features/**`. `shared/kernel` no importa Angular ni Dexie. |
| DR-09 | Sin ciclos (`no-circular`), ni entre features ni dentro de una feature. El código copiado de Zard queda fuera: es de terceros y `alert-dialog` trae un ciclo interno (S02). |
| DR-10 | Las referencias a adaptadores (`Dexie*`, `Nominatim*`, `Browser*`, `Canvas*`) solo están permitidas en `infrastructure/**` y en `*.providers.ts`. |
| DR-11 | Las librerías del motor de mapa (`d3*`, `topojson*`, y preventivamente `maplibre-gl`, `ng-mapcn` prohibidas en V1 salvo nuevo ADR) solo se permiten en `features/planning/presentation/map/**` y `features/reporting/infrastructure/map-image/**`. Desde S04 tiene fixtures en la autoprueba, y el `exclude` de dependency-cruiser está anclado (`^dist/`) para no ocultar los paquetes que publican en su `dist/`. |
| DR-12 | Están prohibidos `innerHTML`, `outerHTML` (también con acceso computado, `el['innerHTML']`, con `Object.assign` y con `setProperty`/`setAttribute`, igual que `srcdoc`), `insertAdjacentHTML`, `document.write`, `bypassSecurityTrust*` y, en plantillas, `[innerHTML]`, `[outerHTML]` y `srcdoc`, sin distinguir mayúsculas (Angular remapea `[innerHtml]`). Excepción: lista blanca con justificación. Excepción vigente (S02): la plantilla de `alert-dialog-container` de Zard, porque el servicio y el contenedor que la usan están prohibidos: dependency-cruiser los vigila por ruta (DR-12b) y ESLint por nombre en el barril, con cualquier ruta de import y las confirmaciones van por `tr-confirm-dialog` (D-21). **S03:** lo mismo con `dialog` (`dialog-container` y `ZardDialogService`): los modales usan solo `<z-dialog>` declarativo (`ZardDialogImports`). |
| DR-13 | `localStorage` solo en `profile/infrastructure/theme` y `data-portability/infrastructure/legacy-storage`; `indexedDB` solo en `shared/infrastructure`; `sessionStorage` en ningún sitio. ESLint libera cada global solo en su carpeta. **Dexie (DR-13b, decidido en S02, segunda opinión S01 M3):** el esquema `TravelerDb` vive en `shared/infrastructure/db/` y es el único sitio que declara tablas; los repositorios de cada feature viven en `features/<x>/infrastructure/dexie/` y reciben `TravelerDb` por DI. Dexie no se importa en ningún otro sitio. |
| DR-14 | La CI verifica `legacy/SHA256SUMS`. |
| DR-15 | El shell (`core/**` y `src/app/*.ts`) solo importa de cada feature `public-api.ts`, `ui.ts`, `<x>.providers.ts` y `<x>.routes.ts` (DR-15a). `ui.ts` solo reexporta componentes y su estado o guards de UI de su propia `presentation` (DR-15b). El shell no importa Dexie (DR-15c). |
| DR-16 | En los componentes propios, una plantilla en línea de más de 30 líneas no vacías o unos estilos de más de 20 van en su propio archivo: `templateUrl` (`<nombre>.html`) y `styleUrl` (`<nombre>.css`) junto al `.ts`. Los componentes pequeños pueden seguir en línea, y las dos formas conviven. Quedan fuera el código copiado de Zard, que se actualiza con la CLI, y los componentes de prueba de los `*.spec.ts`. Los `.html` externos pasan DR-12 y las reglas de accesibilidad igual que las plantillas en línea. ESLint lo comprueba con `traveler/inline-template-size`. |
| testing | Los dobles de `testing/` solo se importan desde `*.spec.ts` u otros archivos de `testing/`. |

## 10. Estrategia de pruebas por capa

| Capa | Pruebas | Notas |
|---|---|---|
| domain | Unitarias puras, más **caracterización** de RN-33–37, RN-41, RN-53–62 y RN-47 con fixtures aprobados | Sin TestBed ni IndexedDB |
| application | Unitarias con dobles en memoria | Incluyen eventos y `TransactionRunner` falso |
| infrastructure | Contrato por puerto (la misma batería contra el doble en memoria y contra Dexie con `fake-indexeddb`). ACL legacy con round-trip. Nominatim con HTTP simulado (cola de 1/s, abort, `!ok`) | Fixtures sintéticos sin PII |
| presentation | TestBed y tests de componente; tests de contrato de `WorldMapRenderer`; teardown del mapa verificado | — |
| e2e | Playwright: migración desde LocalStorage sembrado, import/restore, offline | — |
| arquitectura | dependency-cruiser (`.dependency-cruiser.cjs`) + ESLint (`eslint.config.js`) en CI | DR-01, 02, 04–11, 15 y `testing` en dependency-cruiser; DR-03, 12, 13 y 16 en ESLint; DR-14 en el job de guardarraíles; `npm run arch:selftest` prueba las reglas con infracciones sembradas. Plantilla: `feature-template.md` |

## 11. Errores y logging

- Los errores esperados son `Result<T, DomainError>` con códigos estables (por ejemplo `TRIP_END_BEFORE_START`) que la presentación traduce a mensajes.
- Las excepciones quedan para defectos de programación.
- `Logger` (core) no registra el payload de las entidades. Solo registra IDs, códigos y recuentos.
- Los errores de cuota de IndexedDB (`QuotaExceededError`) se muestran siempre al usuario con opciones (exportar o liberar adjuntos). **Nunca** se borra nada automáticamente.
