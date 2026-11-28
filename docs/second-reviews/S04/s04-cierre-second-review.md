# Segunda opinión de cierre de S04 · Traveler by Serbaros (PR #41 a #43)

- **Fecha:** 2026-11-28
- **Coordinación y roles ejecutados (modo solo lectura):** `repository-auditor`, `technical-analyst`, `solution-architect`, `functional-analyst`, `qa-engineer`, `second-reviewer`
- **Clon auditado:** rama `main` en `cba58a9` (`cba58a95a47a8d3ad5c29cf755381ed03a831377`, `Merge #43: S04 cierre: bitácora del viaje (RN-10, D-21)`), limpio y con hooks `.githooks` activos.

---

## 1. Alcance: commits, PR y archivos revisados

Rango auditado en `main`: `6702920..cba58a9` (**75 archivos**, `+2491 / -174` líneas).

- **PR #41 (`087c780`, commits `545eb58` y `e77f509`):**
  - `M01` «Limpiar todo el mapa»: `trip-plan.ts:496-513`, `toggle-country.use-case.ts:32-51`, `planner.page.{ts,html}`, `planner.store.ts:321-327`, `toggle-country.use-case.spec.ts:114-148`, `planner.page.spec.ts`, `e2e/planner.spec.ts:605-619`.
  - `P14` centrar al tocar un pin e icono del medio en la insignia: `world-map-renderer.ts`, `d3-world-map-renderer.ts:236-271,361-389,473-501`, `transport-glyphs.ts`, `transport-glyphs.spec.ts`, `map-stops.ts:36-38`, `world-map.component.{ts,css,spec.ts}`, `world-map-renderer.contract.ts:305-335`, `e2e/planner.spec.ts:587-604`.
  - `D-39` aviso en Presupuesto: `budget.page.html:175-177`, `e2e/budget.spec.ts`.
  - Documentación: `docs/agent-work/S04-decisiones-po.md` (`D-38` a `D-41`), `docs/second-reviews/S04/s04-resolucion.md`, `parity-matrix.md`, `hexagonal-architecture.md`.
- **PR #42 (`5c752c6`, commits `7195c13` y `f894f5b`):**
  - `P08`, `RN-08`, `RN-09` Resumen del Planificador: `shared/kernel/domain/date-range.ts:36-53`, `trip-readiness.ts`, `trip-readiness.spec.ts`, `plan-trip-reader.ts:14-24,42`, `trips-plan-trip-reader.ts:43-56`, `trip-readiness.query.ts`, `trip-readiness.query.spec.ts`, `summary/summary.page.{ts,html,spec.ts}`, `planning.routes.ts:15-18`, `planner-layout.component.ts:35-41`, `e2e/summary.spec.ts`.
- **PR #43 (`cba58a9`, commits `21a225c` y `15b639a`):**
  - `RN-10` y `D-21` Bitácora del viaje: `shared/kernel/domain/activity.ts`, `activity.spec.ts`, `shared/kernel/application/activity-log.ts`, `shared/kernel/testing/recording-activity-log.ts`, `shared/infrastructure/db/{activity-tables.ts,traveler-db.ts,dexie-activity-log.ts,dexie-trip-scoped-data-eraser.ts}`, `shared-infrastructure.providers.ts:37`, `dexie-activity-log.spec.ts`, `dexie-trip-scoped-data-eraser.spec.ts`, `traveler-db.spec.ts`.
  - `trips`: `trip-editor.ts`, `activity-notes.ts`, `trip-activity.use-cases.ts`, `trip-activity.use-cases.spec.ts`, `update-trip-definition.use-case.ts`, `{member,origin,group}.use-cases.ts`, `public-api.ts`, `trips.providers.ts`.
  - `planning`: `plan-editor.ts`, `activity-notes.ts`, `activity-notes.spec.ts`, `summary-activity.use-cases.ts`, `plan-trip-reader.ts:26-32,43-46`, `trips-plan-trip-reader.ts:58-64`, `{budget,route,route-stop}.use-cases.ts`, `convert-stop-to-origin.use-case.ts`, `toggle-country.use-case.ts`, `summary.page.{ts,html,spec.ts}`, `e2e/summary.spec.ts:55-73`.
  - `data-portability`: `dexie-trip-data-gateway.ts:73-100`, `data-portability.integration.spec.ts:71-98`.
  - Documentación: `parity-matrix.md`, `hexagonal-architecture.md`, `domain-model.md`, `ADR-023-presupuesto-bundle-inicial.md:83-85`.

