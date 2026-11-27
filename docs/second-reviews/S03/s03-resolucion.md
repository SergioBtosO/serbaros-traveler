# S03: resolución de las segundas opiniones

> **Coordinación:** Tech Lead (Claude Code). El PO aprobó aplicar los cambios previos a cada fusión y decidió **B1 → opción A** (26-nov-2026) y **D-30 → migración manual**.
> **Informes evaluados, en esta carpeta:**
> - `s03-preparacion-second-review.md` (agy): PR #17, PR #18 y decisiones D-24 a D-28;
> - `s03-second-review.md` (Claude Code): PR #20, #22 y #21, y el #18;
> - `s03-pr23-second-review.md` (Gemini CLI): PR #23.
>
> **Estado final:** los PR #20, #22, #21 y #23 están en `main` (`e8682ef`) con la CI en verde. Los puntos aplazados se listan en §4.

## 1. Verificación independiente

- **Revisión de S03:** el coordinador reprodujo M1 (features en `app.config.ts`, bundle a 0,55 kB del aviso) y M2 (un v4 ilegible caía a v3 sin avisar) en las ramas antes de pedir los cambios.
- **Revisión del #23:** el coordinador reprodujo M1 (sin avisos tras importar), M2 (sin test v2 → v3) y M3 (`hexagonal-architecture.md` desfasado). Corrigió una afirmación de Gemini: el binario de Playwright sí existe en el equipo. La evidencia de E2E que citaba, la de la CI, es correcta.
- **PR #18:** tuvo dos revisiones, la de agy (preparación) y la de Claude Code. Las dos lo dan por cumplido; solo quedaba O5, que se cerró en el #22.

## 2. Resolución de la segunda opinión de S03

