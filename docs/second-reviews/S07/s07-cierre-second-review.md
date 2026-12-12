# Segunda opinión de cierre de S07 · Traveler by Serbaros (V1 · `TV1-038`..`TV1-040`)

- **Fecha:** 2026-12-10 (actualizado el 2026-12-11 tras `#83`–`#85` y `D-60`)
- **Rol ejecutado (en solo lectura sobre `origin/main`):** `second-reviewer`
- **Commit auditado en `origin/main`:** `23a77f5` (revisión inicial) → `675e42a` (`Merge pull request #85 from SergioBtosO/staging`, que incorpora `#81`/`#83` `TRAVELER_ALREADY_STARTED` y `#84`/`#85` `installMode: "prefetch"` en `lazy-chunks`)
- **Estado de ramas remotas al actualizar `T9`:**
  - `origin/main`: `675e42a` (`#85`)
  - `origin/staging`: alineada tras `#83` y `#85`
  - `origin/development`: alineada con `origin/staging`
  - **Tags:** ninguno (`git tag -l` vacío; `v1.0.0` aún no creado)

---

## Resumen ejecutivo

La entrega de **S07** (`PR #64`–`#80` en `origin/main`, más `#81` en `origin/staging` y `origin/development`) completa la conversión a **PWA local-first** (`TV1-038`: `@angular/service-worker` `22.3.0`, `manifest.webmanifest`, `AppUpdatePort` tras `D-57`, caché IndexedDB 30 días de Nominatim en `Dexie v7` e interruptor `/config/features.json`), la **calidad integrada** (`TV1-039`: recorrido completo online y offline, `@axe-core/playwright` en `obsidian` y `daylight`, teclado/foco y responsive `360`/`768`/`1280` px) y el **endurecimiento de release V1** (`TV1-040`: restore/upgrade `v6 → v7` y `SW N → N+1`, CSP sincronizada en `netlify.toml` y `deploy/coolify/`, auditoría de privacidad/rendimiento, `0` vulnerabilidades en `npm audit --omit=dev`, versión `1.0.0`, kit de marca 2027, rediseño `S07-1`, `P05` Estadísticas y puerta única `D-70`).

En el clon aislado de `origin/main` (`23a77f5`) pasan en verde: `format:check`, `lint`, `typecheck`, `arch` (**`874` módulos / `5030` dependencias, `0` violaciones**), `arch:selftest` (**`66` infracciones / `29` reglas**), `check:cases` (**`18` casos, `17` bloques `net = 0.00`**), `check-netlify-csp.mjs`, `test:ci` (**`167` archivos / `1247` tests**), `build` (**`578,72 kB` raw / `137,67 kB` transferidos**, dentro de `650 kB` / `180 kB`), `npm audit --omit=dev` (**`0` vulnerabilidades**) y la batería E2E completa con `E2E_WORKERS=2` y `E2E_PORT=4420` (**`134 ok`, `8` omitidos por proyecto, `0` fallos**).

**Veredictos:**
- **Cierre técnico de S07:** **LISTO CON OBSERVACIONES** (el código, los límites hexagonales y las baterías automatizadas están en verde).
- **Creación del tag `v1.0.0` y puerta `V1 → V2`:** **NO LISTO** — bloquean el tag: **`[M1]`** integrar el **PR #83** (`TRAVELER_ALREADY_STARTED` en portada, ya validado en `staging`), **`[M2]`** completar la **prueba física móvil (`D-60`)** y la **UAT del PO (`D-62`)** en `docs/release/V1-checklist.md` más el cierre documental `T9` (`S07-informe.md` y resolución).

---

## 1. Alcance: commits, ramas, PRs y archivos revisados

Rango auditado en `origin/main`: `8f93ed0..23a77f5` (`337` archivos, `+13.797` / `-3.313` líneas):

