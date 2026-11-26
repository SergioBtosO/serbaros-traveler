# Sprint 3: informe de cierre técnico

> Dominio de viajes y persistencia local segura. 25 y 26-nov-2026.
> Estado: **cerrado** (`main` en `e8682ef`, con la CI en verde). Las preguntas abiertas se decidieron en la ronda del PO del 26-nov-2026 (D-31 a D-37).
> Segundas opiniones y su resolución: `docs/second-reviews/S03/`.

## 1. Cómo se trabajó

- **Preparación (PR #17 y #18, agy):**
  - cierre documental de S02 (m9);
  - regla M4 (lista blanca de los casos de uso y del kernel) y tablas Dexie por feature (DR-13c, DR-08c);
  - paridad pendiente de S02;
  - tests pendientes;
  - decisiones D-24 a D-28 y ADR-023.
- **Marca (PR #19):** logo, cabecera y menú lateral, con la decisión D-29.
- **Historias en tres sesiones paralelas**, con archivos separados y coordinadas por mensajes:
  - dominio, PR #20;
  - persistencia, PR #22;
  - migración e import/export, PR #21 y PR #23.

  Las dependencias en cadena (dominio → persistencia → migración) obligaron a coordinar los metadatos sincronizables, las tablas de respaldo y `copyTrip`. Además, una sesión agotó el límite de uso. Lección: dividir en paralelo solo lo que sea de verdad independiente.
- **Segundas opiniones:** agy revisó la preparación. Claude Code revisó #20, #22, #21 y #18. Gemini CLI revisó el #23. Todos los hallazgos previos a fusionar se aplicaron antes de cada merge.

## 2. Estado por historia

| ID | Historia | Estado | Evidencia |
|---|---|---|---|
| TVA-006 | Convenciones sincronizables | Hecho | PR #20: IDs UUID con marca, `LegacyId`, `EntityMetadata` (`createdAt`, `updatedAt` y `version`) y control optimista. `deviceId` y `createdBy` aplazados en ADR-019 (M5) |
| TV1-020 | Trip, Route, Stop, Traveler, Group, Origin y CountrySelection | Hecho | PR #20: agregados `Trip` y `TripPlan` con las invariantes RN-01–RN-37, D-01, D-16 y D-25, contrastados con los fixtures v4. `copyTrip`/`copyTripPlan` (C7). Validación de enumerados y UUID (M4) |
| TV1-021 | Repositorios y esquema Dexie | Hecho | PR #22: `TravelerDb` v2 (subida desde v1 probada), `TransactionRunner` con rollback y anidamiento, repositorios con control optimista y contratos en memoria y Dexie. Casos de uso crear, editar, duplicar y eliminar (D-21). Modal M02. ACL reales de reporting y notifications. Carga diferida (M1) |
| TV1-022 | Migrar v4 y v3/v2 sin pérdida | Hecho, como migración manual (D-30) | PR #21 y #23: lector legacy (v4, v3/v2 y export unificado), aviso al arrancar, volcado completo con aviso de PII, «Empezar de cero» sin tocar las claves legacy, importación sin pérdida con `legacyPayloads` (B1, opción A) y M2/M3 de la revisión |
| TV1-023 | Migrar tema y perfil | Hecho | El tema conserva su clave legacy. El perfil se restaura dentro de la transacción (m9). El `legacyId` del perfil no se guarda (C1) |
| TV1-024 | Import/export JSON versionado | Hecho | `PreviewImport`/`ApplyImport` (copia por defecto, snapshot obligatorio antes de reemplazar, nunca por título), `ExportBackup` (sin PII ni adjuntos por defecto, D-07 y D-27), `RestoreBackup`, retención de 5 por motivo (m8), `EraseAllData` (D-26) y avisos visibles tras importar |

También cierra lo que S02 dejó pendiente: **TV1-017** (crear, abrir y editar desde el dashboard) y **TV1-019** (que las notificaciones lleven a su destino), en el PR #22 con E2E. S02 queda 5/5.

## 3. Decisiones del sprint

| ID | Decisión | Registro |
|---|---|---|
| D-24 | IDs nuevos en UUID; remapeo determinista `vjr_…` → UUID | `S03-decisiones-po.md`, ADR-019 |
| D-25 | La moneda base se puede cambiar con aviso | `S03-decisiones-po.md` |
| D-26 | «Borrar todos los datos» solo afecta a IndexedDB | `S03-decisiones-po.md` |
| D-27 | Límites de importación y adjuntos | `S03-decisiones-po.md`, ADR-014, ADR-017 |
| D-28 | Presupuesto del bundle de 650/850 kB | ADR-023 |
| D-29 | Tamaños del logo de producción | `S03-decisiones-po.md`, manual de marca |
| D-30 | **Migración manual**: aviso, volcado completo, envío a sergio.barrientos@serbaros.com y «Empezar de cero» sin borrar | `S03-decisiones-po.md`, ADR-005, ADR-007 |
| D-31 a D-37 | Ronda de cierre: tope de 99, reactivar una baja, convertir la meta, 2 noches en la 1.ª parada, omitir las paradas sin coordenadas, fechas opcionales y borrar las claves legacy tras exportar | `S03-decisiones-po.md` (ronda 5) |
| B1 | Opción A: `legacyPayloads` conserva lo que V1 aún no modela | `s03-resolucion.md`, ADR-005 |

## 4. Comprobaciones (`main` en `e8682ef`, 26-nov-2026)

| Paso | Resultado |
|---|---|
| `npm run arch` | Sin violaciones (408 módulos, 1683 dependencias) |
| `npm run arch:selftest` | 61 infracciones sembradas en 27 reglas, sin falsos positivos |
| `npm run test:ci` | 48 archivos y 375 tests, todos en verde |
| `npm run build` | 504,43 kB iniciales (126,81 kB transferidos), por debajo del aviso de 650 kB (ADR-023) |
| E2E (CI del PR #23, `--workers=1`) | 34 pasan y 2 se omiten a propósito (escritorio y móvil) |
| CI de `main` | Run `45857636092` en verde |

En este equipo, `ng lint` y ESLint muestran 7 avisos «Unused eslint-disable directive» en líneas con `console.*` o en código de Zard. La CI da «All files pass linting». No vienen de este sprint.

## 5. Pendientes

| Tipo | Qué | Cuándo |
|---|---|---|
| Decisión del PO, ya tomada | D-31 a D-37 (ronda 5 de `S03-decisiones-po.md`). Pendientes de implementar: D-32 (reactivar una baja) y D-37 (borrar las claves legacy tras exportar) | Primer PR de S04; D-33 con la tabla de tasas |
| Técnico | `LinkedMemberRenamer` (RN-65), `TripSummary` en la public-api de trips (m10) y los menores m1–m4 de la revisión del #23 | Primer PR de S04 |
| Técnico | `FileStorage` con Blob para portadas y adjuntos (ADR-017) y aviso de cuota (D1c-1) | Con la pantalla que los use (S04–S05) |
