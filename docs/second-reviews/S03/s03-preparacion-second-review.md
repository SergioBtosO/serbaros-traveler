# S03 (preparación y cierre S02): segunda opinión (`second-reviewer`)

> **Archivo:** segunda opinión emitida por agy (rol `second-reviewer`) sobre los PR #17 y #18 y la rama de decisiones D-24 a D-28, antes de las historias de S03. Se archiva tal cual el 26-nov-2026.

> **Agente:** `second-reviewer` (auditoría independiente en modo solo lectura sobre el repositorio; borrador en `planning/borradores/`).
> **Fecha:** 25-nov-2026
> **Alcance auditado:**
> 1. **PR #17** (`docs/S02-cierre-documentacion`, `a1f9f00`, CI `45703798193` en `SUCCESS`) — cierre documental `m9` de S02.
> 2. **PR #18** (`feature/S03-arquitectura-paridad-tests`, `2a8a694`, CI `45707964593` en `SUCCESS`) — regla `M4`, tablas Dexie `m11`, paridad/accesibilidad (`m1`–`m6`), limpieza (`m10`, `O3`), `O6` y tests (`m8`).
> 3. **Rama local `feature/S03-decisiones-y-bundle`** (`f5da8fe`, pendiente de PR) — decisiones PO `D-24`–`D-28` (`S03-decisiones-po.md`), `ADR-023` (`m7`) y `app/angular.json`.

---

## 1. Resumen ejecutivo

**Veredicto:** **APROBAR CON OBSERVACIONES** (sin bloqueantes). PR #17 y PR #18 cumplen los compromisos heredados de `docs/second-reviews/S02/s02-resolucion.md` y pasan CI completa (incluida E2E en Ubuntu). Las decisiones críticas de arranque (`T-Q3`, `F-Q8`, `F-Q11`, `F-Q12`/`T-Q5` y el presupuesto `m7` en `ADR-023`) quedan cerradas.

Se detecta **1 hallazgo mayor** de endurecimiento en `DR-13c` (`m11`) y **5 observaciones menores** de sincronización documental y detalle antes de implementar `trips` (`TV1-020`–`TV1-024`):
1. **`DR-13c` solo vigila `features/*/infrastructure/dexie/`**, dejando un hueco si otra feature importa `TravelerDb` o `profile-tables.ts` desde `features/<x>/infrastructure/*.ts` o `*.providers.ts`.
2. **Desfase documental temporal** entre PR #17, PR #18 y `feature/S03-decisiones-y-bundle` (`hexagonal-architecture.md` §4/§9 y `architecture-overview.md` §9/§10).
3. **Condición de lectura de `extras.state` en `HomePage`** (`??` con `lastSuccessfulNavigation()`).
4. **Pendientes diferidos para `TV1-021`/S03:** `m5` (`TripMetrics`), `O2`/`O4` (concurrencia/versionado Dexie v2), `O5` (foco tras menú→diálogo en E2E) y `O7` (escaneo PII en `app/src/**/testing`).

---

## 2. Verificación por compromiso de `s02-resolucion.md`