- **PR #64 (`TV1-038a`):** PWA con `@angular/service-worker`, `manifest.webmanifest`, iconos de marca, `AppUpdatePort` / `SwUpdateAdapter` (`D-57`) y `e2e/pwa.spec.ts`.
- **PR #65 (`TV1-038b`):** `Dexie v7` (`geocodeCache`, TTL 30 días), `/config/features.json` fuera del precache y degradación a `PopularCitiesGeocoder` (`e2e/geocoding-offline.spec.ts`).
- **PR #67 (`TV1-039a`):** `e2e/flows/full-journey.spec.ts` (recorrido completo online y offline con SW activo).
- **PR #68 (`TV1-039b`):** `@axe-core/playwright` (`e2e/a11y.spec.ts`), teclado/foco y `e2e/responsive.spec.ts` (`360`/`768`/`1280` px).
- **PR #69 (`TV1-040a`):** `e2e/upgrade/restore-upgrade.spec.ts` (instalación limpia, legacy `v3`/`v2`, upgrade `v6 → v7` y `SW N → N+1`) y `docs/runbooks/restore.md`.
- **PR #70 (`TV1-040b`):** `netlify.toml`, `app/tools/check-netlify-csp.mjs`, `docs/reports/S07/calidad-privacidad.md` y actualización de `ADR-016` / `ADR-023`.
- **PR #71:** limpieza técnica `T7` (`[m3]` S06 en `RegisterPayment` por *magic bytes*, `m2`/`m3` S05 en `SetTripCover`).
- **PR #72 + #73 + #74 + #66:** `chore/S07-release-v1` (versión `1.0.0`, `CHANGELOG.md`, `V1-checklist.md`, rediseño `S07-1`, `P05` Estadísticas, puerta única `D-70`, kit de marca 2027 `#73`, ronda 11 del PO `#74` y anclas del onboarding `#66`).
- **PR #75–#80:** configuración de Coolify para 3 entornos (`deploy/coolify/`), Dockerfile Node 24 (`#76`), `X-Robots-Tag: noindex` (`#77`, `#79`), MIME `application/manifest+json` (`#78`), franja de entorno `DEV`/`STAGING` y `environment.json` sin errores sin red (`#80`).
- **Solo en `origin/staging` y `origin/development` (`c7edc54`, PR #81; pendiente en PR #83 → `main`):** `dba4dc6` (`fix(profile): la portada entra en la app si el dispositivo ya tiene Viajero`) y `35ffffc` (`test(e2e): groups espera el diálogo antes de buscar «Siguiente» en móvil`).

---

## 2. Estado de hallazgos previos (`B0`–`B11` de la revisión preliminar v3)

_(Referencia: `planning/S07-revision-preliminar-segunda-opinion.md` v3, `09-dic-2026`)._

| ID | Hallazgo previo (v3) | Estado actual en `23a77f5` | Evidencia verificada |
| --- | --- | --- | --- |
| **`B0`** | `package-lock.json` sin `@emnapi/*` para Linux | **Resuelto** | `npm ci` pasa en Linux CI y en local (`93f75da`). |
| **`B1`** | E2E `origins` móvil (reproducible) y `geocoding-offline` móvil (inestable) | **Resuelto** | Ambos pasan en `escritorio` y `movil` en la pasada completa (`e2e/origins.spec.ts:32`, `e2e/geocoding-offline.spec.ts:33,77`). |
| **`B2`** | `RN-27` cambiada (`90`/`450` km) sin decisión ni test de frontera | **Resuelto (`D-65`)** | Aprobada en `D-65`; `planning/domain/stop.spec.ts:19-29` prueba `0, 89.9, 90.1, 300, 449.9, 450.1, 2000` km. |
| **`B3`** | `D-50` separador de miles siempre + cast `'always' as unknown as boolean` | **Resuelto (`D-66`)** | Aprobada en `D-66`; `money-format.ts:1,28` usa `/// <reference lib="es2023.intl" />` y `useGrouping: 'always'` sin cast. |
| **`B4`** | Regex en `budget-fixtures.spec.ts` para adaptar `v1Display` | **Resuelto (`D-66`)** | `casos-financieros-S00.json` actualizado; `budget-fixtures.spec.ts:12` solo normaliza NBSP (`\u00a0`). |
| **`B5`** | `P05` Estadísticas implementada pese a `D-56`; `CHANGELOG` decía «pospuesto» | **Resuelto (`D-67`)** | `D-56` enmendada en `D-67`; `CHANGELOG.md:37,49`, `parity-matrix.md:23`, `offline-matrix.md:26` y E2E `e2e/planner.spec.ts:256`. |
| **`B6`** | Otros cambios de dominio sin decisión (`autoOriginGroups`, `RN-31`, avatares) | **Resuelto (`D-68`, `D-69`, `D-71`)** | Regularizados en ronda 11 y anotados en `parity-matrix.md:154-168` y `calidad-privacidad.md:44`. |
| **`B7`** | `AgendaApprovalReader`/`BalanceApprovalReader` duplicados y con métodos opcionales | **Resuelto (`D-70`)** | Eliminados ambos; único contrato `RouteApprovalReader` y `RouteApprovalCommands` en `shared/kernel/application/approval-gate.ts:25-42`, implementado en `bookings/application/route-approval.ts:18-75`. *(Ver observación menor `[m2]` sobre `deletePayment`).* |
| **`B8`** | PR #72 seguía creciendo con kit de marca 2027 (`#73`) | **Resuelto (`D-63`, `D-64`, `D-73`)** | Aprobada la marca 2027 y congelado el alcance (`D-73`); `ADR-023` actualizado. |
| **`B9`** | E2E `TV1-027` desactivado (`test.skip(true, ...)`) | **Resuelto (`D-68`)** | Pincel y lista plegable «Países» restaurados; test reactivado en `e2e/planner.spec.ts:197` (pasa en escritorio y móvil). |
| **`B10`** | `app/debug.log` sin seguimiento ni `.gitignore` | **Resuelto** | `debug.log` añadido a `.gitignore` (`ca26096`). |
| **`B11`** | `/brand/**` en precache del SW sin reflejar en docs | **Resuelto (`D-64`)** | Documentado en `ADR-008:35` y `offline-matrix.md:47`. |

---

## 3. Checklist de DoD de S07 (`TV1-038`..`TV1-040`), Puerta `V1 → V2` y decisiones

### 3.1 Historias y Definition of Done de S07

| Historia / Criterio | Estado | Evidencia verificada (`archivo:línea` o test) | Pendiente / Notas |
| --- | --- | --- | --- |
| **`TV1-038` · PWA, SW, manifest y caché Nominatim** | **Hecho** | `manifest.webmanifest:1-36` (marca 2027, `192`/`512`/`maskable`, servido como `application/manifest+json` en `nginx.conf:30-35` y `e2e/pwa.spec.ts:33`); `ngsw-config.json:4-47` (`app-shell`, `app-assets` con `/brand/**`, `lazy-chunks`, sin datos de usuario ni Nominatim); `/config/features.json` fuera de precache; `AppUpdatePort` + `SwUpdateAdapter` (`core/app-update/sw-update.adapter.ts:16-171`, único archivo con `SwUpdate`); `Dexie v7` `geocodeCache` (`traveler-db.ts:135-137`, `planning-tables.ts:20-35`); `offline-matrix.md:1-48`; `e2e/pwa.spec.ts` + `e2e/geocoding-offline.spec.ts`. | `ngsw-config.json:48-59` añade `dataGroups` (`runtime-environment` para `/config/environment.json`): actualizar nota en `ADR-008:32` y `calidad-privacidad.md:38` (`[m1]`). |
| **`TV1-039` · E2E integrados, a11y WCAG 2.1 AA y responsive** | **Hecho** | `e2e/flows/full-journey.spec.ts:302,309` (online y offline con SW activo en `escritorio` y `movil`); `e2e/a11y.spec.ts:49,93` (`@axe-core/playwright` en `obsidian` y `daylight` con `0` violaciones `critical`/`serious`, teclado y foco); `e2e/responsive.spec.ts:39` (`360`/`768`/`1280` px sin desborde). **Sin `skip` incondicionales:** los 8 `skipped` en `npm run e2e` son exclusivamente filtros de proyecto (`escritorio` vs `movil`). | — |
| **`TV1-040` · Restore/upgrade, rendimiento, privacidad, seguridad y release** | **Parcial** (técnico hecho; falta UAT/física) | `e2e/upgrade/restore-upgrade.spec.ts:16,53,221` (limpia, `v3`/`v2`, `Dexie v6 → v7`, `SW N → N+1`), `docs/runbooks/restore.md`; `calidad-privacidad.md:21-31` (`LCP` 344 ms, `CLS` 0, proxy `INP` 184 ms); bundle inicial **`578,72 kB`** raw / `137,67 kB` transf. (`ADR-023` actualizado pre-#80 a `576,67 kB`, no requirió diferir `CanvasImageCompressor`); CSP idéntica en `csp.mjs`, `netlify.toml` y `deploy/coolify/security-headers.conf`; `npm audit --omit=dev` = `0` vulns; `package.json:3` y `profile.page.html:105` en `1.0.0`; `CHANGELOG.md:5` en «Sin publicar». | Faltan prueba física móvil (`D-60`), UAT (`D-62`), PR #83 (`[M1]`) y cierre `T9` (`[M2]`). |

### 3.2 Puerta `V1 → V2`

| Condición de la puerta `V1 → V2` | Estado | Evidencia / Qué falta |
| --- | --- | --- |
| **1. V1 aceptada** | **Falta** | Faltan prueba física móvil (`D-60`), UAT firmada (`D-62`) en `docs/release/V1-checklist.md`, merge de PR #83 (`[M1]`) y cierre `T9` (`[M2]`). |
| **2. Backup / restore probado** | **Cumplida** | `e2e/upgrade/restore-upgrade.spec.ts`, `e2e/data-portability.spec.ts`, `e2e/s06-cover-backup.spec.ts`, `e2e/s06-finance-backup.spec.ts` y `docs/runbooks/restore.md`. |
| **3. Dominio y contratos documentados** | **Cumplida (con ajuste menor `[m1]`)** | `hexagonal-architecture.md`, `ADR-008`, `ADR-015`, `ADR-016`, `ADR-021`, `ADR-023`, `offline-matrix.md` y `parity-matrix.md` al día (salvo detalles menores de `[m1]`). |
| **4. Seguridad y privacidad revisadas** | **Cumplida** | `docs/reports/S07/calidad-privacidad.md` (`D-07`, `D-52`, `D-61`, `D-71`), `check-netlify-csp.mjs` OK, `npm audit --omit=dev` = `0` vulns, cabeceras verificadas en Coolify. |
| **5. Fixtures financieros aprobados** | **Cumplida** | `npm run check:cases`: `18` casos válidos, `17` bloques `net = 0.00`; `v1Display` alineado con `D-66` (`budget-fixtures.spec.ts` sin regex). |

### 3.3 Decisiones `D-56`..`D-73` y despliegue Coolify

- **Decisiones `D-56`..`D-73`:** Todas tienen respaldo verificable en código, tests o documentación: `D-56`/`D-67` (`P05` + limitaciones `V1.1` en `CHANGELOG.md:49`), `D-57` (`AppUpdatePort`), `D-58` (`1.0.0` + `CHANGELOG.md`), `D-59` (`netlify.toml` + Coolify), `D-60`/`D-62` (checklist pendiente de ejecución por PO), `D-61` (`calidad-privacidad.md`), `D-63` (`S07-1`), `D-64` (marca 2027), `D-65` (`stop.spec.ts`), `D-66` (`money-format.ts` + fixtures), `D-68` (`planner.spec.ts:197`), `D-69` (`auto-origin-groups.ts`), `D-70` (`approval-gate.ts`, `balance.store.ts:209`, `fund-panel.component.html`), `D-71` (`calidad-privacidad.md:44`), `D-72` (PR #66 en `91b6c3f`), `D-73` (alcance congelado).
- **Despliegue Coolify (`deploy/coolify/`):** Coherente en los 3 entornos (`Dockerfile` Node `24-alpine`, `ARG ANGULAR_CONFIGURATION` dentro de `builder`, `nginx.conf` con `/healthz` `200`, `default_type application/manifest+json`, `no-cache, no-store, must-revalidate` en `index.html`/`ngsw.json`/`ngsw-worker.js`/`manifest.webmanifest`/`config/(features|environment).json`, fallback SPA, `security-headers.conf` idéntico a `csp.mjs`, `X-Robots-Tag: noindex, nofollow` fuera de `production` y en `*.apps.serbaros.com`, y franja de entorno `DEV`/`STAGING`). Verificado con `curl -sI` en `traveler.apps.serbaros.com`, `traveler-staging.apps.serbaros.com` y `traveler-dev.apps.serbaros.com` (`200 OK`, CSP y `application/manifest+json` correctos). Riesgo de RAM del VPS (3,8 GB) mitigado operativamente con `Concurrent builds = 1` y swap de 4 GB según `S07-traspaso.md:81`.

---

## 4. Nuevos hallazgos (`M`, `m`, `O`)

### Mayores (`M` — bloqueantes del tag `v1.0.0`)

1. **`[M1]` `origin/main` (`23a77f5`) no contiene aún el arreglo de `TRAVELER_ALREADY_STARTED` en la portada**
   - **Dónde:** `app/src/app/features/profile/presentation/onboarding.page.ts:90-94` (en `origin/main` vs `origin/staging` `c7edc54`, **PR #83** abierto).
   - **Escenario:** Si `load()` falla transitoriamente o el dispositivo ya tiene un Viajero creado en otra pestaña, al enviar el formulario de `/bienvenida`, `ProfileStore.start` devuelve `TRAVELER_ALREADY_STARTED` y la portada queda bloqueada mostrando el error sin entrar en la app.
   - **Impacto:** Bloquea el acceso a la aplicación en un escenario real de PWA/múltiples pestañas o fallo de lectura inicial. El fix (`PR #81`) ya está fusionado en `staging` y `development`.
   - **Propuesta:** Revisar CI y fusionar el **PR #83** (`staging → main`) antes de crear el tag `v1.0.0`.

2. **`[M2]` Faltan la validación presencial del PO (`D-60`, `D-62`) y el cierre documental `T9`**
   - **Dónde:** `docs/release/V1-checklist.md:21-69`, `docs/agent-work/S07-informe.md` (no existe), `docs/second-reviews/S07/s07-cierre-resolucion.md` (no existe).
   - **Escenario:** Las secciones §2–§4 de `V1-checklist.md` (preview/entorno HTTPS, prueba física táctil del globo D3 + instalación PWA `D-60`, y guion UAT `D-62`) siguen sin marcar; además, las casillas de PR #66 y merge de `chore/S07-release-v1` (`V1-checklist.md:65,67`) figuran sin marcar aunque ya se fusionaron.
   - **Impacto:** Incumple la condición 1 de la puerta `V1 → V2` («V1 aceptada») y deja incompleta la trazabilidad de `T9`.
   - **Propuesta:** Ejecutar `D-60` y `D-62` sobre `staging`/preview tras `#83`, actualizar `V1-checklist.md`, publicar `S07-informe.md` + `s07-cierre-resolucion.md` y solo entonces aprobar y crear `v1.0.0`.

### Menores (`m` — no bloquean el código; corregir en el PR de cierre `T9` o V1.1)

3. **`[m1]` Pequeños desfases documentales tras los PRs #66, #78, #80 y ronda 11**
   - **Dónde:**
     - `docs/architecture/decisions/ADR-023-presupuesto-bundle-inicial.md:122`, `docs/reports/S07/calidad-privacidad.md:17` y `docs/release/V1-checklist.md:14-16`: registran `576,67 kB` / `136,87 kB`, `165` archivos / `1232` tests y `131 passed / 5 omitidos` (previos a `#66` y `#80`), frente a los reales en `origin/main` (**`578,72 kB` raw / `137,67 kB` transf.**, **`167` / `1247`** y **`134 ok / 8 omitidos`**).
     - `docs/architecture/decisions/ADR-008-v1-local-first-pwa.md:32` y `docs/reports/S07/calidad-privacidad.md:38`: afirman «cero `dataGroups`», pero `app/ngsw-config.json:48-59` añade `runtime-environment` para `/config/environment.json` (inocuo: sin PII ni Nominatim).
     - `docs/functional-specification/parity-matrix.md:160`: `D-65` dice «Paridad confirmada» y «avión desde 450 km», cuando `S07-decisiones-po.md:41` lo clasifica como cambio respecto al legacy y `stop.ts:56-64` aplica avión `> 450 km`.
     - `docs/release/V1-checklist.md:21-28`: habla únicamente de Netlify cuando la publicación de pruebas en 3 entornos se ha realizado en Coolify (`*.apps.serbaros.com`).
   - **Propuesta:** Actualizar estos 4 puntos en el PR de cierre `T9` (`chore/S07-cierre`).

4. **`[m2]` Guarda parcial de «Borrador provisional» (`D-70`) en `BalanceStore.deletePayment`**
   - **Dónde:** `app/src/app/features/finance/presentation/balance.store.ts:205-221` (`registerPayment` comprueba `if (!this.routeApproved())`, pero `deletePayment` no).
   - **Escenario:** Si un viaje registrara un pago y después se desmarcara una comprobación de la puerta en el diálogo (`ApprovalGateDialog`), la ruta volvería a estado borrador y `deletePayment` seguiría ejecutable desde el store.
   - **Impacto:** Bajo en uso normal (al estar en borrador no hay pagos nuevos), pero conviene alinear `deletePayment` con `registerPayment` para consistencia estricta de `D-70`.
   - **Propuesta:** Añadir `if (!this.routeApproved()) return Promise.resolve(DRAFT_LOCKED_MESSAGE);` en `deletePayment` (o mover la guarda al caso de uso en V1.1/V2).

5. **`[m3]` Mantenimiento del workflow de CI en GitHub Actions**
   - **Dónde:** `.github/workflows/ci.yml:5-8,23,68,70,115`.
   - **Escenario:** El workflow usa `actions/checkout@v4`, `actions/setup-node@v4` y `actions/upload-artifact@v4` (aviso de deprecación de Node 20 en GitHub Actions) y solo dispara `push` en `main` (sin `workflow_dispatch` manual ni `push` en `staging`/`development`), lo que dificulta relanzar checks si un PR no dispara `pull_request` por conflicto o sincronización.
   - **Propuesta:** Añadir `workflow_dispatch:` y planificar la actualización de las actions a versiones sobre Node 24 cuando estén estabilizadas.

### Oportunidades (`O` — para V1.1 / V2 / operación)

6. **`[O1]` Alcance funcional diferido (`D-56`), deuda técnica menor y respaldo de ramas**
   - **Dónde:** `CHANGELOG.md:49` (`D-54` por persona, tarjetas de `P04`, bitácora en `P06`, portada en `P02`, `ownleg_*`), `agenda` (`[m6]`/`[m7]` S05) y `planning/ramas-respaldo-2026-12-10.bundle` (`test/S05-set-trip-cover-dexie`, `fix/e2e-s07`, `backup/S03-migracion-wip`).
   - **Propuesta:** Mantener en el backlog de `V1.1`; valorar recuperar `test/S05-set-trip-cover-dexie` si se desea reforzar la cobertura de integración de `SetTripCover` con Dexie real.

7. **`[O2]` Operación del VPS Coolify y transición de dominio**
   - **Dónde:** VPS `94.143.139.250` (`deploy/coolify/nginx.conf:3-6`).
   - **Propuesta:** Conservar `Concurrent builds = 1` y swap de 4 GB en el VPS (3,8 GB RAM) y recordar que `X-Robots-Tag: noindex` desaparecerá automáticamente al servir `production` bajo `traveler.serbaros.com` gracias al `map $host $robots_by_host` de `nginx.conf`.

---

## 5. Para cerrar S07 y etiquetar V1

### Bloqueantes del tag `v1.0.0`

1. **Integrar el PR #83 (`staging → main`):** incorpora el fix de `TRAVELER_ALREADY_STARTED` en portada (`#81`, `[M1]`) y alinea `main` con `staging` y `development`.
2. **Validación presencial del PO (`[M2]`):** ejecutar la prueba física móvil (`D-60`: instalación PWA + pellizco/rotación D3 + navegación offline) y la UAT (`D-62`) sobre `staging`, registrando dispositivo y resultado en `docs/release/V1-checklist.md`.
3. **PR de cierre `T9` (`chore/S07-cierre`):**
   - Publicar `docs/second-reviews/S07/s07-cierre-resolucion.md` y `docs/agent-work/S07-informe.md`.
   - Aplicar `[m1]` en `ADR-023`, `ADR-008`, `calidad-privacidad.md`, `parity-matrix.md` y `V1-checklist.md`.
   - Fijar la fecha en `CHANGELOG.md` al aprobar el tag `v1.0.0`.
4. **Aprobación explícita del PO:** crear `git tag -a v1.0.0 -m "Release Traveler V1.0.0"` y GitHub Release.

### No bloqueantes (pueden pasar a `V1.1` / `V2` / backlog)

5. Alinear `deletePayment` con `DRAFT_LOCKED_MESSAGE` en `balance.store.ts` (`[m2]`).
6. Añadir `workflow_dispatch:` y actualizar actions Node 20 → Node 24 en `.github/workflows/ci.yml` (`[m3]`).
7. Alcance diferido `D-56` y deuda menor heredada (`[O1]`).

---

## 6. Registro de comandos ejecutados en el clon aislado de `origin/main` (`23a77f5`)

| Paso | Comando | Resultado real observado |
| --- | --- | --- |
| Guardarraíl legacy | `Get-FileHash legacy/index.html -Algorithm SHA256` | `5279957D444F335B423BAEF5505614F165C748113024BBB80C02FAF40B228001` (coincide con `legacy/SHA256SUMS:1`). |
| Ramas, PRs y tags | `git fetch --all --prune`, `gh pr list --state all --limit 20`, `git tag -l` | `origin/main` en `23a77f5`; `origin/staging` y `origin/development` en `c7edc54`; PR #83 (`staging → main`) OPEN; sin tags. |
| Dependencias | `npm ci --no-audit --no-fund` | Exit 0 (`38s`, `506` paquetes). |
| Estáticos, arch y casos | `npm run format:check && npm run lint && npm run typecheck && npm run arch && npm run arch:selftest && npm run check:cases && node tools/check-netlify-csp.mjs` | Exit 0 · Prettier OK; ESLint `0` errores; `tsc` (app/spec/e2e) OK; `depcruise` **`874` módulos / `5030` deps**, `0` infracciones; `arch:selftest` **`66` infracciones (`29` reglas)**, `0` falsos positivos; `check:cases` **`18` casos (`17` bloques `net = 0.00`)**; `netlify.toml` coincide con `csp.mjs`. |
| Unitarios e integración | `npm run test:ci` | Exit 0 (`24.24s`) · **`Test Files 167 passed (167)`**, **`Tests 1247 passed (1247)`**. |
| Build de producción | `npm run build` | Exit 0 (`15.150s`) · Inicial **`578.72 kB`** raw (**`137.67 kB`** transf.: `main` `427.98 kB` / `118.99 kB` + `styles` `150.74 kB` / `18.68 kB`); `shell-routes` `202.82 kB`, `balance-page` `90.22 kB`, `planner-map-page` `85.87 kB`. |
| Auditoría runtime | `npm audit --omit=dev` | Exit 0 · **`found 0 vulnerabilities`**. |
| E2E completo | `E2E_WORKERS=2 E2E_PORT=4420 npm run e2e` | **`134 ok`**, **`8 skipped`** por filtro de proyecto (`escritorio` vs `movil`), **`0 failed`** (en `escritorio` y `movil`, incluyendo `full-journey`, `a11y`, `responsive`, `pwa`, `geocoding-offline`, `restore-upgrade`). |
| Cabeceras Coolify | `curl.exe -sI https://traveler.apps.serbaros.com/` (y `-staging`, `-dev`, `/manifest.webmanifest`) | `200 OK` en los 3 entornos; CSP completa; `Cache-Control: no-cache, no-store, must-revalidate`; `X-Robots-Tag: noindex, nofollow`; `manifest.webmanifest` con `Content-Type: application/manifest+json`. |
