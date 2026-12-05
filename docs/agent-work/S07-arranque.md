# S07 · Arranque técnico — PWA, calidad integrada y release V1

> Rama `chore/S07-arranque`, 02-dic-2026, sobre `main` en `8f93ed0` (S06 cerrado).
> Historias del sprint: **TV1-038** (PWA instalable, Service Worker, offline y caché IndexedDB de Nominatim) · **TV1-039** (E2E integrados, accesibilidad WCAG 2.1 AA y responsive) · **TV1-040** (restore/upgrades, rendimiento, privacidad, seguridad cliente y release `v1.0.0`).
> Decisiones del PO: [`S07-decisiones-po.md`](S07-decisiones-po.md) (ronda 10, `D-56` a `D-62`). Matriz offline: [`docs/architecture/offline-matrix.md`](../architecture/offline-matrix.md).

## 1. Modo de ejecución y orden de integración

El sprint se ejecuta **en serie**, una tarea cada vez, cada una en su propia rama creada desde `main` actualizada y con un PR pequeño y verificable. Ningún push, PR, merge, despliegue, tag ni release se ejecuta sin aprobación explícita del PO en la conversación activa.

| Orden | Tarea | Historia / Alcance | Rama | Puerto E2E | Depende de |
| --- | --- | --- | --- | --- | --- |
| 0 | `T0` | Decisiones PO (`D-56`–`D-62`), este acuerdo de arranque y matriz offline | `chore/S07-arranque` | — | `main` (`8f93ed0`) |
| 1 | `T1` | `TV1-038a`: Angular Service Worker, `manifest.webmanifest`, iconos de marca, `AppUpdatePort` (`D-57`), E2E offline real y medición de bundle (`ADR-023`) | `feature/TV1-038a-pwa-sw` | `4401` | `T0` |
| 2 | `T2` | `TV1-038b`: caché IndexedDB 30 días de Nominatim (`Dexie v7`), interruptor `/config/features.json` fuera del precache y degradación local con atribución OSM | `feature/TV1-038b-nominatim-cache` | `4402` | `T1` |
| 3 | `T3` | `TV1-039a`: E2E integrados del recorrido completo (escritorio, móvil y variante offline tras precarga del SW) con datos 100 % sintéticos | `test/TV1-039a-e2e-integrados` | `4403` | `T1`, `T2` |
| 4 | `T4` | `TV1-039b`: accesibilidad automática (`@axe-core/playwright`, WCAG 2.1 AA en `obsidian` y `daylight`), teclado/foco y responsive (`360`, `768`, `1280` px) | `test/TV1-039b-a11y-responsive` | `4404` | `T3` |
| 5 | `T5` | `TV1-040a`: restore y migraciones en instalación limpia y en upgrade (`IndexedDB` S05/S06, `LocalStorage` legacy `v4`/`v3`/`v2` y SW `N → N+1`) + runbook de restore | `test/TV1-040a-restore-upgrade` | `4405` | `T2` |
| 6 | `T6` | `TV1-040b`: auditoría de rendimiento móvil (`LCP`, `INP`, `CLS`, mapa con carga), privacidad (`D-07`, `D-52`, `D-61`, Cache API y logs), CSP/Netlify (`D-59`) y `npm audit` | `chore/TV1-040b-calidad-privacidad` | `4406` | `T1`–`T5` |
| 7 | `T7` | Limpieza técnica acotada (`D-56`: `[m3]` de S06 en `RegisterPayment` y `m2/m3` de S05 en `SetTripCover`) | `fix/S07-limpieza` | `4407` | `T6` |
| 8 | `T8` | Release V1 (`1.0.0` en `package.json` y Perfil/Acerca de, `CHANGELOG.md`, `docs/release/V1-checklist.md`, preview en Netlify `D-59`, prueba física `D-60`, UAT `D-62` y puerta `V1 → V2`) | `chore/S07-release-v1` | `4408` | `T1`–`T7` |
| 8b | `S07-1` | Test y mejoras UX/UI pre-release (navegación móvil/tablet/escritorio, Collapsing Hero Header con `IntersectionObserver`, portada en modo oscuro, `Viajes` como Home, `Estadísticas` y batería E2E/unit) | `chore/S07-release-v1` | `4408` | `T8` |
| 9 | `T9` | Cierre de S07: segunda opinión, resolución, `S07-informe.md`, `parity-matrix.md`, ADRs al día y seguimiento local (`pendientes-subir.json`) | `chore/S07-cierre` | `4409` | `T8`, `S07-1` |

> **Regla operativa E2E (`O6`):** todos los E2E locales se lanzan con `E2E_WORKERS=2` y el `E2E_PORT` asignado a la tarea; nunca se ejecutan dos instancias de Playwright simultáneamente sobre el mismo árbol de trabajo.

## 2. Reparto estricto de archivos por tarea

Si una tarea necesita modificar un archivo asignado a otra tarea o añadir otra versión de `TravelerDb`, se detiene y se consulta primero al PO.