| ID | Compromiso | Rama / PR | Estado verificado | Evidencia |
|---|---|---|---|---|
| `m9` | Matriz paridad (`RN-65`–`68`, `RN-70`), §3/§4, `DR-15b`, `docs/reports/S02/` | PR #17 (`a1f9f00`) | **Cumplido** | `parity-matrix.md` (`M12`, `RN-65`–`70`), `hexagonal-architecture.md`, `feature-template.md`, `docs/reports/S02/qa-S02.md` |
| `M4` | `application` y kernel por lista blanca; `features → core` prohibido; sondas en autoprueba | PR #18 (`2a8a694`) | **Cumplido** | `.dependency-cruiser.cjs` (`DR-04b`, `DR-04c`, `DR-15d`), 4 sondas nuevas en `tools/arch-selftest` (`57 infracciones en 26 reglas`) |
| `m11` | Tablas Dexie por feature + regla | PR #18 (`2a8a694`) | **Cumplido con hueco (M1)** | `ProfileDbTables` en `profile-tables.ts` y `DR-13c`. Hueco: `DR-13c` solo aplica a `infrastructure/dexie/`, no a `infrastructure/` ni `*.providers.ts` |
| `m1` | «Hola, {nombre}», aviso tras onboarding y «Nombre actualizado» | PR #18 (`2a8a694`) | **Cumplido** | `TravelerNameSource` (`ProfileTravelerNameSource` ACL), `home.page.ts`, `profile.page.ts`, `e2e/smoke.spec.ts` |
| `m2` (foco) | «Empezar» enfoca el campo inferior | PR #18 (`2a8a694`) | **Cumplido** | `onboarding.page.ts` (`goToStart`), `traveler-name-form.component.ts` (`focus()` con `{ read: ElementRef }`), unit test en `onboarding.page.spec.ts` |
| `m3` | Badge `#E11D48` en campana y barra inferior, fecha relativa | PR #18 (`2a8a694`) | **Cumplido** | `notification-bell.component.ts`, `shell.component.html`, `relative-time.ts` + `relative-time.spec.ts` |
| `m4` | `getInitials` pura con test (2 iniciales) | PR #18 (`2a8a694`) | **Cumplido** | `traveler-profile.ts`, `profile.store.ts`, `traveler-profile.spec.ts`, `profile.store.spec.ts` |
| `m6` | Título `h1` visible en móvil, `h3` en tarjetas de perfil, logo «Traveler by Serbaros» | PR #18 (`2a8a694`) | **Cumplido** | `shell.component.html`, `profile.page.ts` + `app.spec.ts`, `brand-logo.component.ts` |
| `m8` | Tests de `NotificationsStore`, ACL, `DashboardStore`, `ProfileStore` y `ConfirmDialog` | PR #18 (`2a8a694`) | **Cumplido** | 20 archivos, 107 tests en verde (`test:ci`) |
| `m10` / `O3` | Retirar `tabs`, log sin PII de `SetTheme`, limpiar `ProfileStore` | PR #18 (`2a8a694`) | **Cumplido** | Borrado `shared/components/tabs/`, `theme.store.ts` (`console.warn` con `code`), `profile.store.ts` limpio |
| `O6` | Escapes `\\.spec\\.ts$` en `.dependency-cruiser.cjs` | PR #18 (`2a8a694`) | **Cumplido** | `app/.dependency-cruiser.cjs` |
| `T-Q3` (`O1`) y ronda PO | Decidir `vjr_…` → UUID y prioridad V1, `F-Q8`, `F-Q11`, `F-Q12` | `feature/S03-decisiones-y-bundle` (`f5da8fe`) | **Cumplido** | `docs/agent-work/S03-decisiones-po.md` (`D-24` a `D-27`) |
| `m7` | Decidir bundle en S03 | `feature/S03-decisiones-y-bundle` (`f5da8fe`) | **Cumplido** | `ADR-023-presupuesto-bundle-inicial.md` (`D-28`) y `app/angular.json` (`650kB`/`850kB`) |

---

## 3. Evidencia de comprobaciones y CI

- **PR #17 (`a1f9f00`):** CI run `45703798193` — `Guardarraíles del repositorio` (`SUCCESS`) y `App web` (`SUCCESS`).
- **PR #18 (`2a8a694`):**
  - Local (`app/`): `lint` (0 errores, 3 avisos locales al retirar `tabs`), `format:check`, `typecheck`, `arch` (`217 modules, 732 dependencies cruised`, 0 violaciones), `arch:selftest` (`57 infracciones en 26 reglas`, 0 falsos positivos), `check:cases` (`18 casos`, suma `0.00`), `test:ci` (`20 archivos, 107 tests`), `build` (`613.44 kB` iniciales).
  - CI Ubuntu run `45707964593`: ambos jobs en `SUCCESS` (incluida E2E smoke).
- **`feature/S03-decisiones-y-bundle` (`f5da8fe`):** `format:check` y `build` (`619.42 kB` iniciales, 0 avisos de presupuesto).
- **`legacy/`:** intacto (`legacy/index.html` SHA-256 `5279957d…`, verificado por `Get-FileHash` y `Guardarraíles del repositorio` en CI).

---

## 4. Hallazgos por severidad

### Bloqueantes
*(Ninguno.)*

### Mayores

**[M1] `DR-13c` solo vigila `features/*/infrastructure/dexie/`, dejando abierta la lectura de tablas desde `infrastructure/` o `*.providers.ts`.**
- **Evidencia:** `app/.dependency-cruiser.cjs` define `DR-13c-dexie-solo-tabla-de-su-feature` con `from: { path: \`\${F}infrastructure/dexie/\`, pathNot: '\\\\.spec\\\\.ts$' }`. `DR-10` permite que `infrastructure/` y `*.providers.ts` importen `shared/infrastructure/`, y `DR-13b` solo vigila `node_modules/dexie/`.
- **Impacto:** Al llegar `trips` en S03 (`TV1-021`), un adaptador en `features/reporting/infrastructure/trip-metrics.ts` o `features/notifications/infrastructure/` podría importar `TravelerDb` o `trips-tables.ts` directamente sin error en `npm run arch`, saltándose los ACL de `public-api.ts` (riesgo `m11`).
- **Recomendación (antes de `TV1-021`, ~10 min):** ampliar `DR-13c` a `from: { path: F, pathNot: '\\\\.spec\\\\.ts$' }` (con excepción solo para `shared/infrastructure/` que no aplica porque `F` es `features/([^/]+)/`) y añadir sonda `features/alpha/infrastructure/bad-dr13c-infra.ts` en `tools/arch-selftest`.

