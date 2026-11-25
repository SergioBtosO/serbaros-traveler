# S00 — Revisión independiente y segunda opinión (`second-reviewer`)

> **Agente:** `second-reviewer` (modo solo lectura sobre entregables del repo; revisado y aprobado tras evaluación de Tech Lead, `solution-architect`, `qa-engineer` y `functional-analyst` — ver §8).
> **Fecha:** 25-nov-2026
> **Alcance auditado:** Cierre de Sprint 0 (`TV1-001` a `TV1-008`, `TVA-001` a `TVA-003`) en rama `chore/agent-second-reviewer` (basada en `chore/gemini-md` / `main` en `a0049c5`).
> **Skill de referencia:** `code-review`, `hexagonal-architecture`, `ddd-light-modeling`.

---

## 1. Resumen ejecutivo

**Veredicto para pasar a S01:** **APROBADO CON OBSERVACIONES** (*Ready with observations*).

Sprint 0 está muy por encima de la media en rigor documental, trazabilidad de decisiones del PO (`D-01` a `D-19`) y seguridad/privacidad preventiva:
- La fuente funcional `legacy/index.html` es inmutable y su SHA-256 coincide exactamente con `legacy/SHA256SUMS` y `AGENTS.md`.
- Los 12 fixtures JSON legacy + `casos-financieros-S00.json` son sintácticamente válidos, sintéticos y libres de PII detectable.
- Los 18 casos financieros de referencia están aprobados y verificados matemáticamente: todos los saldos netos de V1 cuadran a `0,00`.
- La arquitectura Hexagonal + DDD ligero está bien acotada (`domain` puro, `BookingItem` único sin `ExpenseRepository` redundante, `NotificationPolicy` sin gateway prematuro en V1, `WorldMapRenderer` encapsulado para D3 sin spike).

Sin embargo, la velocidad de iteración de las 4 rondas de decisiones del PO dejó **desajustes de sincronización documental** (especialmente en `domain-model.md`, `S00-decisiones-po.md` con `F-Q6`, y referencias residuales al spike de mapa en `hexagonal-architecture.md` y la guía consolidada), además de **dos huecos organizativos** (`docs/functional-specification/` vacío sin matriz de paridad, y ausencia de reporte de cierre en `docs/reports/S00/`). Ninguno bloquea el arranque técnico de **S01** (`TV1-009`..`TV1-014`, `TVA-004`..`005`), pero conviene corregir los desajustes de dominio antes de entrar en **S03/S04**.

---

## 2. Comprobaciones realizadas (evidencia verificada)

| Comprobación | Comando / Archivo inspeccionado | Resultado |
|---|---|---|
| Hash de fuente legacy | `Get-FileHash .\legacy\index.html, .\legacy\reference\index-diseno.html -Algorithm SHA256` vs `legacy/SHA256SUMS` | **OK** (`5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001` y `d6e2e52ba3e0521e6840f2b19360ffe035cffe5aac0b039ae3b0fc0685e2acb4`) |
| Declaración en `AGENTS.md` | `AGENTS.md` l. 6 | **OK** (SHA-256 exacto citado) |
| Archivos prohibidos en Git | `git ls-files` (patrones de `.github/workflows/ci.yml` l. 36) | **OK** (0 coincidencias) |
| Validez JSON en `docs/testing/` | `python -c "import glob,json; ..."` sobre 13 archivos `.json` | **OK** (13/13 válidos) |
| Ausencia de PII en `docs/testing/` | Regex de correos (`!= @example.*`) y DNI/NIE (`!= X000000nT`) de `ci.yml` l. 52–54 | **OK** (0 coincidencias) |
| Cuadre matemático de casos financieros | Suma con `Decimal` de `v1Expected.net` en `docs/testing/casos-financieros-S00.json` (`RES-01`, `BAL-01/02/03`, `FON-01/02/03/04`, `PRS-01`, `LIM-01/02/03`) | **OK** (todos suman `0.00`, incluidos `step1`/`step2`/`step3` de `BAL-02`) |
| Estado de ADRs | Lectura de cabecera de los 17 archivos `docs/architecture/decisions/ADR-*.md` | **OK** (todos aceptados por PO: `D-19`, `D-06`, `D-07`, `D-08`, `D-10`, `D-12`, `D-13`; `010–012` reservados V2/V2.x/V3) |
| Protección local de `main` | `.githooks/pre-commit`, `.githooks/pre-push`, `git config core.hooksPath` | **OK** (`core.hooksPath = .githooks`; nota: protección de servidor en GitHub desactivada por plan privado sin Pro, `00-repository-assessment.md` §7) |