| Tarea | Archivos permitidos |
| --- | --- |
| `T0` | `docs/agent-work/S07-decisiones-po.md`, `docs/agent-work/S07-arranque.md`, `docs/architecture/offline-matrix.md` |
| `T1` | `app/package.json` y `app/package-lock.json` (`@angular/service-worker` exacto, regenerado con npm Linux según `ADR-021`), `app/angular.json`, `app/ngsw-config.json`, `app/index.html`, `app/public/manifest.webmanifest`, `app/public/icons/**`, `app/src/app/app.config.ts`, `app/src/app/core/app-update/**`, `app/src/app/core/shell/**` (aviso de actualización `D-57`), `app/tools/serve-dist.mjs` (si requiere servir `ngsw.json`/`webmanifest` con MIME y `no-cache`), `app/e2e/pwa.spec.ts`, `docs/architecture/decisions/ADR-008-v1-local-first-pwa.md`, `docs/architecture/decisions/ADR-021-versiones-stack-v1.md` |
| `T2` | `app/src/app/shared/infrastructure/db/planning-tables.ts` y `traveler-db.ts` (**única tarea que añade `version(7)`** con `geocodeCache` + spec de upgrade en `traveler-db.spec.ts`), `app/src/app/features/planning/application/**` (puerto de caché y gate remoto si aplica), `app/src/app/features/planning/infrastructure/dexie/**` (adaptador Dexie de caché 30d), `app/src/app/features/planning/infrastructure/geocoding/**` (`NominatimGeocoder` + lector de `/config/features.json`), `app/src/app/features/planning/presentation/**` (mensaje de degradación y atribución OSM), `app/src/app/features/planning/planning.providers.ts`, `app/public/config/features.json`, `app/ngsw-config.json` (solo si hace falta confirmar exclusión explícita de `/config/**`), `app/e2e/geocoding-offline.spec.ts`, `docs/architecture/decisions/ADR-015-geocoding-puerto-nominatim.md` |
| `T3` | `app/e2e/flows/**`, `app/e2e/fixtures/**` (datos sintéticos `@example.com`, `X000000nT`) |
| `T4` | `app/package.json` y `app/package-lock.json` (`@axe-core/playwright` exacto, lockfile Linux), `app/e2e/a11y.spec.ts`, `app/e2e/responsive.spec.ts` (o sección dedicada en `a11y.spec.ts`) y ajustes puntuales en componentes de `presentation/` o `shared/ui/` donde aparezca una violación seria/crítica o un problema de foco/desborde |
| `T5` | `app/e2e/upgrade/**`, `docs/testing/fixtures/legacy/**` (si hacen falta variantes adicionales sintéticas), `docs/runbooks/restore.md` |
| `T6` | `netlify.toml` y/o `app/public/_headers` + script de sincronización/verificación con `app/tools/csp.mjs` (`D-59`), `docs/reports/S07/calidad-privacidad.md`, `docs/architecture/decisions/ADR-016-renderizado-seguro-csp.md`, `docs/architecture/decisions/ADR-023-presupuesto-bundle-inicial.md` |
| `T7` | `app/src/app/features/finance/application/saldos.use-cases.ts` (+ spec, `[m3]` S06), `app/src/app/features/trips/trips.providers.ts` y `presentation/**` (+ spec, `m2/m3` S05) |
| `T8` | `app/package.json` y `app/package-lock.json` (`"version": "1.0.0"`), `app/src/app/features/profile/presentation/**` (versión visible en Perfil / Acerca de, `D-58`), `CHANGELOG.md`, `docs/release/V1-checklist.md` |
| `S07-1` | `app/src/app/core/shell/**`, `app/src/app/core/trip-workspace/**`, `app/src/app/features/reporting/**`, `app/src/app/features/agenda/presentation/**`, `app/src/app/features/bookings/presentation/**`, `app/src/app/shared/components/**`, `app/src/styles.css`, `app/e2e/**`, `docs/agent-work/S07-arranque.md` |
| `T9` | `docs/second-reviews/S07/**`, `docs/agent-work/S07-informe.md`, `docs/functional-specification/parity-matrix.md`, ADRs con cierre S07 y seguimiento local en `planning/05_seguimiento/` (no versionado) |

## 3. Contratos, puertos y límites arquitectónicos de S07

1. **Actualización de la PWA (`T1`, `D-57`):**
   - Puerto `AppUpdatePort` en `app/src/app/core/app-update/app-update.port.ts` (señal `updateAvailable: Signal<boolean>`, método `activateUpdate(): Promise<boolean>`, notificación de fallo irrecuperable `unrecoverable: Signal<boolean>` para ofrecer recarga limpia si el navegador pierde un chunk en caché).
   - Adaptador `SwUpdateAdapter` en `app/src/app/core/app-update/sw-update.adapter.ts` (único archivo que importa `SwUpdate` de `@angular/service-worker`).
   - `ShellComponent` consume únicamente `AppUpdatePort` y muestra la barra accesible «Hay una versión nueva disponible · Recargar».
   - `domain` y `application` permanecen 100 % libres de `@angular/service-worker`, `navigator.serviceWorker` y `caches` (`DR-02`).

