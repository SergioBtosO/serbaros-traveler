# Segunda opinión de S04 · Planificador, geografía y rutas (PR #29 a #39)

- **Fecha:** 2026-11-28
- **Rol:** `second-reviewer` (modo solo lectura)
- **Estado del repositorio auditado:** rama `main` en `99c1588` (`Merge #39: TV1-030 (2/2) meta de presupuesto, total del grupo, conversión de la meta (D-33) y estimados del dashboard`).

---

## 1. Alcance y artefactos revisados, por PR

Revisión de lo fusionado en `main` tras la revisión parcial de PR #27 y #28 (`f36e8ed`):

- **PR #29 (`aec850d`) · Correcciones de la segunda opinión parcial (`M1`, `m1–m3`):**
  - `M1`: `profile/profile.providers.ts`, `profile/presentation/profile.store.ts:48-52`, `profile.store.spec.ts:55-58`.
  - `m1` y `m2`: `planning/presentation/map/d3-world-map-renderer.ts:209-224,484,515-533`, `d3-world-map-renderer.spec.ts:79-133`.
  - `m3`: `docs/architecture/hexagonal-architecture.md:70`, `docs/architecture/decisions/ADR-023-presupuesto-bundle-inicial.md:46-48`, `docs/analysis/04-dependencias-licencias.md`.
- **PR #30 (`0994811`) · E2E de pellizco (`S8`) y memoria en 20 ciclos (`S10`):**
  - `app/e2e/planner.spec.ts:427-564`.
- **PR #31 (`11fad93`) y PR #32 (`5c43a5e`) · `TV1-027` (países, ciudades, Nominatim, paradas y pines):**
  - Dominio y aplicación: `planning/domain/{country-names-es.ts,painted-country.ts,stop.ts,trip-plan.ts}`, `planning/application/{search-places.query.ts,route-stop.use-cases.ts,trip-plan.use-cases.ts}`.
  - Infraestructura: `planning/infrastructure/geocoding/{composite-geocoder.ts,nominatim-geocoder.ts,popular-cities-geocoder.ts,popular-cities.ts}`, `geocoding.spec.ts`.
  - Presentación: `planning/presentation/{planner.page.*,planner.store.ts,country-categories.ts,map-stops.ts}`, `countries/{brush-palette,country-list}.component.*`, `stops/route-stops.component.*`, `map/{locate-country.ts,world-map.component.*,d3-world-map-renderer.ts,map-view-model.ts}`.
  - E2E y docs: `app/e2e/planner.spec.ts`, `ADR-015`, `ADR-023`.
- **PR #33 (`472bc98`) y PR #34 (`4fa0a40`) · `TV1-028` (hasta 3 rutas, C2, transporte por tramo, tramos cortados, líneas de ruta):**
  - Dominio y aplicación: `planning/domain/{route.ts,route-metrics.ts,plan-settings.ts,trip-plan.ts}`, `planning/application/{route.use-cases.ts,update-route-style.use-case.ts,route-stop.use-cases.ts}`.
  - Presentación: `planning/presentation/{transport-modes.ts,planner.store.ts}`, `stops/{route-bar,route-stops,route-style}.component.*`, `map/route-geometry.ts`.
  - E2E y docs: `app/e2e/planner.spec.ts`, `ADR-023`.
- **PR #35 (`7359c22`), PR #36 (`a6b5b23`) y PR #37 (`1f9e70b`) · `TV1-029` (Integrantes, orígenes, M08, convertir parada, C11, Grupos y presencia):**
  - Dominio, aplicación y ACL: `trips/domain/{member.ts,trip.ts,traveler-span.ts}`, `trips/application/{member.use-cases.ts,origin.use-cases.ts,group.use-cases.ts}`, `trips/infrastructure/acl/planning-route-stops-reader.ts`, `trips/public-api.ts`, `planning/application/{trip-origins.ts,convert-stop-to-origin.use-case.ts}`, `planning/infrastructure/acl/trips-trip-origins.ts`.
  - Rutas y presentación: `core/trip-workspace/{planner-layout.component.ts,trip-workspace.routes.ts}`, `trips/trips.routes.ts`, `trips/presentation/members/*`, `trips/presentation/groups/*`, `planning/presentation/stops/{origins-card.component.*,origin-dialog.component.*}`.
  - E2E: `app/e2e/{members.spec.ts,origins.spec.ts,groups.spec.ts}`.
- **PR #38 (`7353e92`) y PR #39 (`99c1588`) · `TV1-030` (Presupuesto por persona, P13, Money/tasas `legacy-2026-11`, meta/total con `HeadcountPolicy`, D-33, dashboard):**
  - Kernel y planning: `shared/kernel/domain/{money.ts,exchange-rates.ts,money-format.ts}`, `planning/domain/{budget-estimate.ts,budget-goal.ts}`, `planning/application/{budget.use-cases.ts,trip-plan.use-cases.ts,plan-trip-reader.ts}`, `planning/infrastructure/rates/{legacy-rate-tables.ts,static-rate-catalog.ts,budget-fixtures.spec.ts}`, `planning/infrastructure/acl/trips-plan-trip-reader.ts`, `planning/presentation/budget/*`.
  - Trips y reporting: `trips/domain/{headcount-policy.ts,trip.ts}`, `trips/domain/headcount-policy.spec.ts`, `reporting/infrastructure/trips-metrics-source.ts`, `reporting/presentation/{home.page.html,trip-card.component.html,trip-format.ts}`.
  - E2E y docs: `app/e2e/budget.spec.ts`, `docs/functional-specification/parity-matrix.md`.

