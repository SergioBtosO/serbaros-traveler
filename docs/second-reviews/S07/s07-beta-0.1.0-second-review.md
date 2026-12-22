# Segunda revisión · Candidata Beta `0.1.0` (`development` / `staging` post-PR #99)

- **Fecha:** 2026-12-21
- **Rol ejecutado (solo lectura sobre el código):** `second-reviewer`
- **Estado:** Publicado en docs/second-reviews/S07/ (resuelto en s07-beta-0.1.0-resolucion.md)
- **Ramas inspeccionadas:**
  - `development` / `origin/development`: `3cc4bf1` (`Merge pull request #101 from SergioBtosO/chore/S07-beta-0.1.0`, que integra `fa11584`)
  - `origin/staging`: `4064338` (`Merge pull request #102 from SergioBtosO/development`)
  - `origin/main`: `662e4af` (`Merge pull request #99 from SergioBtosO/staging`, 14-dic-2026)
  - **Tags:** ninguno (`git tag -l` vacío; `v0.1.0` pendiente)

---

## 1. Alcance y artefactos revisados

Rango de cambios auditado entre producción (`origin/main`, `662e4af`) y la candidata actual (`origin/development`, `3cc4bf1`, **25 commits**):

- **UI/UX y accesibilidad:** sistema unificado de botones y áreas táctiles WCAG 2.2 AAA (`f444299`), unificación de abreviaturas de noches y días a iconos de luna/sol (`3209f2c`), auditoría multi-viewport (`13b061d`), selector unificado de rango de fechas libre de solapes en Safari (`327cd55`), ajuste de rol accesible en E2E (`1b2033e`) y aviso plegable en Agenda (`cdf2ca6`, `#100`).
- **Balance y finanzas (`ADR-024`):** gasto rápido con comprobante en `BookingItem` y respaldo `v6` (`cd90ab2`), reparto desigual por partes e importes (`fe57dc6`), ingresos y devoluciones (`f868790`), y ampliación a 12 monedas con tasas editables por viaje (`d036848`, `ADR-024`).
- **Planificador, Integrantes y Reservas:** barrera de lectura `PlanEditor` hacia Presupuesto (`c1e4e1d`), preservación de residentes en destino al reordenar paradas, convertir parada en origen o elegir salida en «Sale desde» (`fb05f4b`), y sincronización completa de noches/transporte + retirada segura de partidas `pending` obsoletas + contador de pendientes en Reservas (`99268fd`).
- **Portabilidad y release:** exportación selectiva de 1 o varios viajes con selector en `/respaldo` y enlace desde la tarjeta de viaje (`c4e4151`), y paso de numeración a Beta `0.1.0` reservando `V1.0.0` al backend completo (`fa11584`, `ADR-025`, `D-78`).
- **Documentación cruzada inspeccionada:** `CHANGELOG.md`, `docs/release/V1-checklist.md`, `docs/architecture/decisions/ADR-023-presupuesto-bundle-inicial.md`, `ADR-024-ampliacion-monedas.md`, `ADR-025-beta-0x-y-v1-con-backend.md`, `docs/agent-work/S07-decisiones-po.md` (`D-74`..`D-78`), `docs/functional-specification/parity-matrix.md` y `docs/second-reviews/S07/s07-cierre-second-review.md`.

---

## 2. Checklist frente a criterios de release Beta `0.1.0` y decisiones (`D-74`..`D-78`)

