# S00 — Resolución de la segunda opinión (`second-reviewer`)

> **Coordinación:** Tech Lead junto con `solution-architect`, `qa-engineer` y `functional-analyst`.
> **Documento evaluado:** `planning/borradores/S00-second-review.md` (25-nov-2026).
> **Fuentes contrastadas:** `AGENTS.md`, `docs/agent-work/S00-decisiones-po.md`, `docs/architecture/*` (overview, hexagonal, domain-model, ADR-001..020), `docs/testing/casos-financieros-S00.*`, `docs/analysis/00..04` y `docs/Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md`.
> **Alcance de esta etapa:** Todos los cambios se entregan en `planning/borradores/S00-feedback-second-review/` para validación humana antes de promoverlos a `docs/`. No se modifica código ni `legacy/`.

---

## 1. Verificación independiente de evidencias (§2 del informe)

Comprobado directamente en el repositorio (25-nov-2026):
- **Hash de fuente legacy:** `legacy/index.html` (`5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001`) y `legacy/reference/index-diseno.html` (`d6e2e52ba3e0521e6840f2b19360ffe035cffe5aac0b039ae3b0fc0685e2acb4`) coinciden exactamente con `legacy/SHA256SUMS` y `AGENTS.md`.
- **Casos financieros (`docs/testing/casos-financieros-S00.json`):** 18 casos válidos; las sumas `Decimal` de `v1Expected.net` en `RES-01`, `RES-02`, `BAL-01`, `BAL-02` (`step1`–`step3`), `BAL-03`, `FON-01`–`04`, `PRS-01` y `LIM-01`–`03` cuadran a `0.00`.
- **Carpetas vacías y hooks:** confirmado `.gitkeep` único en `docs/functional-specification/` y `docs/reports/`, y `docs/second-reviews/` inexistente aún en la rama.

---

## 2. Resoluciones sobre los hallazgos (`M1–M3`, `m1–m4`)

| ID | Contrastación con evidencia | Resolución | Motivo técnico y de alcance (sin sobrearquitectura) | ¿Requiere PO? / Cuándo |
|---|---|---|---|---|
| **M1** | **CIERTO** (y más amplio: además de `S00-decisiones-po.md` l. 73, `domain-model.md` l. 82/88/153/164, `hexagonal-architecture.md` l. 120 y `architecture-overview.md` l. 152, también aparece en `hexagonal-architecture.md` l. 58 y `ADR-020` l. 10). | **ACEPTADO** | `D-16` resuelve la baja mediante estado `baja` dentro del agregado `Trip`, excluyendo nuevas asignaciones y conservando historial y saldo (`LIM-01`). **Sin sobrearquitectura:** en V1 **no se necesitan manejadores ni emisión del evento `MemberRemoved`** porque no se borran ni reasignan referencias históricas en `Booking`/`Finance`/`Agenda`. | No (`D-16` cerrado). Borrador listo; promover antes/al inicio de **S01**. |
| **M2** | **CIERTO.** `domain-model.md` cita `D-01 a D-18` en l. 3 pero omite en §4: gasto sin pagador como `planned` y KPI "Real" de Reservas (`D-14`, l. 127), fondo abierto y reparto proporcional del déficit (`D-15`, l. 129/131), día extra con tarifa de última parada y viaje de 0 noches = 1 día (`D-17`, l. 104), y coste = reparto según `D-01` sobre presentes (`D-18`, l. 114). | **ACEPTADO** | `domain-model.md` es el contrato vivo para S04–S06 y debe alinearse con `casos-financieros-S00.md`. Solo requiere precisar las reglas ya aprobadas en §4, sin añadir entidades ni servicios artificiales. | No (`D-13..D-18` cerrados). Borrador listo; promover antes/al inicio de **S01**. |
| **M3** | **CIERTO.** `docs/functional-specification/` y `docs/reports/` solo contienen `.gitkeep`. | **MATIZADO** | **Aceptado** crear una matriz de paridad ligera (`functional-specification/parity-matrix.md`) que trace `P01–P28`, `M01–M12`, `RN-01–RN-70` y `D1c` sin duplicar el inventario. **Rechazado** crear un informe artificial de QA en `docs/reports/S00/`: en S00 no hay código ejecutable, build ni tests (`00-repository-assessment.md` §4–5), y la auditoría de cierre queda documentada en `s00-second-review.md`; el primer informe en `docs/reports/` será el de **S01**. | Confirmación del PO sobre omitir `reports/S00/`. Borrador `parity-matrix.md` listo ahora. |
| **m1** | **CIERTO.** Referencias al spike/MapLibre en `hexagonal-architecture.md` (l. 9, 34, 42, 87, 88, 97, 172, 173, 182, 191, 200), `architecture-overview.md` (l. 29, 119), `ADR-016` (l. 19–20), `Traveler_Prompts_Agentes.md` (l. 190) y `Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md` (l. 457). | **MATIZADO** | **Aceptado** limpiar las menciones condicionales al spike S04, `ZardMapRenderer`, `shared/components/map/` y `provideZardMap` en los documentos vivos. **Matiz:** conservar `maplibre-gl` y `ng-mapcn` como prohibiciones preventivas en `DR-02` y `DR-11` protege contra su uso en V1 sin nuevo ADR. No tocar informes históricos `03`/`04`. | No (`D-10` cerrado). Borradores listos ahora. |
| **m2** | **CIERTO.** En `Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md`, §6 (l. 600–616) omite `ADR-013..020` y mantiene estados previos; §9 (l. 648–659) mantiene `[ ]` en tareas ya completadas en S00. | **ACEPTADO** | La guía consolidada sigue viva en el repo; mantener §6 y §9 sincronizados evita contradicciones con `docs/architecture/`. | No. Borrador listo ahora. |
| **m3** | **CIERTO.** `ADR-002` l. 9 dice `20+, recomendado 21+`; `03-zard-component-matrix.md` l. 122 mantiene preguntas respondidas en `D-11`. | **MATIZADO** | **Aceptado** actualizar `ADR-002` l. 9 a **Angular 22 (`D-09`)**. **Rechazado** editar `03-zard-component-matrix.md`: es un informe histórico de entrada de S00 que originó `D-09` y `D-11`; editarlo rompería su trazabilidad. | No (`D-09`, `D-11` cerrados). Borrador `ADR-002` listo ahora. |
| **m4** | **CIERTO y ya mitigado.** `00-repository-assessment.md` l. 36 muestra `.agents/skills/`, pero §13 (l. 157–164) explica el traslado posterior a `.claude/skills/`. | **RECHAZADO (sin acción)** | Es una fotografía histórica verificada en `e4243de` ya aclarada en el propio informe. | Sin acción. |