---

## 2. Checklist de verificación por historia, DoD de S04 y verificación arquitectónica

### 2.1 Historias de S04

| Historia | Estado | Evidencia verificada |
|---|---|---|
| `TV1-025` / `TV1-026` · Mapa D3 encapsulado, proyecciones, zoom, giro, S8/S10, fixes PR #29 | **Verificado con observación** | `d3-world-map-renderer.ts:209-224,484,515-533` (`resetView` con tween de rotación y `refresh(redrawPaths)`), `d3-world-map-renderer.spec.ts:79-133`; `e2e/planner.spec.ts:448-564` (`S8` pellizco CDP en móvil y `S10` 20 ciclos con crecimiento de heap ≤ 5 % y mismos `SVGSVGElement`/`SVGPathElement`/listeners). **Observación:** queda fuera la prueba manual `S8` en dispositivo táctil físico por el PO (`ADR-004`). |
| `TV1-027` · Países por categoría, tooltip, catálogo ES, lista rápida, Nominatim, paradas y pines | **Verificado con observación** | `painted-country.ts`, `country-names-es.ts`, `brush-palette.component.html`, `country-list.component.html`, `world-map.component.{ts,html}`, `locate-country.ts:18-31` (ES → EN → `geoContains`), `popular-cities-geocoder.ts`, `nominatim-geocoder.ts:60-123`, `route-stops.component.html:74-158`, `map-stops.ts`, `e2e/planner.spec.ts:171-293`. **Observación:** ver `[m1]`, `[m2]` y `[m3]` (`P08`, `M01`/`ClearMap` y toque de pin para centrar en `P14`). |
| `TV1-028` · Hasta 3 rutas, `editingRouteId`/`agendaRouteId` (C2), transporte por tramo, tramos cortados, «Ver ruta» y «Ajustar línea» | **Verificado** | `route.ts:9` (`MAX_ROUTES = 3`), `trip-plan.ts:226-244` (`AgendaRouteChanged` al cambiar o borrar ruta de agenda), `route.use-cases.ts`, `route-stop.use-cases.ts:129-141` (`SetLegConnection`), `update-route-style.use-case.ts`, `route-bar.component.*`, `route-stops.component.html:166-220`, `route-style.component.*`, `route-geometry.ts`, `e2e/planner.spec.ts:294-424`. Sin usos de «ruta activa» ni `activeRoute` en `planning` ni en UI. |
| `TV1-029` · Integrantes (P11), `PersonalData`, `D-32`, orígenes, M08, convertir parada, C11, Grupos (P12) y presencia por ruta | **Verificado con observación** | `planner-layout.component.ts:35-40`, `trips.routes.ts`, `trips/domain/{member.ts,trip.ts,traveler-span.ts}`, `trips/application/{member,origin,group}.use-cases.ts`, `members/*`, `groups/*`, `convert-stop-to-origin.use-case.ts`, `trips-trip-origins.ts`, `origin-dialog.component.*`, `origins-card.component.html`, `e2e/{members,origins,groups}.spec.ts`. **Observación:** ver `[M1]` (enlaces obsoletos `?seccion=` en tarjetas y notificaciones) y `[m4]` (respaldo sobre `editingRoute` en `mapOrigins`). |
| `TV1-030` · Presupuesto por persona, subpestaña P13, `Money`/tasas `legacy-2026-11`, meta/total grupo (`HeadcountPolicy`), D-33 y dashboard | **Verificado con observación** | `money.ts`, `exchange-rates.ts`, `money-format.ts`, `budget-estimate.ts:94-162`, `budget-goal.ts:38-68`, `legacy-rate-tables.ts:17` (`legacy-2026-11`), `static-rate-catalog.ts`, `budget.use-cases.ts:50-100`, `trip-plan.use-cases.ts:99-123` (`GetPlanSummariesQuery`), `headcount-policy.ts:26-37`, `trip.ts:120-149` (`D-33`), `trips-metrics-source.ts:18-45`, `budget.page.*`, `e2e/budget.spec.ts:26-173`. **Comprobado en fixtures:** `budget-fixtures.spec.ts:1,36-44,82-202` y `headcount-policy.spec.ts:1,28-33` importan `docs/testing/casos-financieros-S00.json` y leen de `v1Expected`/`input` los importes esperados de `PRE-01` a `PRE-04` y `PER-01` (observación mínima `[m4c]` sobre `PRE-02`). |

### 2.2 Definition of Done de S04

| Criterio DoD | Estado | Evidencia verificada |
|---|---|---|
| El mapa desmonta sin fugas | **Verificado** | `D3WorldMapRenderer.destroy()` + `WorldMapComponent` (`OnDestroy`) validados por `e2e/planner.spec.ts:153-170` (desktop y móvil) y `S10` (`planner.spec.ts:523-564`, 20 ciclos tras 10 de calentamiento: heap ≤ 5 %, `SVGSVGElement`/`SVGPathElement` y `DOMDebugger.getEventListeners` sin crecimiento). |
| Rutas y selección consistentes | **Verificado con observación** | `editingRouteId` y `agendaRouteId` con invariantes en `trip-plan.ts`; `BudgetPage` (`budget.page.ts:103-106`) refresca contexto al cerrar modales vía `NavigationEnd`; en `OriginDialogComponent` (`origin-dialog.component.ts:48-50`) las listas muestran `agendaStops()` (`C11`) mientras `PlannerStore.mapOrigins` (`planner.store.ts:147-153`) conecta casas en `editingRoute` (`stops[0]` si la parada no existe en la ruta editada). Enlaces externos con `?seccion=` desalineados (`[M1]`). |
| El presupuesto coincide con los fixtures | **Verificado** | `budget-fixtures.spec.ts` (`PRE-01`..`PRE-04`, `PER-01`) y `headcount-policy.spec.ts` (`PER-01`) leen `docs/testing/casos-financieros-S00.json` y pasan dentro de `npm run test:ci` (552/552); `npm run check:cases` en verde (18 casos). |
| La atribución de OSM es visible | **Verificado con observación** | `route-stops.component.html:145-156` muestra `Datos de © colaboradores de OpenStreetMap` (`rel="noopener noreferrer"`) cuando `search.scope === 'world'` (con o sin resultados), y `74-77` muestra el aviso de envío a OSM antes de pulsar «Buscar». No se muestra en estado `error` ni de forma permanente sobre el mapa (coherente con `ADR-015:25`, al no usar capas/teselas de OSM en el mapa D3). |