| Criterio / Decisión                                                          | Estado                                   | Evidencia verificada                                                                                                                                                                                                 | Pendiente / Notas                                                                                                                           |
| ---------------------------------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Numeración Beta `0.1.0` (`ADR-025`, `D-78`)**                              | **Parcial** (código sí, docs con restos) | `app/package.json`, `app/package-lock.json`, `profile.page.ts:40` y `app.spec.ts:218` muestran `0.1.0`; sin restos de `1.0.0` en `app/src`, `app/e2e`, `app/public` ni `deploy/`.                                    | `CHANGELOG.md:33` aún cita `versión 1.0.0` y `V1-checklist.md:11-12,64` conserva textos de `1.0.0` en casillas históricas (`[M1]`, `[M2]`). |
| **Ampliación a 12 monedas (`ADR-024`)**                                      | **Hecho en código; doc parcial**         | `ADR-024` aceptado (`16-dic-2026`); `check:cases` y suite de tests en verde; `BookingItem` / `TripExchangeRates` retrocompatibles con `v6`.                                                                          | `parity-matrix.md:74` (`RN-04`) sigue listando solo `EUR`, `USD` y `COP` (`[m2]`).                                                          |
| **Retirada de conversión parada → origen (`D-74`, `RN-17`)**                 | **Hecho**                                | Decisión registrada en `S07-decisiones-po.md:61`, reflejada en `parity-matrix.md:82`, validada en `planner.page.spec.ts:589`, y bugs de residencia corregidos en `fb05f4b`.                                          | —                                                                                                                                           |
| **Portabilidad `v6` y duplicado de viaje (`split`, `direction`, `receipt`)** | **Hecho**                                | `native-sections.ts:263-289` (`remapUuids` remapea también claves de objeto, cubriendo `split.shares`/`split.exact`); `bookings.queries.ts:203-215` (`WorkspaceCopyTripBookings` remapea `split` y copia `receipt`). | —                                                                                                                                           |
| **Validación E2E y UAT sobre los 25 commits post-`662e4af`**                 | **Pendiente**                            | En `3cc4bf1` se ejecutaron los checks estáticos y unit/integration tests (`test:ci`), con resultado 100 % verde.                                                                                                     | `npm run e2e` y una pasada smoke en `staging` sobre Balance (4 pasos), 12 monedas, export selectivo y sync de Reservas (`[M2]`).            |

---

## 3. Consistencia documental y guardrails (evidencia verificada)

| Comprobación                          | Resultado     | Evidencia real observada en `3cc4bf1`                                                                                                                                                                                                                                                       |
| ------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Inmutabilidad `legacy/index.html`** | **OK**        | SHA-256 `5279957D444F335B423BAEF5505614F165C748113024BBB80C02FAF40B228001` coincide exactamente con `legacy/SHA256SUMS`.                                                                                                                                                                    |
| **Git hooks**                         | **OK**        | `git config core.hooksPath` = `.githooks`.                                                                                                                                                                                                                                                  |
| **CSP sincronizada**                  | **OK**        | `node app/tools/check-netlify-csp.mjs` → `netlify.toml coincide exactamente con CSP de app/tools/csp.mjs`.                                                                                                                                                                                  |
| **Lint / Formato / Typecheck**        | **OK**        | `npm run lint` (`0` errores), `npm run format:check` (limpio), `npm run typecheck` (`tsconfig.app.json`, `tsconfig.spec.json`, `tsconfig.e2e.json` sin errores).                                                                                                                            |
| **Arquitectura hexagonal**            | **OK**        | `npm run arch` → **899 módulos / 5246 dependencias, 0 violaciones**; `npm run arch:selftest` → **66 infracciones sembradas detectadas (29 reglas), 0 falsos positivos**.                                                                                                                    |
| **Casos financieros de referencia**   | **OK**        | `npm run check:cases` → `18` casos con esquema válido; `17` bloques `"net"` suman `0.00`.                                                                                                                                                                                                   |
| **Tests unitarios e integración**     | **OK**        | `npm run test:ci` → **178 archivos / 1338 tests pasados**, `0` fallos.                                                                                                                                                                                                                      |
| **Build de producción (`ADR-023`)**   | **OK**        | Inicial **`595,86 kB`** raw / **`139,49 kB`** transferido (`main`: `429,43 kB` raw / `119,30 kB` transf.; `styles`: **`166,43 kB`** raw / `20,19 kB` transf.). Dentro del límite global (`≤ 650 kB` raw / `≤ 180 kB` transf.) y por debajo del umbral de vigilancia de `styles` (`170 kB`). |
| **No ejecutado en esta pasada**       | **Pendiente** | `npm run e2e` (Playwright) y `npm audit --omit=dev` (entorno sandbox sin red).                                                                                                                                                                                                              |