---

## 2. Checklist de funcionalidades del cierre y DoD de S04

### 2.1 Funcionalidades del cierre (`#41`–`#43`)

| Ítem | Estado | Evidencia verificada |
|---|---|---|
| `M01` · «Limpiar todo el mapa» | **Verificado con observación** | `clearMap` (`trip-plan.ts:507-513`) desmarca `paintedCountries` y vacía solo `editingRoute(plan).stops`, conservando otras rutas, estilo, presupuesto, orígenes e integrantes; confirmado por `tr-confirm-dialog` (`D-21`) en `planner.page.html:64-88`, anotado en bitácora y probado en `toggle-country.use-case.spec.ts:114-148`, `planner.page.spec.ts` y `e2e/planner.spec.ts:605-619`. *Observación menor:* el legacy (`l. 11721`) no abre diálogo si el mapa ya está vacío (`[m2]`). |
| `P14` · Centrar pin e icono del medio | **Verificado con observación** | `D3WorldMapRenderer.focusOn` (`d3-world-map-renderer.ts:236-271`) gira el globo o acerca a `×5,5` en planas al hacer clic en `[data-stop]` sin propagar al país; `TRANSPORT_GLYPHS` (`transport-glyphs.ts:18-63`) extrae solo geometría SVG de `@ng-icons/lucide` sin `innerHTML`. Validado en `world-map-renderer.contract.ts:305-335`, `transport-glyphs.spec.ts` y `e2e/planner.spec.ts:587-604`. *Observación menor:* `.tr-map-stop` mantiene `cursor: default` (`[m2]`). |
| `D-39` · Aviso en Presupuesto | **Verificado** | `budget.page.html:175-177` muestra explícitamente «Inicio y Mis viajes estiman con la ruta de agenda y en euros; aquí ves la ruta en edición.» y `e2e/budget.spec.ts` lo verifica. |
| `P08` · Resumen del Planificador | **Verificado con observación** | Subpestaña `resumen` en `planning.routes.ts:15-18` y `planner-layout.component.ts:36`; muestra estado temporal, preparación `0/3`, definición (`Fechas`, `Grupo`, `Moneda`, `Meta`), «Configurar» hacia el modal `editar-viaje/:tripId` e historial. Todo sobre `agendaRoute(plan)` (`C2`, `trip-readiness.query.ts:47`). Probado en `summary.page.spec.ts` y `e2e/summary.spec.ts`. *Observación menor:* enlaces `<a z-button>` con `role="button"` (`[m2]`). |
| `RN-08` · Estado temporal | **Verificado** | `tripTimeStatus` (`date-range.ts:48-53`) y `timeLabel` (`summary.page.ts:30-41`) cubren `Fechas por definir`, `Falta 1 día` / `Faltan N días`, `Viaje en curso` y `Viaje finalizado` (paridad con `l. 7748-7766`, mejorando singular «Falta 1 día»). |
| `RN-09` · Preparación `0/3` | **Verificado** | `tripReadiness` (`trip-readiness.ts:24-29`) evalúa `stops >= 2`, `perPerson > 0` y `confirmed > 0` sobre `agendaRoute(plan)`; texto explicativo indica que es orientativa y mira la ruta de agenda (`summary.page.html:72-75`). |
| `RN-10` · Bitácora del viaje | **Parcial / Con hallazgos** | `ActivityLog` + `DexieActivityLog` (tabla `activity` en `TravelerDb` v4), tope `50` entradas por viaje, citas por `{{m:uuid}}` resueltas al leer (`ADR-007`), grupos sin nombre, escritura *best-effort* en `PlanEditor`/`TripEditor`/`UpdateTripDefinition`, historial legacy leído sin reescribir y borrado en cascada en `DexieTripScopedDataEraser`. **Gaps:** bug `0 integrantes` en fusión de grupos (`[m1]`) y resurrección del historial borrado tras exportar/restaurar (`[M3]`). |
| `D-21` · Confirmar «Borrar historial» | **Verificado** | `summary.page.html:143-149` confirma con `tr-confirm-dialog` antes de ejecutar `ClearSummaryActivity` → `DexieActivityLog.clear`; probado en `summary.page.spec.ts:109-128` y `e2e/summary.spec.ts:68-73`. |