### 2.3 Verificación arquitectónica punto por punto

| Requisito arquitectónico | Estado | Evidencia verificada |
|---|---|---|
| `domain` no importa Angular, Zard, DOM, Dexie, HTTP ni SDKs | **Verificado** | `npm run arch` (`0` infracciones sobre 524 módulos y 2473 dependencias) y revisión de `planning/domain/*`, `trips/domain/*`, `shared/kernel/domain/*`. `trips/domain/trip.ts:4,136` importa `convertMoney`/`LEGACY_2026_11` desde `@/shared/kernel/domain/exchange-rates` (TS puro, permitido por DR-01 y `ADR-018:26`). |
| `presentation` no persiste ni contiene reglas de negocio | **Verificado** | `PlannerStore`, `BudgetStore`, `MembersStore`, `GroupsStore` y diálogos invocan casos de uso/consultas de `application`; `eslint.config.js` restringe acceso directo a almacenamiento. |
| `application` depende de puertos | **Verificado** | `PlanEditor`, `TripPlanRepository`, `PlanTripReader`, `TripOrigins`, `Geocoder`, `TravelRateCatalog`, `TripEditor`, `TripRepository`, `RouteStopsReader` son clases/interfaces abstractas inyectadas vía `planning.providers.ts` / `trips.providers.ts`. |
| Límites de contexto documentados | **Verificado con observación** | `planning/public-api.ts`, `trips/public-api.ts` y ACLs (`TripsPlanTripReader`, `TripsTripOrigins`, `PlanningRouteStopsReader`, `TripsMetricsSource`) cumplen DR-07. **Observación:** `docs/architecture/hexagonal-architecture.md` (§3, §4, §8.3) conserva nombres aspiracionales o desactualizados (`[m3]`). |
| Tests de dominio, de casos de uso y de contrato de adaptadores | **Verificado** | `npm run test:ci`: **71 archivos / 552 tests**. Incluye dominio puro (`trip-plan.spec.ts`, `trip.spec.ts`, `headcount-policy.spec.ts`, `traveler-span.spec.ts`, `exchange-rates.spec.ts`), casos de uso (`route-stop.use-cases.spec.ts`, `route.use-cases.spec.ts`, `convert-stop-to-origin.use-case.spec.ts`, `budget.use-cases.spec.ts`, `trip.use-cases.spec.ts`), contrato de adaptadores (`dexie-trip-plan-repository.spec.ts` con `tripPlanRepositoryContract` sobre memoria y `fake-indexeddb`; `d3-world-map-renderer.spec.ts` con `worldMapRendererContract`) y componentes (`planner.page.spec.ts`, `budget.page.spec.ts`, `members.page.spec.ts`, `groups.page.spec.ts`, `world-map.component.spec.ts`). |
| CI de arquitectura en verde y sin ciclos | **Verificado** | `npm run arch` sin infracciones (`524` módulos, `2473` dependencias) y `npm run arch:selftest` con **66 infracciones sembradas detectadas (29 reglas) y 0 falsos positivos**. |

### 2.4 Reglas críticas

- **C2 (ruta de agenda vs ruta en edición):** **Verificado.** `agendaRouteId` gobierna `GetPlanSummariesQuery` (`trip-plan.use-cases.ts:108`), `GetAgendaStopsQuery` (`:137`) y `RouteStopsReader`; `editingRouteId` gobierna las operaciones de `PlannerStore`, `route-stop.use-cases.ts` y `budgetOf` (`budget.use-cases.ts:57`). Búsqueda `git grep` de `ruta activa` / `activeRoute`: cero apariciones en código de dominio, aplicación o UI de `planning`/`trips` (solo en el ACL legacy de `data-portability`, comentarios históricos y docs de C2).
- **Máximo 3 rutas alternativas:** **Verificado** (`MAX_ROUTES = 3` en `route.ts:9`).
- **D-01 (`HeadcountPolicy` única):** **Verificado.** `headcountOf` / `effectiveHeadcount` (`headcount-policy.ts:26-37`: confirmados → registrados → `membersMin`) se usa en `TripsPlanTripReader` (`trips-plan-trip-reader.ts:24`) → `BudgetPage`/`budgetOf`/`goalProgress`, y en `ListTripSummariesQuery` → `TripsMetricsSource` (`trips-metrics-source.ts:39-42`) para el dashboard y las tarjetas.
- **D-13 y R2 (`Money`, COP, half-even):** **Verificado.** `MONEY_SCALE = 2` en enteros; tarifas personalizadas guardadas en su moneda; un solo redondeo `half-even` por conversión en `convertMoney` dentro de `estimateBudget` (`budget-estimate.ts:100,129-130`); `DISPLAY_DECIMALS['COP'] = 0` y `BudgetPage.step()` = `'1'` para `COP` (`budget.page.ts:124-127`).
- **D-33 (meta en moneda base en M02):** **Verificado con observación.** `updateTripDefinition` (`trip.ts:126-148`) convierte la meta con `LEGACY_2026_11` cuando estaba en la moneda base anterior y conserva metas en otra moneda; `TripFormDialogComponent` muestra el aviso de conversión. Observación menor en borde `amountMinor === 0` (`[m4b]`).
- **Nominatim (`ADR-015`):** **Verificado con observación.** Límite 1 req/s por instancia, `AbortController` (`10 000 ms`), `credentials: 'omit'`, `accept-language=es`, `limit=6`, sin PII ni autocomplete de red, aviso de privacidad en `route-stops.component.html:74-77`, `page.route` en `e2e/planner.spec.ts` sin tráfico a OSMF. Pendientes `[m1]` (`Referrer-Policy` en `serve-dist.mjs`) y `[m2]` (caché IndexedDB + kill switch para S07).
- **Privacidad (`ADR-007`):** **Verificado** (solo datos sintéticos `@example.com`, placeholder `nombre@correo.com` y `LEGACY_DUMP_RECIPIENT`).
- **DR-16 (plantillas >30 líneas / estilos >20 líneas aparte):** **Verificado** (`npm run lint` sin errores; las vistas nuevas superan 30 líneas y viven en `.html` externos).