---

## 4. Hallazgos por severidad

### Bloqueantes (`B`)

Ninguno en arquitectura ni en estabilidad de tests unitarios/integración.

### Mayores (`M` — conviene resolver antes de promover `staging → main` y etiquetar `v0.1.0`)

1. **`[M1]` `CHANGELOG.md` contradice el comportamiento actual y omite todo el trabajo del 14 al 21-dic**
   - **Dónde:** `CHANGELOG.md:7,33,64`.
   - **Evidencia verificada:**
     - Línea `7`: sigue fechando la candidata en el `13-dic-2026`.
     - Línea `33`: indica `versión 1.0.0 visible en Perfil / Acerca de`, contradiciendo `ADR-025` (`D-78`) y `profile.page.ts:40` (`0.1.0`).
     - Línea `64`: afirma literalmente **`Sin comprobante en las reservas: los archivos se adjuntan a los pagos, no a las reservas`**, lo cual es falso desde `cd90ab2` (los comprobantes ya se adjuntan también en `BookingItem` y se exportan/importan en `v6`).
     - Faltan en la sección `[0.1.0]` todas las entregas entre el `14-dic` y el `21-dic`: Balance completo (gasto rápido, reparto desigual, devoluciones, 12 monedas `ADR-024`), exportación selectiva de 1 o varios viajes, sincronización/limpieza segura en Reservas, sistema de botones WCAG 2.2 AAA, unificación de fechas en Safari, barrera de sincronización `PlanEditor` y los 3 arreglos de residencia/destino.
   - **Impacto:** Las notas de lanzamiento del tag `v0.1.0` publicarían afirmaciones falsas e incompletas.

2. **`[M2]` `V1-checklist.md` tiene métricas del 13-dic y falta evidencia E2E/UAT de los 25 commits posteriores a `662e4af`**
   - **Dónde:** `docs/release/V1-checklist.md:11-18,54,64,72-75`.
   - **Evidencia verificada:**
     - Las líneas `16–18` siguen declarando `168 archivos / 1264 tests` y `588,67 kB`, mientras que la candidata actual suma **`178 archivos / 1338 tests`** y **`595,86 kB`**.
     - El último pase E2E registrado (línea `18`) y la UAT aceptada en `D-62` / `D-77` (línea `54`) preceden a los 25 commits de `origin/main..origin/development`, que modifican flujos críticos (pagos/balance, monedas, sincronización de reservas, exportación parcial y controles táctiles).
   - **Impacto:** Etiquetar `v0.1.0` sin ejecutar `npm run e2e` y una validación smoke sobre lo nuevo en `staging` dejaría 4 bloques funcionales relevantes sin trazabilidad E2E/UAT reciente.

### Menores (`m` — no bloquean desarrollo; corregir antes o al cerrar `v0.1.0` / `v0.2.0`)

3. **`[m1]` `styles` queda a solo `3,57 kB` del umbral de vigilancia de `ADR-023`**
   - **Dónde:** `ng build` → `styles = 166,43 kB` raw frente al tope de `170 kB` en `docs/architecture/decisions/ADR-023-presupuesto-bundle-inicial.md:124-126` (donde además el último dato anotado sigue siendo `159,24 kB` del 13-dic).
   - **Impacto:** Cualquier ampliación de UI (por ejemplo la Fase A de Salidas/Orígenes) corre riesgo de superar los `170 kB` si introduce clases arbitrarias nuevas en lugar de reutilizar tokens.

4. **`[m2]` `parity-matrix.md` desfasada frente a `ADR-024` y al comportamiento actual de `RN-40`**
   - **Dónde:** `docs/functional-specification/parity-matrix.md:74,93`.
   - **Evidencia:** `RN-04` (l. `74`) sigue marcada como `Parcial` solo con `EUR`, `USD`, `COP`; y `RN-40` (l. `93`) aún no recoge que al abrir Reservas y al sincronizar ruta se actualizan título/notas/transporte y se retiran obsoletas `pending` sin editar (`99268fd`).