### 2.2 Definition of Done (DoD) de S04

| Criterio DoD (`Traveler_Guia_Consolidada` / `Traveler_Prompts_Agentes`) | Estado | Evidencia verificada |
|---|---|---|
| El mapa se desmonta limpio (sin fugas) | **Verificado** | `WorldMapComponent.teardown` + `D3WorldMapRenderer.destroy()` validados por `world-map-renderer.contract.ts:344-363` y `e2e/planner.spec.ts:153-170,523-564` (`S10`, 20 ciclos con heap ≤ 5 % y sin crecimiento de nodos SVG ni listeners). |
| Rutas y selección consistentes (`C2`, máx. 3 rutas) | **Verificado con observación** | `GetTripReadinessQuery` usa `agendaRoute(plan)` (`C2`); `ClearMap` actúa solo sobre `editingRoute(plan)`. **Observación:** en `BudgetStore` existe carrera al alternar moneda y estilo rápido (`[M2]`) y en `PlannerPage`/`PlannerStore.open()` existe reejecución al cargar el atlas (`[M1]`). |
| El presupuesto coincide con los fixtures | **Verificado** | `npm run check:cases` (18 casos, 17 `net` = 0.00) y `npm run test:ci` (`budget-fixtures.spec.ts` `PRE-01..04` y `PER-01`) pasan en `cba58a9`. |
| Atribución OSM visible (Nominatim tras puerto) | **Verificado** | Confirmado en `route-stops.component.html:74-77,145-156` (pendiente diferido a S07 en `D-41`: caché IDB, `/config/features.json` y estado de error según `s04-resolucion.md`). |
| Verificación arquitectónica completa y CI en verde | **Verificado** | `format:check`, `lint`, `typecheck`, `arch` (`546` módulos, `2634` deps, 0 infracciones), `arch:selftest` (`66` infracciones en `29` reglas), `test:ci` (`79` archivos / `583` tests), `build` y CI de `main` en verde. |

---

## 3. Consistencia entre documentos y guardarraíles