---

## 3. Comprobaciones reales, estado §6 parcial, guardarraíles y coherencia

### 3.1 Ejecución completa en `app/` (`main` en `99c1588`)

| Comando | Entorno y resultado real observado |
|---|---|
| `npm ci` | **Falló** con `EPERM: operation not permitted, unlink ... lightningcss.win32-x64-msvc.node` al estar bloqueado el binario por un proceso externo (`ng serve`, PID `23092`) activo en el entorno. Se restauró `app/node_modules` sin tocar código mediante `npm install --prefer-offline --no-audit --no-fund` y se revirtió el cambio resultante en `app/package-lock.json` (`git status` limpio antes de las mediciones). |
| `npm run format:check` | Exit 0 (`All matched files use Prettier code style!`). |
| `npm run lint` | Exit 0 (`All files pass linting.`). |
| `npm run typecheck` | Exit 0 (`tsc -p tsconfig.app.json`, `tsconfig.spec.json`, `tsconfig.e2e.json`). |
| `npm run arch` | Exit 0 (`✔ no dependency violations found (524 modules, 2473 dependencies cruised)`). |
| `npm run arch:selftest` | Exit 0 fuera de sandbox (`✓ Autoprueba de arquitectura: 66 infracciones sembradas detectadas (29 reglas) y ningún falso positivo.`). *(En sandbox falló al intentar crear `app/.arch-selftest` con `EPERM mkdir`).* |
| `npm run check:cases` | Exit 0 (`✓ docs/testing/casos-financieros-S00.json: 18 casos con esquema válido; 17 bloques "net" suman 0.00.`). |
| `npm run test:ci` | Exit 0 fuera de sandbox: **`Test Files 71 passed (71)` · `Tests 552 passed (552)`** (`15.17s`). *(En sandbox falló Vitest al crear `.vitest-secret-token` en `os.tmpdir`).* |
| `npx ng build` | Exit 0 fuera de sandbox (`Application bundle generation complete. [6.168 seconds]`). *(En sandbox falló al desenlazar `dist/serbaros-traveler/3rdpartylicenses.txt`).* **Tamaños medidos:** inicial **`512.13 kB`** raw / **`127.92 kB`** transferidos (`main-QCCC5UNB.js` `412.47 kB` / `114.35 kB`, `styles-DQEFRM72.css` `99.65 kB` / `13.57 kB`); diferidos principales: **`planner-page`** `168.49 kB` (`47.15 kB`), **`shell-routes`** `105.06 kB` (`25.51 kB`), **`data-portability-routes`** `49.68 kB` (`15.36 kB`), **`trip-form-dialog-component`** `39.82 kB` (`11.01 kB`), **`members-page`** `27.09 kB` (`7.23 kB`), **`backup-page`** `17.32 kB` (`4.76 kB`), **`budget-page`** `15.30 kB` (`5.02 kB`), **`groups-page`** `15.17 kB` (`4.77 kB`). |
| `npx playwright test --workers=1` | Exit 0 (`2.5m`): **`66 passed, 4 skipped`** (de 70). Los 4 omitidos son esperados por proyecto: `S8` (`escritorio`), `móvil: cabecera` (`escritorio`), `S10` (`movil`) y `teclado: Saltar al contenido` (`movil`). |
| `npx playwright test` (por defecto, 8 workers) | Exit 1 (`1.2m`): **`65 passed, 4 skipped, 1 failed`**. Único fallo: `[escritorio] › e2e\data-portability.spec.ts:201:1 › O2` en la línea `299` (`restoreBtn` `inactive`). |

### 3.2 Caracterización de `O2` en paralelo y causa probable

- **Frecuencia y proyecto observado:**
  - En ejecución secuencial (`--workers=1`): **0/2** fallos (`escritorio` y `movil` pasan).
  - En la suite completa en paralelo (8 workers): **1/2** fallos — falló en **`[escritorio]`** (línea `299`: tras confirmar restaurar en `restoreBtn`), pasó en `[movil]`.
  - En ejecución repetida en paralelo (`npx playwright test e2e/data-portability.spec.ts -g "O2" --repeat-each=5`, 8 workers): **7/10** fallos — **`4/5` en `[escritorio]`** (todos en línea `299`) y **`3/5` en `[movil]`** (2 en línea `299` y 1 en línea `231`, tras confirmar `exportLegacyBtn`).
