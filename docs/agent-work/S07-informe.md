# Sprint 7: informe de cierre técnico y preparación Release V1 (`v1.0.0`)

> PWA, calidad integrada, rediseño UX, marca 2027, despliegue en 3 entornos y puerta `V1 → V2`. Del 02-dic al 13-dic-2026.
> Estado: **candidata `V1.0.0` preparada en `development` y `staging`** (`chore/S07-cierre` integrada en ambas ramas; `main` sin cambios posteriores a `a6490c7`), pendiente únicamente de la UAT (`D-62`), el PR `staging → main` y la aprobación explícita del PO para fijar la fecha en `CHANGELOG.md` y crear el tag `v1.0.0`.
> Segunda opinión y su resolución: [docs/second-reviews/S07/](../second-reviews/S07/s07-cierre-second-review.md). Decisiones del PO: [S07-decisiones-po.md](S07-decisiones-po.md) (rondas 10 y 11, `D-56`–`D-73`).

## 1. Cómo se trabajó

- **Arranque técnico (`T0`):** formalizadas `D-56`–`D-62`, el reparto de archivos (`S07-arranque.md`) y la matriz offline por funcionalidad (`docs/architecture/offline-matrix.md`).
- **PWA y geocodificación offline (`T1` `#64`, `T2` `#65`):**
  - `TV1-038a`: `@angular/service-worker` `22.3.0`, `manifest.webmanifest`, iconos de marca, `AppUpdatePort` / `SwUpdateAdapter` (`D-57`) con recuperación ante `unrecoverable`, y `e2e/pwa.spec.ts`.
  - `TV1-038b`: `TravelerDb v7` (`geocodeCache`, TTL 30 días medido con `Clock`), `/config/features.json` fuera del precache con `cache: 'no-store'` y degradación controlada a `PopularCitiesGeocoder` con atribución OSM (`e2e/geocoding-offline.spec.ts`).
- **Calidad integrada (`T3` `#67`, `T4` `#68`, `T5` `#69`, `T6` `#70`, `T7` `#71`):**
  - `TV1-039a`: `e2e/flows/full-journey.spec.ts` (recorrido completo online y offline con SW activo).
  - `TV1-039b`: `@axe-core/playwright` (`e2e/a11y.spec.ts`) con 0 violaciones críticas/serias en `obsidian` y `daylight`, navegación por teclado y `e2e/responsive.spec.ts` (`360`/`768`/`1280` px).
  - `TV1-040a`: `e2e/upgrade/restore-upgrade.spec.ts` (instalación limpia, legacy `v3`/`v2`, `Dexie v6 → v7`, `SW N → N+1`) y `docs/runbooks/restore.md`.
  - `TV1-040b`: `netlify.toml` sincronizado con `app/tools/csp.mjs` (`check-netlify-csp.mjs`), auditoría móvil (`LCP` 344 ms, `CLS` 0, proxy `INP` 184 ms), privacidad (`D-07`/`D-52`/`D-61`) y `npm audit --omit=dev` (`0` vulnerabilidades) en `docs/reports/S07/calidad-privacidad.md`.
  - `T7`: limpieza de `[m3]` S06 en `RegisterPayment` (*magic bytes*) y `m2`/`m3` S05 en `SetTripCover`.
- **Release V1, UX `S07-1`, marca 2027 y ronda 11 (`#72`, `#73`, `#74`, `#66`):**
  - Versión `1.0.0` en `app/package.json` y Perfil / *Acerca de*, `CHANGELOG.md`, `V1-checklist.md`, rediseño UX (`D-63`), kit de marca 2027 (`D-64`), `P05` Estadísticas (`D-67`), pincel/lista de países y E2E `TV1-027` reactivado (`D-68`), puerta única en el kernel (`RouteApprovalReader`/`RouteApprovalCommands`) y modo borrador (`D-70`), separador de miles (`D-66`) y anclas de portada (`D-72`).
- **Despliegue Coolify en 3 entornos y estabilización post-release (`#75`–`#85`):**
  - `deploy/coolify/` (`development`, `staging`, `production`) con Node `24-alpine`, nginx con CSP idéntica a `csp.mjs`, `/healthz`, MIME `application/manifest+json`, `X-Robots-Tag: noindex, nofollow` en entornos de prueba y dominios provisionales `*.apps.serbaros.com`, y franja `DEV`/`STAGING`.
  - Correcciones post-despliegue: `TRAVELER_ALREADY_STARTED` en portada (`#81`/`#83`) y `installMode: "prefetch"` en `lazy-chunks` (`#84`/`#85`) para garantizar uso en modo avión desde el primer arranque.
  - Prueba física móvil **`D-60`** validada por el PO en **Samsung Galaxy S24 FE · Android · Chrome**.