### 3.1 Consistencia documental
- **`parity-matrix.md`:** `P08` (`:25`), `P13` (`:30`), `P14` (`:31`), `M01` (`:53`), `RN-08–09` (`:77`) y `RN-10` (`:78`) reflejan con precisión lo implementado y las decisiones `D-38`, `D-39` y `D-41`. Único rezago menor detectado: `RN-65` (`:108`) sigue en `Parcial (se aplaza al inicio de S04)` aunque `LinkedMemberRenamer` ya está implementado y probado (`rename-traveler.integration.spec.ts` pasa en `test:ci`).
- **`ADR-023-presupuesto-bundle-inicial.md`:** líneas `:83-85` documentan inicial **`515,66 kB` raw / `128,77 kB` transferidos**, `summary-page` **`9,57 kB` (`3,58 kB`)** y `planner-page` **`171,64 kB` (`48,00 kB`)**. **Comprobado de forma independiente con `npm run build`:** coinciden al centésimo de kB (`515.66 kB / 128.77 kB`, `9.57 kB / 3.58 kB`, `171.64 kB / 48.00 kB`), bien por debajo del umbral `650 kB / 850 kB` y `≤ 180 kB` transferidos.
- **`hexagonal-architecture.md`:** §3 (`:62-63`), §4 (`:92-93,126`) y §7 (`:157`) recogen `ClearMap`, `GetTripReadinessQuery`, `ClearTripActivity`/`GetTripActivityQuery`, `ActivityLog`/`DexieActivityLog`, `PlanTripReader` y la tabla `activity` (v4).
- **`domain-model.md`:** §2 (`:57`), §5 (`:169`) y §7 (`:193`) reflejan `ActivityEntry`, que la bitácora no es un evento de dominio y la correspondencia de `history[]`.
- **Justificación de `ActivityLog` en `shared/kernel`:** **Justificado.** Múltiples contextos (`trips` y `planning` hoy; `bookings`, `agenda` y `finance` en S05–S06) escriben en la misma bitácora por viaje, mientras `data-portability` exporta `recorded()` y `DeleteTrip` borra vía `TripScopedDataEraser`. Mantener el puerto en `shared/kernel/application` y el adaptador en `shared/infrastructure/db` evita ciclos y múltiples ACLs de escritura hacia `trips`, conservando además la resolución de `{{m:uuid}}` dentro de `trips` (`GetTripActivityQuery`) consumida por `planning` a través del ACL `PlanTripReader`.

### 3.2 Guardarraíles verificados (hechos)
- **HEAD en `main`:** `cba58a95a47a8d3ad5c29cf755381ed03a831377` (`Merge #43`).
- **Árbol y hooks:** `git status` limpio; `git config core.hooksPath` = `.githooks`.
- **`legacy/index.html` intacto:** `Get-FileHash legacy/index.html -Algorithm SHA256` = `5279957D444F335B423BAEF5505614F165C748113024BBB80C02FAF40B228001`, idéntico a `legacy/SHA256SUMS`.
- **CI en GitHub Actions (`gh run list --branch main --limit 3`):** runs `#43` (`46139259282`), `#42` (`46138746021`) y `#41` (`46137077501`) en estado `completed / success`.
- **Privacidad (`ADR-007`):** `DexieActivityLog` guarda `{{m:uuid}}` (`memberRef`), sin nombres ni datos personales de integrantes ni nombres de grupos (`trip-activity.use-cases.spec.ts:47-59`). En `ConvertStopToOrigin` dentro de `this.tx.run(...)`, la transacción anidada de `DexieActivityLog.record` reutiliza la transacción global (`db.tables`), por lo que un rollback posterior revierte también la entrada de bitácora.

---

## 4. Hallazgos por severidad

### Bloqueantes
Ninguno en compilación, arquitectura, tests unitarios/integración ni en la suite determinista de lógica de negocio (`583/583`). No obstante, las carreras **`[M1]`** y **`[M2]`** provocan fallos intermitentes reales en E2E en paralelo y deben resolverse antes o al abrir S05.

### Mayores

1. **[M1] Reejecución accidental de `PlannerStore.open()` al cargarse el atlas (`/atlas/countries-110m.json`), borrando avisos y resultados de búsqueda en curso.**
   - **Dónde:** `app/src/app/features/planning/presentation/planner.page.ts:53-56` y `app/src/app/features/planning/presentation/planner.store.ts:218-223,557-558`.
   - **Escenario concreto de fallo (verificado con trazas Playwright):** `PlannerPage` llama a `this.store.open(id)` dentro de `effect()`. `open()` invoca de forma síncrona `void this.loadCountries()`, cuyo primer enunciado lee la señal `if (this.countries().length) return;` antes del `await this.loadAtlas()`. Angular registra `this.countries()` como dependencia del `effect`. Si el usuario empieza a interactuar antes de que llegue `/atlas/countries-110m.json`, al resolverse `this.countries.set(...)` el `effect` se dispara por segunda vez y llama de nuevo a `open(tripId)`:
     - borra `this.announcement.set('')` justo después de añadir una parada (**reproducido en pasada 1 de E2E**: `[escritorio] e2e/planner.spec.ts:566` falló en línea `584` con `Madrid` ya pintada y listada en pantalla pero `planner-status` vacío `"  "`; traza conservada en `planner-566-trace.zip`);
     - borra `this.search.set(NO_SEARCH)` mientras el texto sigue en el campo (**reproducido en `--repeat-each=10`**: `[movil] e2e/budget.spec.ts:26` falló en línea `45` con `element was detached from the DOM, retrying` sobre el botón de `Valencia`).
   - **Propuesta:** en `PlannerPage` envolver `this.store.open(...)` en `untracked(() => void this.store.open(id as TripId))` (de `@angular/core`), y en `PlannerStore` proteger `loadCountries()` con una promesa/bandera interna sin leer la señal `this.countries()` dentro del arranque.

