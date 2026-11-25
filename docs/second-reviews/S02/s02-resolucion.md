# S02: resolución de la segunda opinión (`second-reviewer`)

> **Coordinación:** Tech Lead (Claude Code). El PO aprobó aplicar los cambios previos a la fusión el 25-nov-2026.
> **Documento evaluado:** `s02-second-review.md` (borrador en `planning/borradores/S02-second-review.md`). Veredicto: **aprobar con cambios**, sin bloqueantes.
> **Alcance de esta etapa:** en el PR #16 se aplican las mejoras #1, #2 y #3 (M1, M2 y M3). El resto se planifica para el arranque de S03 o para antes de su código de persistencia.

## 1. Verificación independiente

- **M1, reproducido antes de corregir:** sembré un import relativo del barril (`'../../../../shared/components/alert-dialog'`) y un import directo de `alert-dialog-container.component`, y ESLint dio **0 errores**.
- **M1, después de corregir:** la autoprueba siembra las tres variantes de import (relativo, `/index` y directo al contenedor) y las tres API de DR-12 en TypeScript (`setProperty`, `setAttribute('srcdoc')` y `Object.assign`). Detecta las seis. Además comprueba que `setAttribute('title', …)` sigue permitido. Total: 49 infracciones en 22 reglas, sin falsos positivos.
- **M2, reproducido en el código:** `get()` estaba fuera del `try` en los tres casos de uso y `busy` no se liberaba si algo fallaba.
  - Ahora hay tests de los tres casos de uso con `failReads`.
  - Un test de componente de la portada comprueba que se muestra el aviso y que el botón no queda bloqueado.

## 2. Resolución de los hallazgos