- **Evolución y pulido de candidata `V1.0.0` (`#86`–`#92`, `2802caa`, 11–13 dic):**
  - Mapa del Planificador (`#86`/`#87`, `ADR-004`): zoom máximo a ×300, etiquetas sin solapes (`map-label-layout.ts`) y retirada definitiva del pincel/lista de países en el Planificador (países derivados de las paradas `RN-30` y visibles en `P05` Estadísticas).
  - Panel del mapa y rediseño de Rutas (`#88`–`#90`): mapa a pantalla completa con panel de Paradas/Orígenes, selector compartido de rutas (`tr-route-picker`), línea de tiempo, km con miles y tiempo estimado por tramo.
  - Rediseño de Presupuesto (`#91`/`#92` + `2802caa`): tarjeta resumen jerárquica, hospedaje gratuito «Casa 0 €» por parada y en bloque (`SetFreeStays`), edición en línea de meta (`SetBudgetGoal`), desglose maestro-detalle, iconos Lucide y notas de tramo legibles.
  - Limpieza final (`chore/S07-cierre`): retirada de la variante `recent` sin uso en `TripCardComponent` (`P03` «Mis viajes» como pantalla de inicio única).

## 2. Estado por historia

| ID | Historia | Estado | Evidencia |
| --- | --- | --- | --- |
| `TV1-038` | PWA instalable, SW, offline y caché IndexedDB Nominatim | **Hecho** | `ngsw-config.json`, `manifest.webmanifest`, `AppUpdatePort`, `TravelerDb v7`, `offline-matrix.md`, `e2e/pwa.spec.ts`, `e2e/geocoding-offline.spec.ts`, `#84`/`#85` (`prefetch`). |
| `TV1-039` | E2E integrados, a11y WCAG 2.1 AA y responsive | **Hecho** | `e2e/flows/full-journey.spec.ts` (online/offline), `e2e/a11y.spec.ts` (`obsidian`/`daylight`, teclado/foco), `e2e/responsive.spec.ts` (`360`/`768`/`1280`). |
| `TV1-040` | Restore/upgrade, rendimiento, privacidad, seguridad y release V1 | **Parcial** _(falta UAT `D-62` y tag)_ | `e2e/upgrade/restore-upgrade.spec.ts`, `docs/runbooks/restore.md`, `calidad-privacidad.md`, `netlify.toml`, `deploy/coolify/`, `D-60` validada en Galaxy S24 FE; resta UAT `D-62` y `v1.0.0`. |

## 3. Comprobaciones reales sobre la candidata `V1.0.0` (13-dic-2026)

| Paso | Resultado real observado |
| --- | --- |
| Guardarraíl `legacy/index.html` | SHA-256 `5279957D444F335B423BAEF5505614F165C748113024BBB80C02FAF40B228001` (idéntico a `legacy/SHA256SUMS`). |
| Estáticos, arquitectura y casos | `format:check`, `lint`, `typecheck`, `arch` (**`879` módulos / `5071` deps, `0` violaciones**), `arch:selftest` (**`66`/`29`**), `check:cases` (**`18` casos, `17` bloques `net = 0.00`**) y `check-netlify-csp.mjs`: Exit 0. |
| Unitarios e integración | `npm run test:ci`: Exit 0 (`20.29s`) · **`168` archivos / `1264` tests en verde**. |
| Build de producción | `npm run build -- --verbose`: Exit 0 (`20.703s`) · Inicial **`588,67 kB`** raw / **`139,02 kB`** transferidos (`main` `429,43 kB` + `styles` `159,24 kB`), dentro de `ADR-023` (`650 kB` / `180 kB`). |
| Auditoría runtime | `npm audit --omit=dev`: **`0` vulnerabilidades**. |
| E2E | Suite completa previa a la retirada de la variante `recent` en `trip-card`: **`136 ok`**, **`8 skipped`** por proyecto (`escritorio` vs `movil`), **`0 failed`**. Tras la limpieza de `trip-card`, pasada dirigida de `trips.spec.ts`, `smoke.spec.ts` y `photos.spec.ts`: **`42 ok`**, **`2 skipped`** por proyecto, **`0 failed`**. |

## 4. Puerta `V1 → V2` y backlog `V1.1`

- **Puerta `V1 → V2`:** 4 de 5 condiciones cumplidas (backup/restore probado, dominio y contratos documentados, seguridad y privacidad revisadas, fixtures financieros aprobados); solo resta «V1 aceptada» (UAT `D-62`, PR `staging → main` y tag `v1.0.0`).
- **Backlog `V1.1`:** alcance funcional diferido (`D-56`: desglose por persona `D-54`, tarjetas de `P04`, bitácora en `P06`, `ownleg_*`), `deletePayment` en borrador (`[m2]`), `workflow_dispatch` / actions Node 24 en `ci.yml` (`[m3]`), y deuda menor heredada de `agenda` (`m6`/`m7` S05).