2. **[M2] `BudgetStore` captura `this.plan()` fuera de la cola secuencial y sobrescribe cambios rápidos de moneda/estilo.**
   - **Dónde:** `app/src/app/features/planning/presentation/budget/budget.store.ts:95-116`.
   - **Escenario concreto de fallo (verificado con traza Playwright):** `setTier` lee `const currency = this.plan()?.budget.displayCurrency ?? 'EUR'` y `setCurrency` lee `const tier = this.plan()?.budget.tier ?? 'mid'` *antes* de entrar en `this.queue.then(...)`. Al cambiar de moneda (`EUR`) y pulsar enseguida un estilo (`Estándar`), `setTier` captura el valor previo (`USD`) antes de que termine el guardado de `setCurrency` en IndexedDB y lo sobrescribe al ejecutarse a continuación. **Reproducido en `--repeat-each=10`:** `[escritorio] e2e/budget.spec.ts:26` falló en línea `83` (`Expected: "€556,00", Received: "$600,48"` tras mostrar brevemente `€1021,00`; traza conservada en `budget-26-escritorio-trace.zip`).
   - **Propuesta:** leer `this.plan()` *dentro* del callback de `this.run(...)` (o añadir comandos `SetBudgetTier` / `SetBudgetCurrency` o un parámetro de parche en `SetBudgetSettings`) para que cada operación vea el plan ya confirmado por la anterior.

3. **[M3] «Borrar historial» resurge tras exportar un respaldo y restaurarlo.**
   - **Dónde:** `app/src/app/shared/infrastructure/db/dexie-activity-log.ts:76-89`, `app/src/app/features/data-portability/infrastructure/dexie/dexie-trip-data-gateway.ts:90-100` y `app/src/app/shared/infrastructure/db/dexie-trip-scoped-data-eraser.ts:19`.
   - **Escenario concreto de fallo:** cuando un viaje tiene historial importado del legacy en `legacyPayloads` y el usuario pulsa «Borrar historial», `DexieActivityLog.clear(tripId)` borra `db.activity` y guarda `activity-cleared:${tripId}` en `db.meta` para ocultar lo importado sin mutar `legacyPayloads`. Sin embargo, `DexieTripDataGateway.withRecordedActivity()` no consulta `activity-cleared:${tripId}` al exportar (`exportAll()`), por lo que el JSON del respaldo sigue incluyendo todas las entradas ocultadas. Al restaurar ese respaldo (`replaceAll: true`), `DexieTripScopedDataEraser` borra `activity-cleared:${tripId}` y `ApplyImport` vuelve a escribir `trip.history` en `legacyPayloads`, haciendo reaparecer el historial borrado.
   - **Propuesta:** en `DexieTripDataGateway.exportAll()` / `withRecordedActivity()`, filtrar `trip.history` respecto a `activity-cleared:${tripId}` (o exponer `ActivityLog.list` / `clearedAt` en el puerto) antes de construir el respaldo, y añadir caso de regresión en `data-portability.integration.spec.ts`.

### Menores