### Menores

**[m1] Desfase documental tras separar PR #17, PR #18 y `feature/S03-decisiones-y-bundle`.**
- `docs/architecture/hexagonal-architecture.md` (§4 y §9) aún no recoge `TravelerNameSource` ni las reglas `DR-04b`, `DR-04c`, `DR-13c`, `DR-15d`.
- `docs/architecture/architecture-overview.md` (§9 y §10) aún no enlaza `D-24`–`D-28` ni lista `ADR-021`, `ADR-022` y `ADR-023`.
- `docs/agent-work/S02-informe.md` §4 conserva la fila histórica «Segunda opinión de S02 y aprobación del PO | Antes de fusionar» previa al merge #16.

**[m2] Fallback de `Router` en `HomePage` para `welcomeNotice`.**
- `app/src/app/features/reporting/presentation/home.page.ts` usa `router.currentNavigation()?.extras.state ?? router.lastSuccessfulNavigation()?.extras.state`. Si en algún flujo `currentNavigation()` existe con `extras.state === undefined`, `??` consultaría la navegación previa. Conviene usar `const nav = router.currentNavigation() ?? router.lastSuccessfulNavigation();` antes de leer `.extras.state`.

**[m3] Reglas preventivas adicionales y `O7`.**
- `DR-08a` prohíbe `shared/** → features/**`, pero no `shared/** → core/**` (si `shared/ui` importara algo del shell no saltaría regla).
- `O7` (escaneo de PII sobre `app/src/**/testing` en `.github/workflows/ci.yml`) sigue pendiente antes de crear fixtures de integrantes en S03.

**[m4] Cobertura E2E pendiente para `m3` (con datos reales) y `O5`.**
- El badge `#E11D48` en campana y barra inferior no se ejercita en `e2e/smoke.spec.ts` hasta que haya viajes con alertas en `TV1-021`; igualmente conviene cubrir `O5` (retorno de foco al cerrar diálogo abierto desde menú) en la E2E de borrado de viaje (`D-21`).

**[m5] Prerrequisitos inmediatos de `TV1-020` / `TV1-021`.**
- Ajustar `TripMetrics` (`m5`: moneda del viaje, `countriesCount`) antes de implementar el ACL real de `trips`.
- Diseñar `TransactionRunner` y la estrategia `versionchange` / bloqueo entre pestañas (`O2`, `O4`) al pasar `TravelerDb` a `v2`.

---

## 5. Mejoras priorizadas

| # | Mejora | Por qué | Impacto / esfuerzo | Cuándo |
|---|---|---|---|---|
| 1 | Ampliar `DR-13c` a todo `features/<x>/` (`M1`) + sonda en `infrastructure/` | Cierra el acceso directo a `TravelerDb` / `*-tables.ts` fuera de `infrastructure/dexie/` | Alto / muy bajo (10 min) | Antes de `TV1-021` (o tras fusionar PR #18) |
| 2 | Sincronizar `hexagonal-architecture.md` (§4, §9) y `architecture-overview.md` (§9, §10) | Evita que la documentación de arquitectura quede por detrás de CI y ADRs | Medio / bajo (15 min) | Al fusionar PR #17 y PR #18 |
| 3 | Corregir `nav` en `HomePage` (`m2`), añadir `shared/** → core/**` (`DR-08c`) y escaneo PII `app/src/**/testing` (`O7`) | Previene avisos fantasma de bienvenida, fugas shell→shared y PII en dobles de S03 | Medio / bajo (20 min) | Primer PR de `TV1-020` / `chore` |
| 4 | Ajustar `TripMetrics` (`m5`) y diseñar `TravelerDb` v2 (`O2`, `O4`, `D-24`) | Evita rehacer el ACL de `reporting` y protege la migración | Alto / bajo | Antes de escribir `TV1-021` y `TV1-022` |

---

## 6. Veredicto de preparación para `TV1-020`–`TV1-024`

**Ready with observations:** PR #17 y PR #18 pueden fusionarse tal cual (ambos con CI en verde), y `feature/S03-decisiones-y-bundle` cierra las decisiones previas del PO (`D-24`–`D-28`). Cerrando `M1` (`DR-13c`) y la sincronización documental al inicio de `TV1-020`, `trips` y `data-portability` arrancan sin deuda bloqueante.
