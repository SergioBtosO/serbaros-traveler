# Segunda opinión parcial de S04 · PR #27 y PR #28

- **Fecha:** 2026-11-27
- **Rol:** `second-reviewer` (modo solo lectura)
- **Estado del repositorio auditado:** rama `main` en `f36e8ed` (`Merge #27: mapa del Planificador con D3 (TV1-025, TV1-026)`), sobre `bdb6de5` (`Merge #28: arranque técnico de S04 (D-32, D-37, RN-65, m10, m1–m4, O2)`) y los commits de cierre documental previos (`c1f0fb2`, `404e93a`, `2aca6c3`).

---

## 1. Alcance y artefactos revisados

- **PR #28 (arranque técnico de S04 y pendientes de S03):**
  - `D-32` reactivar integrantes con RN-03: `app/src/app/features/trips/domain/member.ts`, `trip.ts`, `trip.spec.ts`.
  - `D-37` borrar claves legacy `v4/v3/v2` tras exportar y confirmar: `app/src/app/features/data-portability/application/legacy-storage-eraser.ts`, `legacy-data.use-cases.ts`, `infrastructure/legacy-storage/browser-legacy-storage-eraser.ts`, `infrastructure/dexie/dexie-legacy-notice-state.ts`, `presentation/legacy-data-notice.component.*`, `presentation/backup.page.*`, `presentation/portability.store.ts`, `legacy-notice.providers.ts`, `ADR-005`, `ADR-007`.
  - `RN-65` `LinkedMemberRenamer`: `app/src/app/features/trips/application/rename-linked-members.use-case.ts`, `trips/public-api.ts`, `profile/application/linked-member-renamer.ts`, `profile/application/rename-traveler.use-case.ts`, `profile/infrastructure/acl/trips-linked-member-renamer.ts`, `profile/profile.providers.ts`, `profile/profile-shell.providers.ts`, `core/shell/shell.routes.ts`, `profile/presentation/profile.store.ts`, `profile.page.ts`, `app/src/app/rename-traveler.integration.spec.ts`.
  - `m10` `TripSummary` / `ListTripSummariesQuery`: `trips/application/list-trip-summaries.query.ts`, `trips/public-api.ts`, `reporting/infrastructure/trips-metrics-source.ts`, `notifications/infrastructure/trips-alert-source.ts`.
  - `m1–m4` del PR #23 y `O2` foco en `/respaldo`: `restore-backup.use-case.ts`, `dexie-trip-data-gateway.ts`, `verify-applied.ts`, `data-portability-errors.ts`, `portability-messages.ts`, `json-legacy-format-reader.ts`, `backup-retention.ts`, `portable-trip-mapper.ts`, `backup-format.ts`, `trip-preparation.ts`, `app/e2e/data-portability.spec.ts`.
  - Entrega revisada: `planning/borradores/S04-T0-entrega.md`.
- **PR #27 (mapa del Planificador, TV1-025 y TV1-026):**
  - `app/package.json`, `app/angular.json`, `app/.dependency-cruiser.cjs`, `app/playwright.config.ts`, `app/src/styles/traveler-tokens.css`.
  - `app/src/app/core/trip-workspace/trip-workspace.routes.ts`, `trip-workspace.component.html`.
  - `app/src/app/features/planning/planning.routes.ts`, `presentation/planner.page.ts`, `planner.page.spec.ts`.
  - `app/src/app/features/planning/presentation/map/`: `world-map-renderer.ts`, `map-view-model.ts`, `world-atlas.ts`, `d3-world-map-renderer.ts`, `world-map.component.{ts,html,css,spec.ts}`, `d3-world-map-renderer.spec.ts`.
  - `app/src/app/features/planning/testing/`: `world-map-renderer.contract.ts`, `world-atlas.fixture.ts`.
  - `app/e2e/planner.spec.ts`, `docs/architecture/decisions/ADR-004-motor-mapa-d3-encapsulado.md`, `ADR-023`, `docs/functional-specification/parity-matrix.md`, `docs/analysis/04-dependencias-licencias.md`.