1. **[m1] `SaveGroup` registra `(0 integrantes)` en la bitácora cuando fusiona dos grupos con las mismas personas (`RN-19`).**
   - **Dónde:** `app/src/app/features/trips/application/group.use-cases.ts:28-44`, `app/src/app/features/trips/application/activity-notes.ts:36-38` y `app/src/app/features/trips/domain/trip.ts:476-482`.
   - **Escenario:** cuando `saveGroup` detecta un grupo gemelo (`twin`), devuelve `groupId: twin.id` y elimina o no inserta `input.id`. `SaveGroup` ignora `saved.value.groupId` y pasa el `id` original a `TRIP_ACTIVITY.groupSaved(after, id, ...)`; `after.groups.find((g) => g.id === groupId)` devuelve `undefined` y la bitácora anota `Grupo creado (0 integrantes)` o `Grupo actualizado (0 integrantes)`.
   - **Propuesta:** guardar `resultGroupId = saved.value.groupId` en la función de edición y pasarlo a `TRIP_ACTIVITY.groupSaved(after, resultGroupId, input.groupId === null && !merged)`.

2. **[m2] Detalles menores de paridad, UX y accesibilidad en `M01`, `P14`, `P08` y `DexieActivityLog`.**
   - **Dónde y detalle:**
     - `app/src/app/features/planning/presentation/planner.page.html:64-88` y `toggle-country.use-case.ts:36-51`: a diferencia del legacy (`l. 11721`), «Limpiar todo el mapa» abre la confirmación y crea un `TripPlan` vacío + entrada de bitácora incluso si no hay países pintados ni paradas.
     - `app/src/app/features/planning/presentation/map/world-map.component.css:103-105` y `d3-world-map-renderer.ts:281`: `.tr-map-stop` conserva `cursor: default` pese a ser clicable para centrar (`P14`), y `destroy()` limpia `pointerenter pointermove pointerleave` en `stopsLayer` omitiendo `click` explícitamente (mitigado porque luego remueve el `<g>`).
     - `app/src/app/features/planning/presentation/summary/summary.page.html:61-68` y `shared/components/button/button.component.ts:49-50,126-134`: `<a z-button ... [routerLink]="...">` recibe `role="button"` y `tabindex="0"` desde `ZardButtonComponent` (porque su padre es `<li>`, no `<a>`/`<button>`), anunciándose como botón en lector de pantalla aunque es un enlace y no se activa con la barra espaciadora. Además, `SummaryPage.constructor()` (`summary.page.ts:178-189`) dispara `load(id)` dos veces al entrar (`effect` + primer `NavigationEnd`).
     - `app/src/app/shared/infrastructure/db/dexie-activity-log.ts:53-69`: `recorded()` ordena por `[tripId+at]`, por lo que dos entradas creadas dentro del mismo milisegundo desempatan por UUID aleatorio en lugar de orden de inserción.
     - `docs/functional-specification/parity-matrix.md:108`: `RN-65` sigue marcado como «Parcial (se aplaza al inicio de S04)» pese a estar resuelto (`LinkedMemberRenamer`).

---

## 5. Mejoras de segunda opinión priorizadas

| # | Qué y por qué | Esfuerzo / Impacto | Cuándo | Requiere PO / ADR |
|---|---|---|---|---|
| 1 | Corregir `[M1]` (`untracked` en `PlannerPage` y guard en `loadCountries`) y `[M2]` (leer `this.plan()` dentro de `this.queue` en `BudgetStore`). Eliminan dos carreras reales de UI y la intermitencia E2E observada. | Muy bajo (~20 min) / **Alto** | **Ahora** (antes de arrancar S05) | No |
| 2 | Filtrar `trip.history` respecto a `activity-cleared:<tripId>` al exportar en `DexieTripDataGateway` (`[M3]`) y pasar `saved.value.groupId` en `SaveGroup` (`[m1]`). | Bajo (~30 min) / **Medio-Alto** | **Ahora** o primer PR de S05 | No |
| 3 | Valorar un wrapper o clase utilitaria de enlace con aspecto de botón (sin `role="button"` en `<a>`) para los CTA de `SummaryPage` y otras rutas (`[m2]`), evitando modificar `shared/components/button` de Zard directamente. | Bajo / **Medio** (a11y) | S05 | No |
| 4 | Evaluar desempate determinista en `DexieActivityLog` (p. ej. secuencia o timestamp monotónico) cuando dos comandos de una misma transacción (como `ConvertStopToOrigin` + otro) escriben en el mismo ms (`[m2]`), y revisar en S05–S06 si `trip.history` importado puede contener nombres legacy cuando se exporta sin PII (`includePersonalData: false`). | Bajo / **Bajo-Medio** | S05–S06 | No (para orden); **Sí (PO)** si se quisiera omitir `history` legacy al excluir PII |
| 5 | Actualizar `parity-matrix.md:108` (`RN-65`) y aplicar los detalles menores de `M01` (estado ya limpio) y `cursor: pointer` en `.tr-map-stop`. | Muy bajo (~10 min) / **Bajo** | S05 | No |