| ID | Resolución | Qué se hace | Cuándo |
|---|---|---|---|
| **M1** | **ACEPTADO, aplicado** | Regla **DR-12b** en dependency-cruiser: el servicio y el contenedor de alert-dialog solo los importa el propio alert-dialog, sea cual sea la ruta del import. ESLint reconoce el barril con una expresión regular (alias, ruta relativa o `/index`). DR-12 añade `setProperty` y `setAttribute` con `innerHTML`/`outerHTML`/`srcdoc`, y `Object.assign` con `innerHTML`/`outerHTML`. Fixtures en la autoprueba | PR #16 |
| **M2** | **ACEPTADO, aplicado** | Nuevo código `PROFILE_UNAVAILABLE`. Todo acceso al repositorio va dentro del `try` en StartAsTraveler, RenameTraveler y MarkNotificationsSeen. La portada libera `busy` en un `finally` y muestra el aviso «Este navegador no deja guardar datos…». El doble tiene `failReads` | PR #16 |
| **M3** | **ACEPTADO, aplicado** | TV1-017 y TV1-019 pasan a **Parcial** en el informe y en el seguimiento. «Crear/abrir/editar» se va a TV1-020/TV1-021, y el «destino correcto» con viajes reales al ACL de trips (TV1-021). Nuevo test de `notificationLink` | PR #16 |
| **M4** | **ACEPTADO** | `application` y el kernel por lista blanca (su `domain`, su `application` y `shared/kernel`), `features/** → core/**` prohibido, y las sondas del revisor en la autoprueba | Antes del código de S03 (primer PR) |
| **m1** | **ACEPTADO** | «Hola, {nombre}» en Inicio y el aviso «Hola, {nombre}. Crea tu primer viaje cuando quieras.» al empezar. «Nombre actualizado» al renombrar | Primer PR de S03 |
| **m2** | **MATIZADO** | La maqueta del itinerario, la sección «Tu itinerario y tu mapa» y las cifras de «Para grupos» se completan con la experiencia final de la portada. El ancla «Empezar» enfocará el campo del nombre. El informe deja de decir «con los textos del legacy» sin matiz | S07 (TV1-039, pulido); el foco, en S03 |
| **m3** | **ACEPTADO** | Badge con #E11D48 y texto blanco (manual §10) en la campana y en la barra inferior, con `aria-label`. La actividad con fecha relativa («hace 5 min»), como `fmtWhen` | Primer PR de S03 |
| **m4** | **ACEPTADO** | `getInitials` como función pura con test: dos iniciales, como el legacy y el manual | Primer PR de S03 |
| **m5** | **ACEPTADO** | Antes del ACL de trips, ajustar `TripMetrics` (moneda del viaje y número de países) y la tarjeta (fechas por definir, países y paradas, €/p, botones Agenda y Abrir viaje), con los textos del estado vacío del legacy. Los cambios de formato que se mantengan (por ejemplo, «0 €» con el locale `es`) se registran en la matriz | S03, antes de TV1-021 |
| **m6** | **ACEPTADO** | En móvil, título visible bajo la cabecera o foco en `main`. Las tarjetas del perfil con encabezados `h3`. El logo no decorativo con «Traveler by Serbaros» | Primer PR de S03 |
| **m7** | **ACEPTADO** | Decisión en S03, no en S07: cargar `TravelerDb` con `import('dexie')` diferido dentro del adaptador, o un ADR de presupuesto con una cifra objetivo. Revisar por qué CDK entra en el arranque | S03 |
| **m8** | **ACEPTADO (parcial ya)** | En S02 se añaden los tests de `notificationLink` y de la portada. Quedan los de `NotificationsStore` (badge «9+», `open()`), el ACL `ProfileSeenNotificationsStore`, los errores de `DashboardStore` y `ConfirmDialogComponent` | Primer PR de S03 |
| **m9** | **ACEPTADO (parcial ya)** | El informe ya dice 209 módulos, y §9 documenta DR-12b. Quedan la matriz de paridad (RN-65–68 y RN-70), §3/§4 con los puertos nuevos (`MarkPendingAsSeen`, `TripMetricsSource`, `TripAlertSource` y `SeenNotificationsStore`), DR-15b («componentes y su estado de UI»), y `docs/reports/S02/` | Al cerrar S02, tras fusionar |
| **m10** | **ACEPTADO** | Retirar `tabs`, porque S02 no lo usó, y registrar sin PII el fallo de `SetTheme` | Primer PR de S03 |
| **m11** | **ACEPTADO** | Convención de tablas Dexie por feature (una interfaz por feature sobre `TravelerDb`) y regla o revisión explícita | S03, antes de TV1-021 |

**Observaciones:**
- **O1 (migración del perfil legacy `vjr_…` → UUID y `viajeroId`, conflicto de perfiles):** aceptada como el riesgo principal de S03. Se diseña en ADR-005 o en el plan de migración de TV1-022/TV1-023 antes de escribir el migrador, y requiere decidir T-Q3 con el PO.
- **O2** (actualizaciones parciales o `TransactionRunner`) y **O4** (`versionchange` y bloqueo entre pestañas): aceptadas para TV1-021.
- **O3** (código muerto en `ProfileStore` y señal del perfil obsoleta): se acepta para el primer PR de S03.
- **O5** (foco al cerrar el diálogo abierto desde el menú): se acepta comprobarlo en la E2E de D-21 en S03.
- **O6** (regex de `.spec.ts` en dependency-cruiser) y **O7** (escaneo de PII en `app/src/**/testing`): aceptadas como tareas `chore` de S03.

**Avisos locales de `ng lint`:** confirmados. Solo aparecen en este equipo; la CI y ESLint directo no los dan. Se investigan aparte, sin bloquear.

## 3. Estado del sprint

- Con M1, M2 y M3 aplicados y la CI en verde, S02 cumple la condición de fusión del informe (§8).
- **Pendiente:** la aprobación del PO para fusionar el PR #16.
- **Al fusionar:**
  - TV1-015, TV1-016 y TV1-018 pasan a Hecho, y TV1-017 y TV1-019 a Parcial (con lo pendiente en S03);
  - se marca `sr` completo en el seguimiento;
  - se cierran los puntos de documentación de m9.