5. **`[m3]` Persiste la observación menor de `D-70` en `BalanceStore.deletePayment`**
   - **Dónde:** `app/src/app/features/finance/presentation/balance.store.ts:212-238`.
   - **Evidencia:** `registerPayment` (l. `216`) comprueba `if (!this.routeApproved()) return Promise.resolve(DRAFT_LOCKED_MESSAGE);`, pero `deletePayment` (l. `233`) no lleva esa guarda. (Nota: el impacto práctico es bajo porque `ng-if` o la UI en modo borrador oculta la liquidación, pero conviene simetría estricta).

6. **`[m4]` Higiene de árbol local y ramas ya integradas**
   - En el workspace local permanecen archivos sin seguimiento (`.claude/launch.json` y `docs/release/UAT-*.md/json`) y 5 ramas locales ya fusionadas en `development` (`fix/planning-sync-barrier`, `fix/residence-destination-bugs`, `feature/selective-trip-export`, `fix/bookings-route-sync`, `chore/S07-beta-0.1.0`).

---

## 5. Segunda opinión — recomendaciones priorizadas

| Prioridad     | Qué hacer                                                                                                                                                             | Por qué / Beneficio                                                                                                             | Esfuerzo / Impacto | Momento                     |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------ | --------------------------- |
| **1 (Alta)**  | Actualizar `CHANGELOG.md`, `V1-checklist.md`, `ADR-023` y `parity-matrix.md` (`[M1]`, `[M2]`, `[m2]`).                                                                | Elimina contradicciones factuales (como «sin comprobante en reservas» o «1.0.0») y deja notas fiables para el Release `v0.1.0`. | Bajo / Alto        | **Antes del tag `v0.1.0`**  |
| **2 (Alta)**  | Correr `npm run e2e`, `npm audit --omit=dev` y una comprobación smoke en `staging` sobre Balance (4 pasos), 12 monedas, export selectivo y sync de Reservas (`[M2]`). | Valida el paquete completo de 25 commits en navegador real y SW activo antes de pasar `staging → main`.                         | Bajo / Alto        | **Antes del tag `v0.1.0`**  |
| **3 (Media)** | Añadir `if (!this.routeApproved())` + test en `BalanceStore.deletePayment` (`[m3]`).                                                                                  | Cierra la última asimetría menor de la regla `D-70`.                                                                            | Mínimo / Medio     | Ahora o en `v0.1.1`         |
| **4 (Media)** | Consolidar valores arbitrarios de Tailwind repetidos (`#10D9B5`, `max-[599px]`, etc.) en tokens de tema (`[m1]`).                                                     | Recupera margen en `styles` (`166,43 kB` → `< 155 kB`) antes de iniciar la Fase A de Orígenes/Salidas o `0.2.0`.                | Bajo-Medio / Medio | **Antes de `v0.2.0`**       |
| **5 (Baja)**  | Resolver los 3 puntos pendientes de `ADR-025:29-33` (alcance de `1.0.0`, numeración móvil y renombrado en docs) y limpiar ramas locales fusionadas (`[m4]`).          | Deja alineada la hoja de ruta antes de iniciar el trabajo de backend en `api/`.                                                 | Bajo / Medio       | Al abrir sprints de backend |

---

## 6. Veredicto de preparación

- **Calidad técnica y arquitectura (`development` `3cc4bf1` / `origin/staging` `4064338`):** **LISTO** — `178/178` archivos de test (`1338` pruebas), `899` módulos con `0` violaciones hexagonales, `18` casos financieros consistentes, `legacy/index.html` intacto y bundle inicial dentro de `ADR-023`.
- **Promoción `staging → main` y creación del tag `v0.1.0`:** **LISTO CON OBSERVACIONES** — resolver antes `[M1]` (corregir `CHANGELOG.md`) y `[M2]` (ejecutar `npm run e2e`, smoke en `staging` sobre lo añadido tras `PR #99` y actualizar cifras en `V1-checklist.md`).