*(Nota: se mantienen fuera de hallazgos los temas ya decididos o aplazados en `D-40`, `D-41` y S05–S06.)*

---

## 6. Veredicto para empezar S05

- **Veredicto:** **LISTO CON OBSERVACIONES** para cerrar S04 y arrancar S05.
- **Justificación:** La arquitectura hexagonal (`546` módulos / `2634` dependencias, `0` infracciones, `66` reglas probadas en `arch:selftest`), el modelo de dominio, la privacidad (`ADR-007`), la paridad de `M01`/`P14`/`D-39`/`P08`/`RN-08`/`RN-09`/`RN-10`/`D-21`, la suite unitaria/integración (`79` archivos / `583` tests), el build (`515,66 kB` raw / `128,77 kB` transferidos) y el CI de `main` están sólidos y verificados. Se recomienda corregir **`[M1]`** y **`[M2]`** (y atender **`[M3]`** y **`[m1]`**) en un parche breve de cierre o como primer PR antes de entrar en la lógica de Reservas/Agenda de S05, para eliminar los fallos intermitentes de E2E en paralelo.

---

## 7. Registro de comandos ejecutados y cobertura revisada

### 7.1 Comandos ejecutados en el clon de Gemini

| Paso / Entorno | Comando | Resultado real observado |
|---|---|---|
| Git / Hooks | `git config core.hooksPath .githooks; git checkout main; git rev-parse HEAD; git status` | Exit 0 · HEAD `cba58a95a47a8d3ad5c29cf755381ed03a831377` (`Merge #43`), árbol limpio, hooks `.githooks` |
| Guardarraíl legacy | `Get-FileHash legacy/index.html -Algorithm SHA256; Get-Content legacy/SHA256SUMS` *(PowerShell; `sha256sum` no existe como cmdlet)* | Exit 0 · `5279957D444F335B423BAEF5505614F165C748113024BBB80C02FAF40B228001` coincide con `legacy/SHA256SUMS` |
| CI de `main` *(unsandboxed)* | `gh run list --branch main --limit 3` | Exit 0 · `#43` (`46139259282`), `#42` (`46138746021`), `#41` (`46137077501`): todos `completed success` |
| Instalación en `app/` | `npm ci` *(2.º intento en sandbox tras EPERM transitorio en `mkdir`)* | Exit 0 · `added 497 packages in 1m` |
| Formato, lint, tipos, arch, casos | `npm run format:check && npm run lint && npm run typecheck && npm run arch && npm run check:cases` | Exit 0 · Prettier OK; ESLint OK; `tsc` (app/spec/e2e) OK; `depcruise` 546 módulos / 2634 deps sin violaciones; 18 casos S00 válidos (17 `net` = 0.00) |
| Autoprueba arquitectura | `npm run arch:selftest` | Exit 0 · `66 infracciones sembradas detectadas (29 reglas) y ningún falso positivo` |
| Tests unitarios e integración | `npm run test:ci` | Exit 0 (`21.66s`) · `Test Files 79 passed (79)`, `Tests 583 passed (583)` |
| Build producción | `npm run build` | Exit 0 (`11.284s`) · Inicial `515.66 kB` (`128.77 kB` transf.); `planner-page` `171.64 kB` (`48.00 kB`); `summary-page` `9.57 kB` (`3.58 kB`) |
| E2E en paralelo · Pasada 1 *(unsandboxed, `E2E_PORT=4311`)* | `npm run e2e` (8 workers) | Exit 1 (`1.3m`) · `69 passed, 4 skipped, 1 failed`: `[escritorio] e2e/planner.spec.ts:566` falló en línea `584` (`planner-status` `"  "`, ver `[M1]`). Traza guardada en `brain/.../planner-566-trace.zip` |
| E2E en paralelo · Pasada 2 | `npm run e2e` (8 workers) | Exit 0 (`1.4m`) · `70 passed, 4 skipped` |
| E2E en paralelo · Pasada 3 | `npm run e2e` (8 workers) | Exit 0 (`1.3m`) · `70 passed, 4 skipped` |
| Reproducción `budget.spec.ts:26` | `npx playwright test e2e/budget.spec.ts -g "presupuesto por persona" --repeat-each=10` (8 workers) | Exit 1 (`46.0s`) · `18 passed, 2 failed`: `[escritorio]` línea `83` (`$600,48` vs `€556,00`, ver `[M2]`) y `[movil]` línea `45` (`element was detached from the DOM`, ver `[M1]`). Trazas guardadas en `brain/.../budget-26-escritorio-trace.zip` y `budget-26-movil-trace.zip` |