2. **Caché persistente e interruptor de Nominatim (`T2`, `D-12`, `ADR-015`):**
   - **Esquema `Dexie v7`** en `traveler-db.ts` y `planning-tables.ts` (`PlanningDbTables` según `DR-13c`): tabla `geocodeCache` indexada por `queryKey` (consulta normalizada en minúsculas + idioma/límite) e índice `expiresAt` para purga oportunista de entradas caducadas (TTL = 30 días = `2_592_000_000` ms, medido con `Clock`).
   - Puerto `GeocodingCache` (o contrato equivalente en `features/planning/application/` o `infrastructure/geocoding/`) con adaptador `DexieGeocodingCache` en `features/planning/infrastructure/dexie/` (`DR-13b`) y doble en memoria en `testing/`.
   - **Kill switch remoto** en `app/public/config/features.json` (`{ "nominatimEnabled": true }`), excluido explícitamente de `ngsw-config.json` (nunca precacheado; consultado con `cache: 'no-store'` y timeout corto). Si `nominatimEnabled === false`, si el navegador está sin red o si Nominatim falla, el buscador degrada a `PopularCitiesGeocoder` mostrando un aviso claro y manteniendo la atribución a OpenStreetMap cuando proceda.
   - `geocodeCache` es caché efímera reproducible: **no** entra en el JSON de respaldo de viajes (`ADR-005`) ni contiene PII, y se limpia en «Borrar todos los datos locales».

3. **Política de `ngsw-config.json` (`T1`, `ADR-008`, `ADR-007`):**
   - `assetGroups`:
     - `app-shell` (`installMode: "prefetch"`, `updateMode: "prefetch"`): `/index.html`, `/manifest.webmanifest`, `/favicon.ico`, `/favicon.svg`, `/apple-touch-icon.png`, `/theme-boot.js`, bundles iniciales CSS/JS.
     - `app-assets` (`installMode: "prefetch"`, `updateMode: "lazy"`): `/atlas/countries-110m.json`, `/icons/**`, fuentes autoalojadas (`*.woff2` de Inter y Rubik).
     - `lazy-chunks` (`installMode: "lazy"`, `updateMode: "prefetch"`): chunks JS diferidos de rutas y exportadores (`shell-routes`, `planner-page`, `balance-page`, `SafeHtmlReportRenderer`, `D3MapImageRenderer`, etc.).
   - **Exclusiones explícitas (`navigationUrls` / archivos omitidos):** `/config/**` fuera de `assetGroups`; **cero `dataGroups`** para datos de usuario ni para `https://nominatim.openstreetmap.org` (nada de Cache API para respuestas de geocodificación ni datos personales).

4. **Despliegue previo en Netlify antes del tag (`D-59`, `D-60`, `D-62`):**
   - Se versiona la configuración de cabeceras y redirecciones de Netlify en raíz (`/`) sincronizada con `app/tools/csp.mjs`.
   - En `T8`, antes de etiquetar `v1.0.0`, se valida una primera preview HTTPS en Netlify para verificar cabeceras reales, instalación PWA, pellizco táctil en dispositivo físico (`D-60`) y guion UAT (`D-62`).

## 4. Batería obligatoria por cada PR de código

En `app/`:
1. `npm run format:check`
2. `npm run lint`
3. `npm run typecheck`
4. `npm run arch`
5. `npm run arch:selftest`
6. `npm run check:cases`
7. `npm run test:ci`
8. `npm run build` (registrando peso raw y transferido del bundle inicial frente al presupuesto `650 kB` / `180 kB` de `ADR-023`; si `main` supera `~560 kB`, evaluar diferir `CanvasImageCompressor` `[O2]`)
9. `E2E_WORKERS=2 E2E_PORT=<puerto-tarea> npm run e2e`

## 5. Riesgos principales y mitigación

| Riesgo | Mitigación en S07 |
| --- | --- |
| Chunks diferidos obsoletos tras desplegar nueva versión (`ChunkLoadError` / pantalla en blanco) | `updateMode: "prefetch"` en `lazy-chunks`, manejo de `SwUpdate.unrecoverable` + aviso «Recargar» (`D-57`) y test específico de upgrade `N → N+1` en `T5` |
| `/config/features.json` atrapado en precache del SW o caché HTTP del CDN | Excluido de `ngsw-config.json`, leído con `fetch('/config/features.json', { cache: 'no-store' })` y cabecera `Cache-Control: no-cache` en Netlify y `serve-dist.mjs` |
| Lockfile inválido en CI Linux tras instalar paquetes en Windows (`ADR-021`) | Regenerar `app/package-lock.json` con npm de Linux (WSL o contenedor `node:24`) antes de cada commit en `T1` y `T4`, y comprobar `npm ci` |
| Falsos positivos de offline en Playwright (`context.setOffline(true)` sin SW controlando la página) | Esperar explícitamente a `navigator.serviceWorker.ready` y verificar `navigator.serviceWorker.controller !== null` tras recarga antes de cortar la red |
| Colisión en migración de `TravelerDb` | Solo `T2` toca `traveler-db.ts` (`version(7)`), con prueba de upgrade desde `v6` sin pérdida de registros existentes |