- **Causa probable (carrera entre `disposeTimer` de 100 ms y `[disabled]="store.busy()"`):**
  1. `Cancelar` y `Escape` nunca fallan; los fallos ocurren únicamente tras `confirmDialog(page)` en acciones asíncronas (`exportLegacyBtn` en `data-portability.spec.ts:228→231` y `restoreBtn` en `:296→299`).
  2. `ConfirmDialogComponent.confirm()` (`confirm-dialog.component.ts:49-52`) cierra el diálogo (`visible.set(false)`) y emite `confirmed` síncronamente.
  3. `AlertDialogComponent.startClose()` (`alert-dialog.component.ts:206`) programa `dispose()` a los `100 ms` (`zDuration()`), donde intenta devolver el foco con `this.previouslyFocused.focus()` (`:218-220`).
  4. Al mismo tiempo, `PortabilityStore.exportLegacyData()` y `PortabilityStore.restore()` (`portability.store.ts:66-76,124-131,146-155`) activan `busy.set(true)` mientras ejecutan IndexedDB + SHA-256 (`RestoreBackup` además verifica checksum, crea snapshot `pre-restore` y recarga `listBackups`).
  5. Tanto `exportLegacyBtn` (`backup.page.html:235`) como `restoreBtn` (`backup.page.html:198`) enlazan `[disabled]="store.busy()"`. Bajo contención de 8 workers, IndexedDB/SHA-256 supera con frecuencia los `100 ms`: cuando `dispose()` llama a `.focus()`, el botón sigue `disabled`, el navegador ignora la llamada y, cuando `store.busy()` vuelve a `false`, el foco queda perdido (`inactive`).

### 3.3 Seguimiento de riesgos §6 y pendientes de `s04-pr27-28-resolucion.md`