### 7.2 Revisión de cobertura solicitada (`qa-engineer`)

- **`ClearMap`:** cubierto en dominio/caso de uso (`toggle-country.use-case.spec.ts:114-148`, verifica que vacía países y solo la ruta en edición), componente (`planner.page.spec.ts`, confirmación `D-21`) y E2E (`e2e/planner.spec.ts:605-619`, cancelar + confirmar + recarga).
- **`focusOn`:** cubierto en contrato de adaptador (`world-map-renderer.contract.ts:305-323`, planas a `×5,5` sin propagar al país y rotación en globo) y E2E (`e2e/planner.spec.ts:593-604`).
- **`transport-glyphs`:** cubierto en `transport-glyphs.spec.ts` (todos los `TRANSPORT_MODES` y saneado de atributos) y contrato (`world-map-renderer.contract.ts:325-335`) + E2E (`e2e/planner.spec.ts:587-591`).
- **`tripReadiness` y `GetTripReadinessQuery`:** cubiertos en `trip-readiness.spec.ts` (`0/3`..`3/3`) y `trip-readiness.query.spec.ts` (ruta de agenda, sin plan, viaje inexistente).
- **`SummaryPage`:** cubierto en `summary.page.spec.ts` (cuenta regresiva, preparación `0/3`, enlaces, definición, orden/categorías de bitácora, diálogo «Borrar historial» `D-21`, viaje inexistente y `timeLabel`) y `e2e/summary.spec.ts` (flujo completo desktop y móvil con recarga).
- **`DexieActivityLog`:** cubierto en `dexie-activity-log.spec.ts` (orden descendente y aislamiento por viaje, recorte a 50 en `record()`, lectura de `legacyPayloads` sin reescritura y categorías desconocidas → `trip`, `clear()` sin tocar `legacyPayloads` y ocultación posterior). *Faltante:* prueba con entradas importadas posteriores o iguales a `cleared` y orden con mismo timestamp.
- **Borrado del viaje y `data-portability`:** cubierto en `dexie-trip-scoped-data-eraser.spec.ts:39-53` (borra `activity` y `activity-cleared:<tripId>`, rollback incluido) y `data-portability.integration.spec.ts:71-98` (exporta `recorded` + importado hasta 50 y restaura). *Faltante detectado en `[M3]`*: falta prueba de `clear()` → `exportAll()` → `apply(replaceAll)`.