---

## 3. Resoluciones sobre las mejoras recomendadas (`#1–#6`)

| # | Mejora | Resolución | Evaluación y plan de aplicación | ¿PO? |
|---|---|---|---|---|
| **1** | Sincronizar `domain-model.md`, `S00-decisiones-po.md` y referencias `D-10`/`F-Q6`. | **ACEPTADO** | Preparado en esta carpeta de borradores incluyendo también `hexagonal-architecture.md`, `architecture-overview.md`, `ADR-002`, `ADR-016`, `ADR-020` y prompt S04. Promover a `docs/` tras validar. | No |
| **2** | Definir Matriz de Paridad mínima (`parity-matrix.md`). | **ACEPTADO** | Preparada en `functional-specification/parity-matrix.md` dentro de esta carpeta de borradores para validación y paso a `docs/functional-specification/parity-matrix.md`. | No |
| **3** | Verificación real en S01 (`TV1-009/010`) de `zard-cli` + Angular 22 + CSP. | **ACEPTADO** | **Diferido a S01 (`TV1-009`/`TV1-010`).** Fijará `zard-cli --version`, transitivas reales de `add sidebar`, presencia de `LICENSE` OFL en Fontsource y compatibilidad real de `style-src 'self'` (`ADR-016`) en el ADR de versiones de S01. | No |
| **4** | Incorporar `casos-financieros-S00.json` y guardarraíles a la suite de tests desde S01. | **MATIZADO** | **Diferido en dos pasos:** en **S01 (`TV1-014`/`TVA-004`)**, test de esquema + invariante de suma `0.00` sobre `casos-financieros-S00.json` y validación JSON ampliada en CI; en **S04/S05/S06**, tests unitarios de dominio ejecutables contra `PRE-*`, `PER-*`, `RES-*`, `BAL-*`, `FON-*` y `LIM-*` cuando existan los agregados/servicios. | No |
| **5** | Mini-ronda del PO al inicio de S02 para `T-Q11`, `F-Q7`, `F-Q9` y `breadcrumb`. | **ACEPTADO (matiz `F-Q7`)** | **Diferido al arranque de S02.** `T-Q11` (`TV1-018`), `F-Q9` (`TV1-017`) y `breadcrumb` (`TV1-015`) bloquean diseño de S02. `F-Q7` ("Líder") solo impacta el copy visible en V1 al no existir roles con permisos reales (`RN-12/13`), pudiendo cerrarse aquí o en S03. | **Sí (PO en S02)** |
| **6** | Sincronizar §6 y §9 de `Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md`. | **ACEPTADO** | Preparado en borrador junto con #1. | No |

> **Observación para S01 (`TV1-013` y `TVA-004`, §6.3 del informe):** el arranque síncrono del tema (`ThemePreferenceStore`) deberá respetar a la vez `ADR-016` (CSP `script-src 'self'`) y `DR-13` (`localStorage` acotado a `profile/infrastructure/theme`, permitiendo explícitamente el mecanismo elegido en la configuración de `dependency-cruiser`/ESLint).

---

## 4. Aprobación del informe `S00-second-review.md` y mapa de promoción a `docs/`

El informe `planning/borradores/S00-second-review.md` **queda aprobado para su paso a `docs/second-reviews/S00/s00-second-review.md`** en la versión revisada de esta carpeta (`s00-second-review.md`), que incorpora la sección **§8. Resolución de revisión y seguimiento**.

| Borrador en `planning/borradores/S00-feedback-second-review/` | Destino final al validar |
|---|---|
| `s00-second-review.md` | `docs/second-reviews/S00/s00-second-review.md` |
| `functional-specification/parity-matrix.md` | `docs/functional-specification/parity-matrix.md` |
| `agent-work/S00-decisiones-po.md` | `docs/agent-work/S00-decisiones-po.md` |
| `architecture/domain-model.md` | `docs/architecture/domain-model.md` |
| `architecture/hexagonal-architecture.md` | `docs/architecture/hexagonal-architecture.md` |
| `architecture/architecture-overview.md` | `docs/architecture/architecture-overview.md` |
| `architecture/decisions/ADR-002-angular-zard-ui-real.md` | `docs/architecture/decisions/ADR-002-angular-zard-ui-real.md` |
| `architecture/decisions/ADR-016-renderizado-seguro-csp.md` | `docs/architecture/decisions/ADR-016-renderizado-seguro-csp.md` |
| `architecture/decisions/ADR-020-integracion-contextos-estado-ui.md` | `docs/architecture/decisions/ADR-020-integracion-contextos-estado-ui.md` |
| `Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md` | `docs/Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md` |
| `prompts/Traveler_Prompts_Agentes.md` | `docs/prompts/Traveler_Prompts_Agentes.md` |