| ID | Resolución | Qué se hizo | Dónde |
|---|---|---|---|
| **B1** | **ACEPTADO, opción A (PO)** | Tabla `legacyPayloads` por viaje, en la misma transacción que `Trip`/`TripPlan` y el perfil. `verifyApplied` la cuenta. S05 y S06 la consumirán. Con D-30, la carga es manual, mediante la importación | #22 (tabla) y #23 (gateway); ADR-005 |
| **M1** | **ACEPTADO, aplicado** | Features en carga diferida (`core/shell/shell.routes.ts`). Bundle inicial de 649,45 a 493,38 kB; 504,43 kB al cerrar S03 | #22; ADR-023 |
| **M2** | **ACEPTADO, aplicado** | `LEGACY_V4_UNREADABLE`: un v4 ilegible bloquea y v3/v2 solo se usan si se eligen | #21 |
| **M3** | **ACEPTADO, aplicado** | `RestoreBackup` revoca en la misma transacción los `MigrationRecord` del snapshot | #21 |
| **M4** | **ACEPTADO, aplicado** | `validateTrip` y `validateTripPlan` comprueban enumerados y UUID, con casos negativos en el dominio y en los repositorios | #20 y #22 |
| **M5** | **ACEPTADO, aplicado** | ADR-019: `deviceId` y `createdBy` aplazados con motivo, UUID v8 deterministas (D-24) y efecto en V2.x. ADR-014: validación propia sin zod | #20, #21 y #23 |
| **m1** | **ACEPTADO, aplicado** | Claves `__proto__`, `constructor` y `prototype` descartadas con `UNSAFE_KEY_DROPPED` | #21 |
| **m2** | **PENDIENTE DEL PO** | Las paradas sin coordenadas se omiten con aviso, que ahora es visible tras importar (#23, M1) | Ronda del PO |
| **m3** | **APLAZADO → aplicado en S04** | `LinkedMemberRenamer` (RN-65): el perfil y los viajes enlazados se renombran en una transacción | Primer PR de S04 (`61f5643`) |
| **m4** | **PENDIENTE DEL PO** | Fechas obligatorias en M02 frente a «Fechas por definir» (RN-08) | Ronda del PO |
| **m5** | **MATIZADO** | El commit `wip` no se reescribe (exigiría forzar el push, que no está aprobado). Queda anotado en el #22 | #22 |
| **m6** | **ACEPTADO, aplicado** | Persistencia documentada en `hexagonal-architecture.md`, `feature-template.md`, la matriz y ADR-023 | #22 y #23 |
| **m7** | **ACEPTADO, aplicado** | E2E del foco al cerrar M02 y la confirmación de borrar (O5 de S02) | #22 |
| **m8** | **ACEPTADO, aplicado** | Retención: los 5 últimos respaldos por motivo, con aviso antes de podar | #23 |
| **m9** | **ACEPTADO, aplicado** | `RestoreTravelerProfile` dentro de la transacción. El `legacyId` del perfil no se guarda (C1) | #23 |
| **m10** | **APLAZADO → aplicado en S04** | `TripSummary` y `ListTripSummariesQuery` en la public-api de trips; los ACL de reporting y notifications los usan | Primer PR de S04 (`9e788a8`) |
| **m11** | **ACEPTADO, aplicado** | `EraseAllData` (D-26): solo IndexedDB, con confirmación y opción de exportar antes | #23 |

**Observaciones:**
- **O1 (UUID deterministas en V2.x):** registrado en ADR-019 y ADR-005.
- **O2 (texto del aviso de D-25):** se ajusta en S04.
- **O3 y O4 (preguntas al PO):** van a la ronda del PO.
- **O5 (`DeleteTrip` sin control de versión):** aceptado con D-21.
- **O6 (banner O4 fuera del shell):** se mantiene para S07.
- **O7 (cifras):** corregidas en los PR.

## 3. Resolución de la segunda opinión del PR #23 (Gemini)

| ID | Resolución | Qué se hizo |
|---|---|---|
| **M1** | **ACEPTADO, aplicado** (`c236b87`) | `/respaldo` muestra los avisos de `ImportSummary.warnings` tras importar: importes redondeados, paradas no encontradas o ambiguas y paradas sin coordenadas |
| **M2** | **ACEPTADO, aplicado** (`6af4cd9`) | Test de subida v2 → v3 que conserva todas las tablas |
| **M3** | **ACEPTADO, aplicado** (`a5a4e5a`) | `hexagonal-architecture.md` alineado con D-30 y con los puertos reales. Notas en ADR-014 (volcado legacy) y ADR-023 (medición) |
| **m1** | **Aplicado en S04** (`3a209b1`) | `replaceAll` transaccional en `RestoreBackup` (concurrencia entre pestañas) |
| **m2** | **Aplicado en S04** (`3a209b1`) | Error específico para un volcado con v4 corrupto y sin v3/v2 |
| **m3** | **Aplicado en S04** (`3a209b1`) | Desempate por `id` en `backup-retention.ts` |
| **m4** | **Aplicado en S04** (`3a209b1`) | `isUnsafeKey` en `toPaintedCountries`; limpiar `legacySources` |
| **m5** | **Informativo** | Pendientes de cierre, recogidos en §4 |

Observaciones: O1 (verificación del perfil en `verifyApplied`, cubierta por la transacción), O2 (E2E de foco en `/respaldo`) y O3 (notas de ADR, aplicadas con M3).

## 4. Pendientes al cerrar S03

| Tipo | Qué | Cuándo |
|---|---|---|
| Decisión del PO | **Decididas el 26-nov-2026 como D-31 a D-37** (`S03-decisiones-po.md`, ronda 5): tope de 99, reactivar una baja, convertir la meta, 2 noches también en la 1.ª parada, omitir las paradas sin coordenadas con aviso, fechas opcionales en M02 y ofrecer el borrado de las claves legacy tras exportar | D-32 y D-37 en el primer PR de S04; D-33 con la tabla de tasas |
| Técnico | m3 y m10 de S03; m1–m4 del #23; E2E de foco en `/respaldo` | **Hechos** en el primer PR de S04, junto con D-32 y D-37 |