---

## 3. Validación de historias de S00 y Definition of Done

| ID | Descripción | Estado verificado | Evidencia principal |
|---|---|---|---|
| `TV1-001` | Versionar captura producción v33 inmutable | **Cumplido** | `legacy/index.html`, `SHA256SUMS`, `PROVENANCE-headers.txt`, `legacy/README.md`, `.gitattributes` (`-text -diff`) |
| `TV1-002` | Inventario funcional (pantallas, templates, eventos, reglas) | **Cumplido (con nota)** | `docs/analysis/01-functional-inventory.md` (`P01–P28`, `M01–M12`, `RN-01–70`). *Nota:* la matriz de paridad en `docs/functional-specification/` sigue vacía (ver hallazgo M3). |
| `TV1-003` | Claves LocalStorage y fixtures JSON anonimizados | **Cumplido** | `docs/testing/fixtures/legacy/` (12 JSON + `README.md` con punto fijo contra `normalizeTripObject`) |
| `TV1-004` | Validar reglas de presupuesto, grupos, reservas y balance | **Cumplido** | `docs/testing/casos-financieros-S00.md` y `.json` (18 casos recalculados y aprobados con `D-01..D-04`, `D-13..D-18`) |
| `TV1-005` | Auditar componentes Zard y mapa de equivalencias | **Cumplido** | `docs/analysis/03-zard-component-matrix.md` (set mínimo S01 `button sidebar dropdown tabs`, exclusión de `dark-mode`) |
| `TV1-006` | Auditar D3, TopoJSON, world-atlas, Nominatim, fuentes y exportadores | **Cumplido** | `docs/analysis/04-dependencias-licencias.md` (versiones exactas, licencias SPDX, política Nominatim, hallazgo `@ng-icons` ≥ Angular 22) |
| `TV1-007` | Verificar manifest, SW y requisitos offline | **Cumplido** | `docs/analysis/02-technical-inventory.md` §0 y §6 (404 verificado en prod) + `ADR-008` aceptado (`D-08`) |
| `TV1-008` | Repo Traveler, `AGENTS.md`, skills y CI base | **Cumplido** | `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, 21 skills en `.claude/skills/`, `.github/workflows/ci.yml`, `.githooks/` |
| `TVA-001` | Glosario ubicuo, bounded contexts y context map | **Cumplido** | `docs/architecture/architecture-overview.md` §3–4, `domain-model.md` §2, `ADR-001`, `ADR-006` (`D-05`) |
| `TVA-002` | Invariantes, agregados y VOs candidatos | **Cumplido (con desfase menor)** | `docs/architecture/domain-model.md` §1, §3–4 (`CommonFund` confirmado como agregado en `D-04`; faltan precisiones `D-14..D-18`, ver M2) |
| `TVA-003` | Puertos, adaptadores y reglas de dependencia Hexagonal + ADRs | **Cumplido** | `docs/architecture/hexagonal-architecture.md` + 17 ADRs aceptados (`DR-01` a `DR-14` definidos para CI de S01) |

### Checklist DoD de S00 (`docs/prompts/Traveler_Prompts_Agentes.md` l. 111)
- [x] No hay PII en fixtures/logs.
- [x] Fuente legacy intacta (`SHA256SUMS` OK).
- [x] Cada contexto tiene responsabilidad y lenguaje.
- [x] Dependencias auditadas y enfoque aprobado (`D-09`, `D-10`, `D-12`).
- [~] Sprint 1 listo: **listo para iniciar** (`Angular 22`, set Zard mínimo, `ThemePort` propios ya reflejados en el prompt S01), con riesgos técnicos de arranque identificados en §5.

---

## 4. Hallazgos por severidad

### Bloqueantes
*(Ninguno para iniciar S01.)*

### Mayores

- **[M1] Decisión `D-16` (`F-Q6`: baja de integrante) figura aún como pendiente en 4 documentos.**
  - **Evidencia:**
    - `docs/agent-work/S00-decisiones-po.md` l. 57 aprueba `D-16` ("Dar de baja..."), pero l. 73 (`Pendientes para rondas siguientes`) aún incluye `borrar integrante con referencias (F-Q6)`.
    - `docs/architecture/domain-model.md` l. 88 (`El efecto fuera del agregado lo fija F-Q6...`), l. 153 (`Solo si F-Q6 lo decide...`) y l. 164 (`Decidir con el PO: RN-20 (F-Q6)`).
    - `docs/architecture/hexagonal-architecture.md` l. 120 (`MemberRemoved (trips) queda pendiente de F-Q6`).
    - `docs/architecture/architecture-overview.md` l. 152 (tabla de decisiones pendientes).
  - **Impacto:** Riesgo de que en S03 (`TV1-020`) un implementador reabra `F-Q6` o deje sin modelar el estado `baja` en `Member` y la exclusión de nuevas asignaciones conservando historial/saldo.

- **[M2] `domain-model.md` no refleja todavía las precisiones `D-14`, `D-15`, `D-17` y `D-18` (aunque su cabecera cita `D-01 a D-18`).**
  - **Evidencia:**
    - `docs/architecture/domain-model.md` l. 3 afirma `decisiones D-01 a D-18`, pero:
      - l. 127 (`Expense` en §4.5) solo recoge `D-03` (`pendiente` = previsto) y omite **`D-14`** (un gasto sin pagador cuenta como previsto hasta que alguien lo pague, y `D-03`/`D-14` aplican también al KPI "Real" de Reservas).
      - l. 129 (`CommonFund` en §4.5) recoge `D-04` pero omite **`D-15`** (saldo en vivo con el fondo abierto y reparto proporcional del déficit entre aportantes con aviso en UI).
      - l. 104 (`BudgetEstimator` en §4.2) recoge `D-02` pero omite **`D-17`** (el día extra de comida usa la tarifa de la última parada; un viaje de 0 noches cuenta 1 día).
      - l. 114 (`RouteToBookingSync` en §4.3) omite **`D-18`** (coste y reparto usan las mismas personas presentes según `D-01`).
  - **Impacto:** Quien implemente `S04`, `S05` o `S06` tomando `domain-model.md` como fuente de reglas podría omitir estas condiciones si no cruza `casos-financieros-S00.md`.

- **[M3] Carpeta `docs/functional-specification/` vacía (matriz de paridad) y `docs/reports/` sin registro de S00.**
  - **Evidencia:** `docs/functional-specification/.gitkeep` y `docs/reports/.gitkeep` son los únicos archivos en ambas carpetas. La guía consolidada (l. 346) cita `inventario + matriz de paridad` en los entregables de S00 y `docs/README.md` (l. 21) asigna `functional-specification/` a la matriz de paridad.
  - **Impacto:** Sin una tabla maestra de trazabilidad (`Pxx`/`RN-xx`/`D-xx` → sprint destino y estado), en S02–S07 será más difícil auditar paridad de un vistazo y evitar olvidos en `D1c` (comportamientos no replicados).

### Menores

- **[m1] Referencias residuales al spike de mapa descartado por `D-10` (MapLibre / `ng-mapcn`).**
  - **Evidencia:**
    - `docs/architecture/hexagonal-architecture.md` l. 34 (`shared/components/map/`), l. 42, l. 88, l. 97, l. 172 (`si el spike de S04 lo aprueba, ZardMapRenderer`) y l. 200 (`DR-11` menciona `provideZardMap` y `maplibre-gl` en V1).
    - `docs/architecture/architecture-overview.md` l. 119 y `ADR-016` l. 19–20 aún contemplan la bifurcación de spike en V1.
    - `docs/prompts/Traveler_Prompts_Agentes.md` l. 190 (S04) mantiene "No cambiar motor de mapas sin spike y ADR" (en `D-10` se decidió no hacer spike en V1).
  - **Impacto:** Ruido documental menor para quien lea esos documentos en S01/S04 (el propio `ADR-004` l. 112–124 ya aclara la decisión `D-10`).

- **[m2] Tabla de ADRs (§6) y checklist (§9) desactualizados en `docs/Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md`.**
  - **Evidencia:** §6 (l. 600–616) solo lista ADR 001–012 (faltan `013–020`, `004` aún dice "hasta tener prueba de paridad", y `002/003/005/009` figuran como S01/S03 aunque ya fueron redactados y aceptados en S00). §9 (l. 648–659) tiene casi todos los `[ ]` de arranque sin marcar.
  - **Impacto:** Un agente que siga el orden de lectura de `docs/README.md` verá un estado desfasado frente a `docs/architecture/` y `S00-decisiones-po.md`.

- **[m3] Desfase menor en `ADR-002` y `03-zard-component-matrix.md` respecto a `D-09` y `D-11`.**
  - **Evidencia:** `ADR-002` l. 9 indica `Angular (20+, recomendado 21+)` cuando `D-09` ya fijó **Angular 22**; `03-zard-component-matrix.md` l. 122 conserva como pregunta abierta "¿El PO aprueba sacar `dark-mode`... ¿Daylight es el tema por defecto?" ya contestada en `D-11`.

- **[m4] Nota histórica de ruta de skills en `00-repository-assessment.md`.**
  - **Evidencia:** l. 36 muestra `.agents/skills/`, aunque §13 (l. 160) explica correctamente el traslado a `.claude/skills/`. Sin impacto funcional.

---

## 5. Segunda opinión: mejoras recomendadas (priorizadas)

| # | Mejora propuesta | Por qué aporta valor | Impacto / Esfuerzo | Cuándo aplicarla |
|---|---|---|---|---|
| **1** | **Actualizar `domain-model.md`, `S00-decisiones-po.md` y referencias a `D-10`/`F-Q6`** | Evita que `domain-model.md` contradiga a los casos financieros aprobados (`D-14..D-18`) o reabra decisiones ya cerradas (`D-16`, `D-10`) al implementar S03–S06. | Alto / Bajo (~20 min) | **Antes o al inicio de S01** (no requiere nuevo ADR, solo sincronización documental) |
| **2** | **Definir la Matriz de Paridad mínima en `docs/functional-specification/parity-matrix.md`** | Cierra el entregable pendiente de S00 con una tabla ligera (`P01–P28`, `M01–M12`, `RN-01–70` → sprint objetivo, cambio aprobado `D-xx` o "No replicar `D1c`"), sirviendo de índice vivo para `qa-engineer` y `second-reviewer` desde S02. | Medio / Bajo–Medio | **Inicio de S01 o apertura de S02** |
| **3** | **Ejecutar como primer paso verificable de S01 (`TV1-009/010`) una comprobación real de `zard-cli` + Angular 22 + CSP** | `03-zard-component-matrix.md` y `04-dependencias-licencias.md` dejan `pendiente` la versión exacta de `zard-cli`, las transitivas reales de `add sidebar`, la licencia OFL dentro de Fontsource y si la CSP `style-src 'self'` de `ADR-016` choca con Angular/Tailwind/CDK. Fijarlo en el primer ADR de versiones de S01 evita retrabajo en S02. | Crítico / Bajo (2 h en S01) | **Primer PR de S01 (`TV1-009` / `TV1-010`)** |
| **4** | **Convertir `casos-financieros-S00.json` y los guardarraíles en parte fija de la suite de tests desde S01** | En S01 (`TV1-014` / `TVA-004`) conviene añadir no solo `dependency-cruiser` + ESLint para `DR-01..DR-14`, sino también un test mínimo que verifique que `casos-financieros-S00.json` mantiene invariantes estructurales y que el `pre-commit`/CI cubren también validez de cualquier JSON añadido en el proyecto. | Medio–Alto / Bajo | **En S01 (`TV1-014` / `TVA-004`)** |
| **5** | **Programar una mini-ronda del PO al abrir S02 para cerrar `T-Q11`, `F-Q7`, `F-Q9` y `breadcrumb`** | Estas 4 preguntas no bloquean S01, pero sí tocan directamente `TV1-015` (shell: `breadcrumb`), `TV1-017` (confirmaciones de borrado `F-Q9`) y `TV1-018` (perfil y "Cerrar sesión" `T-Q11`). Resolverlas al inicio de S02 evita rehacer pantallas de navegación y perfil. | Medio / Bajo | **Inicio de S02** |
| **6** | **Sincronizar §6 y §9 de `Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md` (o marcarla como línea base congelada)** | Si la guía consolidada se mantiene viva, conviene actualizar §6 (`ADR-013..020` y estado real) y marcar §9. Si se considera snapshot de arranque, añadir una nota en cabecera remitiendo a `docs/architecture/` y `docs/agent-work/S00-decisiones-po.md`. | Bajo / Muy bajo | **Junto con mejora #1** |

---

## 6. Riesgos a vigilar en Sprint 1 (S01)

1. **Protección de `main` en GitHub:** El repositorio privado no tiene *branch protection* en el servidor (`00-repository-assessment.md` §7). Seguir exigiendo PR + check verde de CI y verificar `git config core.hooksPath .githooks` en cada entorno.
2. **Compatibilidad práctica de Zard UI con Angular 22:** Confirmar en `TV1-010`/`TV1-011` la versión exacta de `zard-cli` (no hay `update` automático), el diff de `styles.css` con Tailwind v4 y los textos `sr-only` en inglés de los componentes copiados (`Close`, `Toggle Sidebar`).
3. **Regla `DR-01..DR-14` en `TVA-004`:** Asegurar que `dependency-cruiser` y ESLint distinguen bien entre el puerto `WorldMapRenderer` (en `presentation/map` sin librerías prohibidas) y su adaptador `D3WorldMapRenderer`, y que `core/` (arranque síncrono de `ThemePort`) no viola `DR-13` (donde `localStorage` está acotado a `profile/infrastructure/theme`). *(Ojo técnico para S01: `ThemePreferenceStore` / script anti-flash en `index.html` o `APP_INITIALIZER`/`provideAppInitializer` debe quedar explícitamente permitido en la configuración de `DR-13`.)*

---

## 7. Recomendación final

- **S00 puede darse por cerrado** para iniciar **S01** (`TV1-009`..`TV1-014`, `TVA-004`, `TVA-005`) sin bloqueos técnicos.
- Antes de empezar **S03/S04** (idealmente en un pequeño PR de limpieza documental paralelo o previo a S01), conviene aplicar las **mejoras #1, #2 y #6** para que `domain-model.md`, `S00-decisiones-po.md` y `docs/functional-specification/` reflejen fielmente todo lo aprobado por el PO en S00.

---

## 8. Resolución de revisión y seguimiento (Tech Lead / `solution-architect` / `qa-engineer` / `functional-analyst`)

> **Fecha de resolución:** 25-nov-2026 · **Borradores preparados en:** `planning/borradores/S00-feedback-second-review/`.

| Ítem | Resolución | Decisión técnica y seguimiento |
|---|---|---|
| **M1** (`F-Q6` / `D-16`) | **ACEPTADO** | Se actualiza `S00-decisiones-po.md`, `domain-model.md`, `hexagonal-architecture.md` (incl. l. 58), `architecture-overview.md` y `ADR-020` l. 10. Sin sobrearquitectura: `Member.status = baja` vive dentro de `Trip` y en V1 no requiere emitir ni suscribir `MemberRemoved`. |
| **M2** (`D-14..D-18` en dominio) | **ACEPTADO** | Se incorporan en `domain-model.md` §4 las precisiones `D-13`, `D-14` (gasto sin pagador = previsto; aplica a KPI "Real"), `D-15` (saldo en vivo + reparto proporcional de déficit), `D-17` (última parada; 0 noches = 1 día) y `D-18` (coste y reparto según `D-01` en presentes). |
| **M3** (matriz de paridad y `reports/S00/`) | **MATIZADO** | **Aceptado** crear `docs/functional-specification/parity-matrix.md`. **Rechazado** crear un reporte QA artificial en `docs/reports/S00/` al no existir código ni ejecución de tests en S00; el primer informe QA en `docs/reports/` corresponderá a **S01**. |
| **m1** (referencias spike `D-10`) | **MATIZADO** | Se retiran las menciones condicionales al spike S04, `ZardMapRenderer`, `shared/components/map/` y `provideZardMap` en los documentos vivos (`hexagonal-architecture.md`, `architecture-overview.md`, `ADR-016`, guía y prompt S04). Se mantienen `maplibre-gl` y `ng-mapcn` como prohibición preventiva en `DR-02` y `DR-11`. |
| **m2** (guía §6 y §9) | **ACEPTADO** | Se sincronizan §6 (`ADR-001..020`) y §9 (checklist S00) en `Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md`. |
| **m3** (`ADR-002` y `03-zard-component-matrix.md`) | **MATIZADO** | Se actualiza `ADR-002` l. 9 a **Angular 22 (`D-09`)**. No se edita `03-zard-component-matrix.md` para preservar la trazabilidad histórica del análisis de entrada. |
| **m4** (`00-repository-assessment.md`) | **RECHAZADO (sin acción)** | Instantánea histórica ya aclarada en §13 del propio informe. |
| **Mejoras #1, #2, #6** | **ACEPTADO** | Preparadas en `planning/borradores/S00-feedback-second-review/` para validación y promoción a `docs/`. |
| **Mejora #3** (`zard-cli` + Angular 22 + CSP) | **ACEPTADO (diferido a S01)** | Se ejecutará en el primer PR de S01 (`TV1-009` / `TV1-010`) y quedará fijada en el ADR de versiones de S01. |
| **Mejora #4** (`casos-financieros-S00.json` en tests) | **MATIZADO (diferido S01 / S04–S06)** | En **S01** (`TV1-014`): validación de esquema + suma `0.00` en CI; en **S04–S06**: tests unitarios de dominio contra las implementaciones reales. |
| **Mejora #5** (mini-ronda PO en S02) | **ACEPTADO (diferido a S02; matiz `F-Q7`)** | Requiere aprobación del PO al inicio de S02 (`T-Q11`, `F-Q9`, `breadcrumb`; `F-Q7` limitado a copy en V1). |
