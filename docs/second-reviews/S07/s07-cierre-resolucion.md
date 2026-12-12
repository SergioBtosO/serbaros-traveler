# S07: resolución de la segunda opinión de cierre (`TV1-038`..`TV1-040`)

> **Coordinación:** rama `chore/S07-cierre` integrada en `development` y `staging` como candidata `V1.0.0` (13-dic-2026; incorpora `#86`–`#92`, `2802caa` y retirada de la variante `recent` en `trip-card`). `main` permanece en `a6490c7` hasta completar UAT y PR.
> **Documento evaluado:** [s07-cierre-second-review.md](s07-cierre-second-review.md) (`second-reviewer`). Veredicto técnico: **LISTO CON OBSERVACIONES**; veredicto de tag `v1.0.0`: **NO LISTO** hasta completar la UAT (`D-62`) y cerrar `T9`.
> **Alcance:** cierre de S07 (`TV1-038`, `TV1-039`, `TV1-040`, `S07-1`, marca 2027, Coolify 3 entornos, ronda 11 `D-63`..`D-73` y puerta `V1 → V2`).

## 1. Verificación independiente

- **`[M1]` resuelto antes de `T9`:** el PR #83 (`staging → main`, `abcf42a`) integró el fix de `TRAVELER_ALREADY_STARTED` en `onboarding.page.ts` (`#81`), y los PRs #84 y #85 (`675e42a`) activaron `installMode: "prefetch"` en `lazy-chunks` (`app/ngsw-config.json`) para que todas las rutas funcionen en modo avión sin haberlas visitado previamente.
- **`[M2]` parcialmente resuelto por el PO:** la prueba física móvil (`D-60`) quedó validada el 10-dic-2026 en **Samsung Galaxy S24 FE · Android · Chrome** (instalación PWA `standalone`, navegación online/modo avión y pellizco/rotación en globo D3). Resta únicamente la ejecución de la UAT (`D-62`) y la luz verde final del PO para crear `v1.0.0`.
- **`[m1]` confirmado:** `ADR-008`, `ADR-023`, `calidad-privacidad.md`, `parity-matrix.md` y `V1-checklist.md` presentaban ligeros desfases respecto a `#80`, `#84`/`#85`, `D-60` y `D-65`.
- **`[m2]`, `[m3]`, `[O1]`, `[O2]` confirmados:** no bloquean el código ni la seguridad de datos; pasan a `V1.1` / operación.

## 2. Resolución de los hallazgos

| ID | Resolución | Qué se hace | Dónde |
| --- | --- | --- | --- |
| **`[M1]`** | **RESUELTO (`#83`, `#85`)** | Fusionados en `main` el arreglo de `TRAVELER_ALREADY_STARTED` (`#81`/`#83`) y `installMode: "prefetch"` en `lazy-chunks` (`#84`/`#85`). | `origin/main` (`675e42a`) |
| **`[M2]`** | **EN CURSO (solo resta `D-62` y PR `staging → main`)** | Registrada la prueba física `D-60` (Samsung Galaxy S24 FE · Android · Chrome), verificada la publicación HTTPS en los 3 entornos de Coolify (`V1-checklist.md` §2), publicado `S07-informe.md` y esta resolución, e integrada la candidata `V1.0.0` en `development` y `staging`. Al completar el PO la UAT (`D-62`) y aprobar el paso a `main`, se marcan las casillas de §4, se fija la fecha en `CHANGELOG.md` y se crea el tag `v1.0.0`. | `docs/release/V1-checklist.md`, `docs/agent-work/S07-informe.md`, `CHANGELOG.md` |
| **`[m1]`** | **ACEPTADO** | Actualizados `ADR-004` (`S8` físico validado), `ADR-008` (`installMode: "prefetch"` en `lazy-chunks` y `dataGroup` `runtime-environment`), `ADR-023` y `calidad-privacidad.md` (medición de candidata `588,67 kB` raw / `139,02 kB` transf. el 13-dic-2026), `parity-matrix.md` (`P02`, `P10`, `P13`, `P14`, `D-65`, `D-68`) y `V1-checklist.md` (`168`/`1264`, `588,67 kB`, verificación Coolify HTTPS y retirada de `recent` en `trip-card`). | `ADR-004`, `ADR-008`, `ADR-023`, `calidad-privacidad.md`, `parity-matrix.md`, `V1-checklist.md` (`chore/S07-cierre`) |
| **`[m2]`** | **DIFERIDO (`V1.1`)** | Alinear `BalanceStore.deletePayment` con `DRAFT_LOCKED_MESSAGE` (`D-70`) en `balance.store.ts` (en borrador no se crean pagos nuevos; sin impacto crítico en V1). | Backlog técnico `V1.1` |
| **`[m3]`** | **DIFERIDO (`V1.1`)** | Añadir `workflow_dispatch:` y actualizar `actions/checkout`, `setup-node` y `upload-artifact` a Node 24 en `.github/workflows/ci.yml`. | Backlog técnico `V1.1` |
| **`[O1]`** | **DIFERIDO (`V1.1`)** | Alcance funcional pospuesto (`D-56`: desglose por persona `D-54`, tarjetas de `P04`, bitácora en `P06`, `ownleg_*`), deuda menor heredada (`m6`/`m7` de `agenda`) y valoración de `test/S05-set-trip-cover-dexie` desde `planning/ramas-respaldo-2026-12-10.bundle`. | `CHANGELOG.md` y backlog `V1.1` |
| **`[O2]`** | **ACEPTADO (operación)** | Mantener `Concurrent builds = 1` y swap de 4 GB en el VPS de Coolify (3,8 GB RAM) y el retiro automático de `X-Robots-Tag: noindex` al pasar `production` a `traveler.serbaros.com`. | `deploy/coolify/nginx.conf` |