- **Fuera de alcance (evaluado solo en riesgos §6):** `TV1-027` a `TV1-030` y el geocoder `NominatimGeocoder`.

---

## 2. Checklist de verificación (PR #28, PR #27 y DoD parcial)

| Ítem | Estado | Evidencia verificada |
|---|---|---|
| `D-32` · Reactivar integrante dado de baja (`'inactive'` → `'pending' \| 'confirmed'`, conserva historial/grupos/saldo, revalida RN-03) | **Verificado en dominio** *(sin UI ni caso de uso aún)* | `member.ts:21-29`, `trip.ts:134-148, 234-248`, `trip.spec.ts:445-489`. Ver hallazgo menor §4 sobre el texto de `S04-T0-entrega.md:12`. |
| `D-37` · Borrar solo claves legacy `v4/v3/v2` tras exportar volcado y confirmar (`tr-confirm-dialog`) | **Verificado** | `legacy-storage-eraser.ts:1-19`, `browser-legacy-storage-eraser.ts:10-29`, `legacy-data.use-cases.ts:69-143`, `dexie-legacy-notice-state.ts:8,23-29`, `backup.page.html:240-250,322-328`, `legacy-data-notice.component.html:24-34,56-62`, `e2e/data-portability.spec.ts:158-199`, `ADR-005:62-64`, `ADR-007:41-43`. |
| `RN-65` · `LinkedMemberRenamer` dentro de `TransactionRunner` y con control optimista | **Verificado con observación** | `rename-linked-members.use-case.ts:12-28`, `linked-member-renamer.ts:8-17`, `rename-traveler.use-case.ts:15-42`, `trips-linked-member-renamer.ts`, `profile-shell.providers.ts:12-22`, `shell.routes.ts:25`, `rename-traveler.integration.spec.ts:65-117`. Riesgo de firma opcional en `ProfileStore.rename` validado en §4 / §5a. |
| `m10` · `TripSummary` / `ListTripSummariesQuery` en `public-api.ts` y consumido en ACL | **Verificado** | `list-trip-summaries.query.ts:8-51`, `trips/public-api.ts:12,18`, `trips-metrics-source.ts:13-43`, `trips-alert-source.ts:12-27`. |
| `m1–m4` (#23) + `O2` foco en `/respaldo` | **Verificado** | `restore-backup.use-case.ts`, `dexie-trip-data-gateway.ts`, `data-portability-errors.ts`, `json-legacy-format-reader.ts:154,197-205`, `backup-retention.ts`, `portable-trip-mapper.ts:439-463`, `e2e/data-portability.spec.ts:201-315`. |
| `TV1-025 / TV1-026` · Mapa D3 tras `WorldMapRenderer`, atlas `/atlas/`, 3 proyecciones, zoom 1–18, giro del globo ratón y táctil | **Verificado** | `angular.json:28-32`, `world-map-renderer.ts:16-31`, `map-view-model.ts:2-35`, `world-atlas.ts:20-57`, `d3-world-map-renderer.ts:64-279`, `world-map.component.{ts,html,css}`, `world-map-renderer.contract.ts:25-151`, `e2e/planner.spec.ts:50-165`. |
| `DR-11` anclada + `planner-page` lazy fuera de `main` | **Verificado** | `.dependency-cruiser.cjs:169-180,271`, `app/tools/arch-selftest/fixtures/src/app/features/{alpha/presentation/bad-dr11*,planning/presentation/map/engine.ts}`, `planning.routes.ts:7-14`, `ng build` (`planner-page` `93.17 kB`). |

---

## 3. Comprobaciones reales, coherencia documental y guardarraíles

### 3.1 Ejecución completa en `app/` (`main` en `f36e8ed`)

| Comando | Resultado real observado |
|---|---|
| `npm ci` | Exit 0 (`added 503 packages, and audited 510 packages in 1m`; aviso informativo de `allowScripts` para `@parcel/watcher`, `esbuild`, `lmdb`, `msgpackr-extract`). *(Nota operativa: falló inicialmente con `EPERM unlink lightningcss.win32-x64-msvc.node` mientras había un `ng serve` externo activo; tras detenerse, completó limpio).* |
| `npm run lint` | `All files pass linting.` (0 errores). |
| `npm run format:check` | `All matched files use Prettier code style!` |
| `npm run typecheck` | Exit 0 (`tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.spec.json --noEmit && tsc -p tsconfig.e2e.json --noEmit`). |
| `npm run arch` | `✔ no dependency violations found (438 modules, 1840 dependencies cruised)` |
| `npm run arch:selftest` | `✓ Autoprueba de arquitectura: 66 infracciones sembradas detectadas (29 reglas) y ningún falso positivo.` |
| `npm run check:cases` | `✓ C:\Serbaros\SERBAROS\serbaros-traveler\docs\testing\casos-financieros-S00.json: 18 casos con esquema válido; 17 bloques "net" suman 0.00.` |
| `npm run test:ci` | **`Test Files 52 passed (52)` · `Tests 417 passed (417)`** (`6.20s`). Incluye los 14 tests de `d3-world-map-renderer.spec.ts` (contrato + unidad), 8 de `world-map.component.spec.ts` y 3 de `planner.page.spec.ts`. |
| `npm run build` | **Bundle inicial:** **`507.21 kB` raw / `127.44 kB` transferido estimado** (`main-6D7CL7TR.js` `413.10 kB` + `styles-S3WC3MD5.css` `94.11 kB`), muy por debajo de `650 kB` / `850 kB` y `≤ 180 kB` de ADR-023. **Chunk diferido `planner-page` (`chunk-DfDIXJEE.js`):** **`93.17 kB` raw / `28.90 kB` transferido estimado**. |
| `npx playwright test --workers=1` | **`46 passed, 2 skipped` (`1.1m`)** entre `escritorio` y `movil` (`e2e/planner.spec.ts` 8/8, `e2e/data-portability.spec.ts` 12/12, `e2e/trips.spec.ts` 6/6, `e2e/smoke.spec.ts` 20 passed + 2 skips esperados por viewport). |

### 3.2 Guardarraíles de integridad, PII y licencias

- **`legacy/index.html` inmutable (DR-14):** SHA-256 calculado con `Get-FileHash` = `5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001`, coincidente byte a byte con `legacy/SHA256SUMS:1`.
- **PII en `docs/testing/` y fixtures:** búsqueda con `git grep` sobre `docs/testing/` y `docs/testing/fixtures/` confirma únicamente correos sintéticos `viajera1@example.com`..`viajero4@example.com` y `traveler-tests` sintéticos (`README.md:14`). Sin PII real.
- **Dependencias y licencias (`package.json` y `node_modules` instalados vs `docs/analysis/04-dependencias-licencias.md:27-35`):**
  - `d3-geo@3.1.2` (`ISC`), `d3-selection@3.0.1` (`ISC`), `d3-transition@3.0.2` (`ISC`), `d3-zoom@3.0.1` (`ISC`), `d3-drag@3.0.1` (`ISC`), `d3-ease@3.0.2` (`BSD-3-Clause`), `topojson-client@3.1.0` (`ISC`), `world-atlas@2.0.2` (`ISC`, `countries-110m.json` = `107.761` bytes). Versiones exactas fijadas sin `^` (`app/package.json:36-45`).
  - **Matiz de empaquetado verificado:** en `app/dist/serbaros-traveler/3rdpartylicenses.txt:589-823` figuran `d3-array`, `d3-geo`, `d3-selection`, `d3-dispatch`, `d3-timer`, `d3-color`, `d3-interpolate`, `d3-ease` (`BSD-3-Clause`), `d3-transition`, `d3-drag`, `d3-zoom` y `topojson-client`; **`world-atlas` NO aparece en `3rdpartylicenses.txt`** porque `angular.json:28-32` lo copia como asset estático a `/atlas/` fuera del grafo JS.

### 3.3 Arquitectura, ADRs y matriz de paridad

- **DR-11:** `.dependency-cruiser.cjs:169-180` limita `d3*`/`topojson*`/`maplibre-gl`/`ng-mapcn` a `planning/presentation/map/` y `reporting/infrastructure/map-image/`, con `exclude.path: ['^\\.angular/', '^dist/']` anclado en `:271` para que `d3-geo/dist/d3-geo.mjs` no quede excluido; `arch:selftest` valida esta regla con los fixtures `bad-dr11.ts`, `bad-dr11-topojson.ts` y `engine.ts` (`66/29`).
- **DR-13:** `eslint.config.js:88-94,230` restringe `localStorage` a `profile/infrastructure/theme/**` y `data-portability/infrastructure/legacy-storage/**`. `BrowserLegacyStorageEraser` (`browser-legacy-storage-eraser.ts:10-29`) solo usa `getItem` y `removeItem` sobre `LEGACY_ERASABLE_KEYS` (`v4`, `v3`, `v2`), nunca `clear()`, y deja intactos `serbaros_traveler_theme_v1` y `serbaros_traveler_profile_v1`.
- **ADR-023 / separación del bundle inicial:** `app.config.ts:31` solo carga `provideProfileFeature()` (con `RenameTraveler` sobre `NoopLinkedMemberRenamer` por defecto), y `shell.routes.ts:25` registra `provideProfileShellIntegration()` (con `TripsLinkedMemberRenamer` sobre `trips/public-api.ts`). `main` se mantiene en `507.21 kB` raw / `127.44 kB` transferidos; `trips` y `d3*`/`topojson*` quedan fuera del arranque.
- **DR-07:** `trips/public-api.ts` expone `TripSummary`, `ListTripSummariesQuery` y `RenameLinkedMembers`; los adaptadores ACL (`TripsLinkedMemberRenamer`, `TripsMetricsSource`, `TripsAlertSource`) solo importan `@/features/trips/public-api`.
- **DR-16:** `world-map.component.html` (100 líneas) y `world-map.component.css` (42 líneas) están en archivos externos; `planner.page.ts` usa plantilla inline de 11 líneas no vacías (dentro del límite de 30).
- **ADR-004 (`D-10`):** cumplido el puerto `WorldMapRenderer`, `D3WorldMapRenderer`, 3 proyecciones, zoom 1–18, atlas autoalojado en `/atlas/`, 0 peticiones externas y CSP sin errores en `e2e/planner.spec.ts`.
- **Matriz de paridad (`docs/functional-specification/parity-matrix.md:31`):** `P14` figura correctamente como **«En curso»** detallando `TV1-025/026` hechas y `TV1-027` pendiente.

---

## 4. Hallazgos por severidad

### Bloqueantes
Ninguno. Las 52 suites unitarias/integración (417 tests), las 46 pruebas E2E ejecutables en escritorio/móvil y las 29 reglas de arquitectura pasan en `main` (`f36e8ed`).

### Mayores

1. **[M1 · Riesgo 5a validado] `ProfileStore.rename` permite propagación silenciosamente omitida al depender de un argumento opcional del llamador.**
   - **Evidencia:** `app/src/app/features/profile/profile.providers.ts:62-65` provee en raíz `RenameTraveler(r)` con `NoopLinkedMemberRenamer`; `ProfileStore` (`profile.store.ts:18,45-50`) vive en ese mismo inyector raíz y resuelve por defecto la instancia raíz sin propagación (`useCase: RenameTraveler = this.renameTraveler`). `ProfilePage` (`profile.page.ts:37,50`) es el único sitio que inyecta el `RenameTraveler` sobrescrito en `shell.routes.ts:25` (`provideProfileShellIntegration()`) y lo pasa como segundo parámetro (`this.store.rename(name, this.renameTraveler)`).
   - **Impacto:** cualquier futuro llamador o test de UI dentro del shell que invoque `profileStore.rename(name)` con un solo argumento —la firma natural de `ProfileStore`— renombrará el perfil en `TravelerDb.profile` sin propagar el nombre a `Member.name` en los viajes ni emitir advertencia ni error (`RN-65` incumplida en silencio).

### Menores

1. **[m1] `D3WorldMapRenderer.refresh()` recalcula todos los trazados `<path d>` en cada evento de zoom/arrastre de proyecciones planas.**
   - **Evidencia:** `app/src/app/features/planning/presentation/map/d3-world-map-renderer.ts:244-257`. Cuando `projectionName !== 'orthographic'`, establece `layer.attr('transform', transform)` (suficiente para pan/zoom planar) pero acto seguido vuelve a ejecutar `selectAll('path').attr('d', ...)` sobre esfera, cuadrícula y los 177 países.
   - **Impacto:** trabajo de CPU innecesario durante gestos de zoom/pan en escritorio y móvil; conviene restringir el recálculo de `d` a cambios de proyección/tamaño (`setupProjection`) o a la proyección `orthographic`.

2. **[m2] `D3WorldMapRenderer.resetView()` restablece la rotación del globo de forma instantánea mientras anima el zoom.**
   - **Evidencia:** `app/src/app/features/planning/presentation/map/d3-world-map-renderer.ts:166-176`. `this.rotation = [0, 0]; this.refresh();` ocurre de golpe en el primer tick mientras `zoom.transform` anima durante `animationMs * (5 / 3)`.

3. **[m3] Omisión de `world-atlas` en `3rdpartylicenses.txt` y brechas menores en documentación.**
   - **Evidencia:**
     - `app/dist/serbaros-traveler/3rdpartylicenses.txt:589-823` incluye los módulos JS de D3 (incluido `d3-ease` `BSD-3-Clause`) y `topojson-client`, pero omite `world-atlas` (`ISC`) al copiarse vía `angular.json > assets`.
     - `planning/borradores/S04-T0-entrega.md:12` afirma que existe el caso de uso `ChangeMemberStatus` llamando a `setMemberStatus`; verificado con `git grep setMemberStatus` que en `features/trips/application/` no existe aún ningún caso de uso que lo invoque (`setMemberStatus` solo se llama en `trip.spec.ts`).
     - `docs/architecture/hexagonal-architecture.md:70` (tabla de comandos `data-portability`) omite `EraseLegacyStorage`, aunque §4 (`:103`) y §8.1 (`:187`) sí están actualizados.
     - `docs/architecture/decisions/ADR-023-presupuesto-bundle-inicial.md:43-44` cita la medición previa a fusionar #28 (`506,60 kB` raw / `127,23 kB` transferidos; `planner-page` `28,85 kB`), frente a `507,21 kB` / `127,44 kB` y `planner-page` `28,90 kB` observados ahora en `main`.

4. **[m4 · Riesgos 5b, 5c y 5d validados]**
   - **5b (`D-37`):** `ExportLegacyData` marca `exportedAt` tras `exporter.save()` (`legacy-data.use-cases.ts:94-95`), sin poder confirmar en navegador si el usuario guardó o borró el archivo descargado; mitigado en flujo mediante el aviso explícito de confirmación `confirmEraseLegacy`.
   - **5c (`D-32`):** completo en dominio (`trip.ts:234-248`), pero sin caso de uso en `trips/application` ni UI hasta las próximas historias de S04.
   - **5d (`ADR-004` S8/S10):** el E2E táctil en `planner.spec.ts:63-72` cubre arrastre monopunto CDP; faltan prueba física con gesto de pellizco multipunto y medición explícita de heap en 20 ciclos de montaje/desmontaje.

---

## 5. Segunda opinión: mejoras priorizadas

| # | Mejora | Por qué | Esfuerzo / impacto | Decisión PO / ADR y momento |
|---|---|---|---|---|
| 1 | **Cerrar el pie de fallo silencioso de `ProfileStore.rename` (M1)** | Separar la acción de renombrado en un puerto/servicio resuelto según alcance o eliminar el parámetro opcional en `ProfileStore.rename` (por ejemplo, que `ProfilePage` y cualquier vista del shell invoquen directamente un `ShellProfileActions` / `RenameTraveler` o que `ProfileStore` lance/advierta si se llama en rutas del shell sin enlace registrado, o bien registrar un token de puente opcional en raíz rellenado por el shell sin arrastrar `trips` al bundle inicial) | Bajo (~30 min) / **Alto** (evita incumplimientos silenciosos de `RN-65`) | **No requiere PO ni ADR** (solo mantiene `ADR-023`). **Recomendado al arranque del siguiente PR de S04.** |
| 2 | **Evitar recalcular `attr('d')` en cada frame de pan/zoom plano en `D3WorldMapRenderer` (m1)** | En `naturalEarth` y `mercator` el SVG ya transforma las capas con `attr('transform', transform)`; recalcular 177 `<path>` en cada rueda o `touchmove` restará fluidez cuando TV1-027/028 añadan paradas, iconos y tramos | Muy bajo (~15 min) / **Medio-Alto** | **No requiere PO ni ADR.** **Antes o junto a TV1-027.** |
| 3 | **Garantizar aviso ISC de `world-atlas` en la distribución / futuro «Acerca de» (m3)** | Al ir `countries-110m.json` en `angular.json > assets`, Angular no lo incorpora a `3rdpartylicenses.txt` | Muy bajo (~15 min) / **Medio** (cumplimiento ISC de `04-dependencias-licencias.md`) | **No requiere PO ni ADR.** **S07** (pantalla «Acerca de / Licencias», o script de build) — mantener anotado. |
| 4 | **Alinear textos de `hexagonal-architecture.md` (§3 `EraseLegacyStorage`), `ADR-023` (cifras reales tras #28) y corregir nota de `S04-T0-entrega.md` sobre `ChangeMemberStatus`** | Trazabilidad limpia antes de seguir creciendo en S04 | Muy bajo (~10 min) / **Bajo-Medio** | **No requiere PO ni ADR.** **Siguiente PR documental o cierre de S04.** |
| 5 | **Planificar verificación física (pellizco + heap S10 en 20 ciclos) y casos de uso de `D-32` (`TV1-029`)** | Cierra los dos pendientes explícitos de `ADR-004` y completa el camino dominio → aplicación → UI de `D-32` | Medio / **Medio** | **No requiere PO ni ADR** (`D-10` y `D-32` ya aprobados). **S04 (`TV1-029` y cierre S04 / S07).** |

---

## 6. Riesgos específicos para lo que queda de S04 (fuera de alcance actual)

### 6.1 `TV1-027`: pintar países, tooltip y nombres en español sobre `MapViewModel`
- **Contrato actual de `MapViewModel` (`map-view-model.ts:22-26`):** solo contiene `{ projection, paintedCountries: ReadonlyMap<string, string> }` y `WorldMapCallbacks` solo expone `{ countryClicked, viewportChanged }`. `world-atlas.ts:10` solo extrae `nameEn` del TopoJSON, y `D3WorldMapRenderer.applyFills()` solo asigna `.style('fill')`.
- **Riesgos a vigilar:**
  1. **Desalineación de `CountryKey` entre `world-atlas`, `CountryCatalog` y datos legacy:** `world-atlas.ts:27` genera la clave como `String(f.id)` si existe (con ceros a la izquierda, p. ej. `'040'`) o `name.replace(/\s+/g, '_')` si falta. El `BundledCountryCatalog` (nombres en español y total de países `RN-32`) y los datos importados del legacy deben usar exactamente esa misma normalización de clave para evitar países pintados sin nombre ES o inaccesibles desde la lista lateral.
  2. **Tooltip accesible en móvil y CSP `style-src`:** `d3-world-map-renderer.ts:112-115` solo maneja `'click'` con `stopPropagation()`. Al añadir eventos `pointerenter`/`pointermove`/`pointerleave` para tooltip sin fugar listeners en `destroy()`, en táctil no hay hover estable (el toque dispara `click`), y si el tooltip posicionado usa `style` inline en plantilla está cubierto por `style-src 'unsafe-inline'` (`tools/csp.mjs:12`), pero conviene usar clases/`transform` limpias y `aria-live` o lista lateral accesible sin `innerHTML` (DR-12).
  3. **Colores por tema y `is-painted`:** al repintar dinámicamente el `MapViewModel` sin cambiar `projection`, asegurar que `applyFills()` conserve buen contraste de borde (`--tr-map-selected-stroke`) sobre `daylight` y `obsidian`.

### 6.2 `NominatimGeocoder` tras puerto `Geocoder`, CSP y política OSMF (`TV1-028`)
- **CSP (`app/tools/csp.mjs:15`):** `connect-src 'self' https://nominatim.openstreetmap.org` ya está en la política única del proyecto.
- **Riesgos a vigilar:**
  1. **Límite global 1 req/s y `Referer` (política OSMF verificada en `04-dependencias-licencias.md:53-57,84-88`):** `NominatimGeocoder` con cola ≤ 1 req/s solo limita **por pestaña**; el límite real de Nominatim es **por aplicación** (riesgo aceptado por D-12/ADR-015, mitigado con caché memoria + IndexedDB por consulta normalizada + `accept-language` y prohibición estricta de autocomplete en red al teclear). Además, `fetch` en navegador no permite fijar `User-Agent` personalizado: hay que verificar explícitamente que `Referrer-Policy` en hosting (`serve-dist.mjs` / Netlify) no sea `no-referrer` para que llegue el origen en `Referer`.
  2. **Kill switch `/config/features.json` y Service Worker (S04/S07):** debe poder desactivar Nominatim sin nueva release (`04-dependencias-licencias.md:88`), evitando que una caché agresiva del SW futuro sirva el estado viejo.
  3. **E2E offline / CSP estricta:** `e2e/planner.spec.ts:16-20` considera fallo cualquier petición fuera de `origin`. Al probar `NominatimGeocoder` en E2E será necesario interceptar `nominatim.openstreetmap.org` con `page.route` para no depender de red externa ni generar tráfico a OSMF en CI.

### 6.3 `Money` y tasas de cambio (`TV1-030` y `D-33`, `ADR-018`)
- **Escala COP y lectura de formulario (`shared/kernel/domain/money.ts:6,45-53`):** `MONEY_SCALE = 2` almacena `amountMinor` entero en escala 2 también para `COP`, mientras `ADR-018` exige presentar `COP` con 0 decimales (y el legacy usa enteros en COP con tasa `4650`). En `TV1-030` (presupuesto y tarifas personalizadas) conviene encapsular un helper de formato/lectura por moneda que no asuma `2` decimales visibles para `COP`, evitando multiplicar o dividir por `100` de forma inconsistente entre `Money` y UI.
- **Conversión de la meta de presupuesto (`D-33`):** `S03-decisiones-po.md:28` establece que la meta pasa a convertirse con `StaticExchangeRateTable` (`legacy-2026-11`) al cambiar `baseCurrency`, avisando del nuevo importe. Hay que cuidar dos invariantes al diseñarlo en `trips`/`planning`:
  1. `trips/domain` sigue sin importar infraestructura: el puerto `ExchangeRateProvider` vive en `shared/kernel/application`, el caso de uso (`UpdateTripDefinition` o equivalente) calcula la conversión `half-even` fuera de la entidad pura o pasándole la tasa aplicada, y el dominio registra la meta convertida sin redondeos implícitos ocultos.
  2. Avisar claramente de la pérdida por redondeo si alguien alterna `EUR → USD → EUR` repetidamente (no es reversible al céntimo sin mantener un importe original o confirmar la conversión).

---

## 7. Veredicto

- **Veredicto parcial sobre `main` (`f36e8ed`, PR #27 + PR #28):** **LISTO CON OBSERVACIONES** para continuar con el resto de S04 (`TV1-027` a `TV1-030` y `NominatimGeocoder`).
- No hay hallazgos bloqueantes y toda la batería de CI local (`npm ci`, lint, Prettier, TypeScript, depcruise 438/1840, selftest 66/29, casos financieros, 417 tests y 46 E2E) pasa tras fusionar ambos PR. Se recomienda atender **M1** (`ProfileStore.rename`) y **m1** (`refresh()` en proyecciones planas de `D3WorldMapRenderer`) al inicio del siguiente bloque de S04 para evitar deuda técnica acumulativa antes de `TV1-027` y `TV1-028`.