| Origen | Ítem | Estado actual | Dónde / nota |
|---|---|---|---|
| Resolución §2 | `M1`, `m1`, `m2`, `m3` | **Atendidos (PR #29)** | `ProfileStore.rename` sin valor por defecto; `refresh(redrawPaths)`; `resetView()` con tween de rotación; `world-atlas` anotado para S07 en `04-dependencias-licencias.md`. |
| Resolución §2 | `m4 (5b)` D-37 descarga no verificable | **Aceptado como riesgo** | Mitigado por confirmación previa `confirmEraseLegacy`. |
| Resolución §2 | `m4 (5c)` UI y caso de uso de `D-32` | **Atendido (PR #35)** | `SetMemberStatus`, `MembersStore.reactivate`, `MembersPage`, E2E en `e2e/members.spec.ts`. |
| Resolución §2 | `m4 (5d)` `ADR-004` S8/S10 | **Parcialmente atendido (PR #30)** | Automatizados `S8` CDP móvil y `S10` 20 ciclos desktop (`planner.spec.ts:448-564`); **pendiente** la prueba física de pellizco (`S8`) por el PO. |
| Parcial §6.1 | `TV1-027` (`CountryKey`, tooltip móvil sin `innerHTML`, contraste) | **Atendido (PR #31/#32)** | `locateCountry` (ES/EN/geometría), tooltip sin `innerHTML` en `WorldMapComponent`, bordes y paleta validados en E2E. |
| Parcial §6.2 | Nominatim (cola 1/s, `Referrer-Policy`, kill switch, `page.route` E2E) | **Parcialmente atendido** | Cola 1/s en `NominatimGeocoder` + `page.route` en E2E atendidos; **siguen abiertos** `Referrer-Policy: no-referrer` en `serve-dist.mjs:44` (`[m1]`), caché IDB con TTL y `/config/features.json` para S07 (`[m2]`). |
| Parcial §6.3 | COP sin decimales, `D-33`, aviso de redondeo | **Atendido (`ADR-018:26`)** | `DISPLAY_DECIMALS['COP'] = 0`, conversión `half-even` en `trips/domain/trip.ts:136` vía kernel puro, aviso `goalConversion` en `M02`. |

### 3.4 Guardarraíles de integridad, PII y licencias

- **`legacy/index.html` (DR-14):** SHA-256 calculado `5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001`, idéntico a `legacy/SHA256SUMS`. Sin modificaciones.
- **PII (`ADR-007`):** `git grep -n "@"` sobre `docs/testing/`, `app/e2e/`, `planning/` y `trips/` muestra únicamente `@example.com`, placeholder `nombre@correo.com` y `LEGACY_DUMP_RECIPIENT`. Sin PII real.
- **Licencias:** `app/dist/serbaros-traveler/3rdpartylicenses.txt` incluye `d3-geo` (`ISC`) y `topojson-client` (`ISC`); `world-atlas` (`ISC`) sigue fuera por ir copiado como asset (`/atlas/`), pendiente de pantalla «Acerca de / Licencias» en S07 según resolución de PR #29.

### 3.5 Coherencia con `parity-matrix.md` y ADRs

- **Coherente en los puntos críticos comprobados:** `P02` (`:19`), `RN-04`..`RN-06` (`:73-75`), `RN-11` (`:79`), `RN-12` (`:80`), `RN-13`–`RN-19` (`:81`), `RN-34` (`:87`), `RN-35` (`:88`), `RN-36` (`:89`, marcado **«Parcial»** por quedar Reservas en S05 y Balance en S06) y `RN-37` (`:90`) reflejan el código real de S04. `P10` (`:27`), `P11` (`:28`), `P12` (`:29`) y `P13` (`:30`) reflejan el avance de `TV1-027`..`TV1-030`.
- **Pendientes funcionales de S04 respecto a la matriz y legacy:**
  - `P08` («Planificador · Resumen» con `RN-08`–`RN-09`) y `M01` («Limpiar todo el mapa», pese a existir `clearPaintedCountries` en `trip-plan.ts:491`) siguen en `Pendiente` (`parity-matrix.md:25,53,77`).
  - `P14` (`:31`) marca pendiente centrar el mapa al tocar un pin e incluir el icono del transporte dentro de la insignia de parada (`map-stops.ts` / `d3-world-map-renderer.ts` dibujan círculos con número sin icono interno).
- **Filas desactualizadas en `parity-matrix.md` respecto al código en `99c1588`:** `M03` (`:55`), `M07` (`:59`), `M08` (`:60`), `RN-22–RN-23` (`:83`), `RN-24` (`:84`, falta solo el suscriptor S05), `D1c-6` (`:126`) y `RN-25–33` (`:86`).
- **Desajustes en `hexagonal-architecture.md` y `ADR-023`:** detalles en `[m3]`.

---

## 4. Hallazgos por severidad

### Bloqueantes
Ninguno. Compilación, arquitectura (`depcruise` y `arch:selftest`), lint, tipado, 71 suites unitarias/integración (552 tests), fixtures S00 y 66 E2E secuenciales pasan en `main` (`99c1588`).

### Mayores

1. **[M1] Enlaces internos obsoletos con `?seccion=integrantes` y `?seccion=grupos` en tarjetas y notificaciones tras el enrutado por subpestañas (`TV1-029`).**
   - **Evidencia:** `app/src/app/features/reporting/presentation/trip-card.component.html:82-84` enlaza a `['/viajes', t.id, 'planificador']` con `[queryParams]="{ seccion: 'integrantes' }"`, y `app/src/app/features/notifications/presentation/notification-target.ts:19-25` (`notificationLink`) devuelve `commands: ['/viajes', tripId, 'planificador']` con `queryParams: { seccion: 'grupos' }` o `{ seccion: 'integrantes' }`. Mientras tanto, `planner-layout.component.ts:35-40` y `trip-workspace.routes.ts:14-18` usan rutas hijas reales (`integrantes`, `grupos`, `presupuesto`) y ninguna vista lee `?seccion=`.
   - **Impacto:** al pulsar «Integrantes» desde cualquier tarjeta del Inicio/Viajes o abrir una notificación de grupos o integrantes, el usuario acaba siempre en la subpestaña por defecto (`Mapa y rutas`) en lugar de la sección prometida.
   - **Propuesta:** cambiar los `commands` de `TripCardComponent` y `notificationLink` a `['/viajes', tripId, 'planificador', 'integrantes']` y `['/viajes', tripId, 'planificador', 'grupos']` sin `queryParams` (actualizando `notification-target.spec.ts`), o redirigir el query param heredado en `PlannerLayoutComponent` si se quieren conservar marcadores antiguos.

2. **[M2] Test E2E `O2` intermitente bajo ejecución paralela por carrera entre `AlertDialogComponent.dispose()` (100 ms) y `[disabled]="store.busy()"` en `/respaldo`.**
   - **Evidencia:** observado fallando 1/2 veces en `npx playwright test` (8 workers, `[escritorio]` línea `299`) y 7/10 veces en `--repeat-each=5` (4/5 `[escritorio]`, 3/5 `[movil]`, líneas `231` y `299` de `e2e/data-portability.spec.ts`); pasa 2/2 con `--workers=1`. En `alert-dialog.component.ts:206,218-220` el cierre tras `confirmDialog` espera `100 ms` y ejecuta `this.previouslyFocused.focus()`, mientras `PortabilityStore` (`portability.store.ts:66-76,124-131,146-155`) mantiene `busy() === true` y deshabilita los botones (`backup.page.html:198,235`).
   - **Impacto:** falso rojo recurrente en CI/ejecuciones paralelas (`retries: 0`) y pérdida real de foco por teclado cuando una acción de respaldo tarda más de 100 ms en completar en el navegador del usuario.
   - **Propuesta:** en `BackupPage` / `PortabilityStore` (o tras finalizar `busy` en `ConfirmDialog` / foco explícito post-operación), evitar `[disabled]` durante la ventana de cierre o restaurar el foco al botón cuando `busy` vuelva a `false` si la acción confirmó, o sustituir `[disabled]` por `aria-disabled="true"` evitando doble clic en el handler para que el botón siga enfocable.

### Menores

1. **[m1] `tools/serve-dist.mjs` fija `Referrer-Policy: no-referrer`, incompatible con la identificación ante Nominatim (`ADR-015`).**
   - **Evidencia:** `app/tools/serve-dist.mjs:44` envía `'Referrer-Policy': 'no-referrer'`; `nominatim-geocoder.ts:57-58` indica que en navegador `fetch` no puede fijar `User-Agent` y se identifica por `Referer`; `ADR-015:16` prescribe `Referrer-Policy: strict-origin-when-cross-origin`.
   - **Propuesta:** alinear `serve-dist.mjs:44` a `strict-origin-when-cross-origin` (y verificarlo en la cabecera de Netlify en S07).

2. **[m2] Caché, atribución en error y pendientes diferidos de `NominatimGeocoder` (`ADR-015`).**
   - **Evidencia:** `nominatim-geocoder.ts:65,78-80,120-121` usa `Map` en memoria de 50 entradas sin refresco LRU en lectura y almacena también resultados vacíos `[]`; `route-stops.component.html:100-104,145-156` muestra la atribución OSM solo cuando `search.scope === 'world'` en `@default` (no en `error`). Faltan la caché persistente IndexedDB con TTL y `/config/features.json` (`ADR-015:25`).
   - **Propuesta:** en S07 (al crear la tabla de caché IDB y `/config/features.json`), no cachear errores/vacíos indefinidamente y mover la atribución fuera del `@switch` cuando `scope === 'world'`.

3. **[m3] Desalineación parcial de alcance y trazabilidad en documentación (`parity-matrix.md`, `hexagonal-architecture.md`, `ADR-023`).**
   - **Evidencia:**
     - `parity-matrix.md`: `M03` (`:55`), `M07` (`:59`), `M08` (`:60`), `RN-22–23` (`:83`), `RN-24` (`:84`), `D1c-6` (`:126`) y `RN-25–33` (`:86`) siguen con estados anteriores a PR #32–#37; `P08` (`:25`), `M01` (`:53`) y dos puntos de `P14` (`:31`) siguen pendientes.
     - `hexagonal-architecture.md`: §3 (`:63`) enumera `GetRoutePlanQuery`, `EstimateBudgetQuery`, `GetPresenceQuery`, `GetTripReadinessQuery`, `ClearMap`, `LoadSampleRoute`, `ToggleLegConnection` (en código son `GetTripPlanQuery`, `budgetOf` + `GetBudgetContextQuery`, `SetLegConnection`, `GetAgendaStopsQuery` falta en la tabla §3 aunque figura en §4 `:122`); §4 (`:126`) lista `MembersReader` aún no creado; §8.3 (`:205`) describe caché `memoria + IndexedDB con TTL` en Nominatim.
     - `ADR-023:43-65`: falta la medición final tras PR #35–#39 (`512,13 kB` / `127,92 kB` inicial, `planner-page` `168,49 kB` / `47,15 kB`, `budget-page` `15,30 kB` / `5,02 kB`).
   - **Propuesta:** PR documental de cierre de S04 que sincronice la matriz, §3/§4/§8.3 de arquitectura y `ADR-023`, y confirme si `P08`/`M01` pasan a S05 o se cierran antes.

4. **[m4] Detalles menores en presupuesto, D-33, fixtures y diálogo `M08`.**
   - **Evidencia:**
     - **4a (formatos dispares):** Inicio (`home.page.html:68-73`) usa `CurrencyPipe` (`290 €`), Tarjetas (`trip-format.ts:23-27`) usan `formatTripAmount` (`€290` / `$4.650.000 COP`) y Presupuesto (`budget.page.ts:92`) usa `formatMoney` (`€290,00` / `$4.650.000 COP`).
     - **4b (borde `0` en `D-33`):** `trip.ts:143` anula `budgetGoal` si la conversión redondea a `0` mientras `goalConversion` reporta cambio a `€0,00` (`trip-form-dialog.component.ts:52`).
     - **4c (`PRE-02`):** `budget-fixtures.spec.ts:111-112` usa literales `'100000 COP'`/`'50000 COP'` en el `input` del caso en lugar de leer `c.input` del JSON (todos los `v1Expected` sí se leen del JSON).
     - **4d (`M08` vs `editingRoute`):** `origin-dialog.component.ts:48-50` muestra paradas de `agendaStops()` (`C11`) mientras `PlannerStore.mapOrigins` (`planner.store.ts:147-153`) proyecta las casas sobre la ruta en edición (con respaldo a `stops[0]` si el `joinStopId` no está en ella).
   - **Propuesta:** unificar el criterio de formato de dinero tras decisión del PO (§5/§6); ajustar los detalles menores `4b–4d` cuando se toque cada módulo.

---

## 5. Segunda opinión: mejoras priorizadas

| # | Mejora | Impacto / Esfuerzo | Requiere PO / ADR |
|---|---|---|---|
| 1 | Corregir deep links de tarjetas y notificaciones a `/planificador/integrantes` y `/planificador/grupos` (`[M1]`) | **Alto** / Muy bajo (~15 min) | No |
| 2 | Resolver la carrera de foco en `/respaldo` (`O2`, `[M2]`: foco tras `busy` o `aria-disabled`) | **Alto** / Bajo (~30 min) | No |
| 3 | Confirmar el alcance real de cierre de S04 frente al legacy (`P08` Resumen, `M01` Limpiar mapa y `P14` centrar pin/icono en insignia) | **Medio** / Bajo–Medio | **Sí (PO):** decidir si entran en cierre de S04 o se reprograman |
| 4 | Alinear `serve-dist.mjs` (`strict-origin-when-cross-origin`, `[m1]`) y documentar política en hosting S07 | **Medio** / Muy bajo (~5 min) | No (ya decidido en `ADR-015`) |
| 5 | Resolver criterios de consistencia del presupuesto entre Inicio/Tarjetas y Presupuesto (moneda/ruta/formato, ver §6) | **Medio** / Bajo | **Sí (PO):** UX/producto; sin ADR nuevo |
| 6 | Sincronizar `parity-matrix.md`, `hexagonal-architecture.md` y `ADR-023` con `99c1588` (`[m3]`) | **Bajo-Medio** / Muy bajo (~20 min) | No |
| 7 | Añadir caché IDB con TTL, `/config/features.json` (`ADR-015`) y aviso ISC de `world-atlas` (`m3` anterior) en S07 | **Medio** / Medio | No (ya cubierto por `ADR-015` y `04-dependencias`) |

---

## 6. Riesgos para el cierre de S04, S05 y S06 (y decisiones para el PO)

### Decisiones que conviene que el PO confirme antes de cerrar S04 / arrancar S05
1. **Ruta y moneda distintas entre Dashboard y subpestaña Presupuesto:** Inicio y las tarjetas (`GetPlanSummariesQuery`, `trip-plan.use-cases.ts:108,115-119`) estiman sobre la **ruta de agenda** en **EUR** (y la tarjeta convierte a `baseCurrency` en presentación con `formatTripAmount`), mientras Presupuesto (`budgetOf`, `budget.use-cases.ts:56-60`) estima sobre la **ruta en edición** en `displayCurrency`. Si el usuario edita una ruta alternativa o cambia de moneda en Presupuesto, ambas pantallas muestran importes distintos: conviene confirmar si es el comportamiento esperado (comparar borrador frente a agenda oficial) o si conviene indicarlo explícitamente en la UI de Presupuesto.
2. **Formatos de importe distintos en el producto:** Inicio (`290 €` con `CurrencyPipe` y 0 decimales), Tarjetas (`€290` / `$4.650.000 COP` con `formatTripAmount`, 0 decimales) y Presupuesto (`€290,00` con `formatMoney`, 2 decimales en EUR/USD y 0 en COP). Conviene que el PO confirme si las tarjetas/dashboard mantienen 0 decimales como el legacy o se alinean con `formatMoney`.
3. **Nominatim sin caché persistente en IndexedDB en V1 (cierre S04):** actualmente `NominatimGeocoder` solo guarda 50 búsquedas en memoria de pestaña (`CACHE_SIZE = 50`). Confirmar que pasar la caché en IndexedDB (con migración de esquema de `TravelerDb`) y `/config/features.json` a S07 es aceptable para cerrar S04.
4. **Pendientes del inventario de S04 (`P08` Resumen, `M01` Limpiar mapa, `P14` centrar pin / icono en insignia):** confirmar si alguno bloquea el cierre de S04 o se pospone explícitamente.

### Riesgos para S05 (Reservas y Agenda) y S06 (Balance y Reporting)
- **S05 · Reservas con ruta de agenda (`C2`) y evento `AgendaRouteChanged` (`RN-24`):** `SetAgendaRoute` y `DeleteRoute` ya emiten `AgendaRouteChanged` en dominio/aplicación, pero no hay aún ningún suscriptor ni diálogo previo en UI. En S05 habrá que asegurar que `RouteBarComponent` pida confirmación «si hay trabajo en Reservas o Agenda» **antes** de ejecutar `SetAgendaRoute`, y que el manejador de `AgendaRouteChanged` pase `BookingGate` a pendiente en la misma unidad de trabajo (`TransactionRunner`).
- **S05 · `D-18` (coste y reparto de reservas generadas en presentes con `HeadcountPolicy`):** las piezas de entrada ya existen (`headcountOf` en `trips`, `routePresence` en `traveler-span.ts` y `GetAgendaStopsQuery` en `planning`), pero `planning/domain` usa `Stop.id` nuevo al duplicar rutas (`C7`): S05 debe validar que los presentes se resuelvan siempre sobre `agendaRoute` por `StopId` y aplicar `D-18` sobre ese subconjunto.
- **S06 · Balance con integrantes registrados y bajas (`D-01` / `D-16`):** `headcount-policy.ts` ya separa `headcountOf` (confirmados → registrados → mínimo, usado en Presupuesto/Reservas) de `balanceHeadcount` (`registeredMembers`, verificado en `trip.spec.ts`), por lo que S06 debe consumir `balanceHeadcount` y nunca `headcountOf`.
- **S06 · Exportación PNG del mapa (`ExportMapImage`):** `d3-world-map-renderer.ts` dibuja insignias de parada como círculos de color con número (sin icono Lucide de transporte dentro, `P14` pendiente); al añadir iconos o exportar SVG → Canvas/PNG en S06 habrá que cuidar la resolución de CSS custom properties y CSP `img-src`.

---

## 7. Veredicto sobre `main` en `99c1588`

- **Veredicto:** **LISTO CON OBSERVACIONES** para cerrar S04.
- **Justificación:** No hay hallazgos bloqueantes; las reglas críticas de arquitectura (`depcruise` 524/2473, `arch:selftest` 66/29, 0 ciclos), el `check:cases`, los 552 tests (incluyendo fixtures S00 PRE-01..04 y PER-01) y los 66 E2E deterministas en verde respaldan el trabajo de PR #29–#39. Conviene atender antes o inmediatamente en el cierre de S04 **`[M1]`** (enlaces `?seccion=`) y **`[M2]`** (carrera de foco `O2`), así como recoger las confirmaciones del PO en §6.
- **Fuera de verificación:**
  - Prueba física del gesto de pellizco (`S8` de `ADR-004`) en dispositivo móvil/tablet real (la realiza el PO).
  - Funcionamiento real contra `nominatim.openstreetmap.org` fuera de `page.route` (e2e en local está mockeado para no enviar tráfico a OSMF).
  - Capacidades diferidas a S05 (`Reservas`, `Agenda`, `RN-24` UI/gate), S06 (`Balance`, `ExportMapImage`) y S07 (`PWA`/`Service Worker`, caché IDB + kill switch de Nominatim, cabecera real en hosting y pantalla de licencias con `world-atlas`).
