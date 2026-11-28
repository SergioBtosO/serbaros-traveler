# S04: resolución de la segunda opinión de cierre (PR #41 a #43)

> **Coordinación:** Tech Lead (Claude Code). El 28-nov-2026 el PO aprobó aplicar los hallazgos en varias sesiones, con los agentes adecuados a cada punto, y unirlas en un único PR.
> **Documento evaluado:** `s04-cierre-second-review.md`, elaborado por Gemini CLI con el rol `second-reviewer` sobre `main` en `cba58a9`. Veredicto: **listo con observaciones**, sin bloqueantes.
> **Alcance:** cierre de S04 (`M01`, `P14`, `D-39`, `P08`, `RN-08`, `RN-09`, `RN-10`, `D-21`).

## 1. Verificación independiente

Antes de resolver, el coordinador comprobó cada hallazgo en el código:

- **M1, confirmado:** `planner.page.ts:53-56` llamaba a `store.open()` dentro de un `effect`. `open()` llamaba de forma síncrona a `loadCountries()`, que lee la señal `countries` (`planner.store.ts:558`), así que el efecto dependía de ella y volvía a abrir el plan al llegar el atlas. Eso borraba el aviso y la búsqueda en curso. Explica también el fallo intermitente de `budget.spec.ts:26` que no se había reproducido antes (el botón «Valencia» se desprende del DOM al reiniciarse la búsqueda). `BudgetPage` tenía el mismo patrón.
- **M2, confirmado:** `budget.store.ts:95-109` leía la moneda (en `setTier`) y el estilo (en `setCurrency`) antes de entrar en la cola, así que dos cambios seguidos guardaban un valor ya superado.
- **M3, confirmado:** `withRecordedActivity` (`dexie-trip-data-gateway.ts:90-100`) exportaba el historial importado sin mirar la marca `activity-cleared:<tripId>`. Al restaurar el respaldo, reaparecía lo borrado.
- **m1, confirmado:** `group.use-cases.ts:43` pasaba a la bitácora el id pedido y no el del grupo gemelo que queda tras la fusión, así que anotaba «0 integrantes».
- **m2 (M01), confirmado:** el legacy (l. 11720) no abre la confirmación si el mapa ya está limpio: solo avisa «El mapa ya está limpio».
- **m2 (RN-65), confirmado:** la propagación está hecha desde `61f5643` (`TripsLinkedMemberRenamer`), pero la matriz seguía en «Parcial».
- **Punto de PII de §5.4, no aplica:** los nombres de integrantes no están en `PERSONAL_DATA_FIELDS`. Exportar sin datos personales quita documento, fecha de nacimiento, teléfono y correo, no el nombre. Por eso el historial legacy, que puede citar nombres, no expone nada que la exportación sin PII deba ocultar.

## 2. Resolución de los hallazgos

| ID | Resolución | Qué se hace | Dónde |
|---|---|---|---|
| **M1** | **ACEPTADO, aplicado** | `PlannerPage` y `BudgetPage` llaman a `open()` dentro de `untracked`. `PlannerStore` carga el atlas una sola vez con una promesa interna, sin leer la señal `countries`, y la vuelve a pedir si la carga falla, también cuando el cargador falla de forma síncrona. Tests: el plan se abre una vez al llegar el atlas y el reintento tras un fallo | `planner.page.ts`, `planner.store.ts`, `budget.page.ts`, `planner.page.spec.ts` |
| **M2** | **ACEPTADO, aplicado** | `setTier` y `setCurrency` leen el otro campo dentro de la cola, con el plan ya confirmado por la operación anterior. `setRate` sigue leyendo la moneda fuera de la cola a propósito: la tarifa se guarda en la moneda que el usuario veía al escribirla (D-13). Tests nuevos en `budget.store.spec.ts` | `budget.store.ts`, `budget.store.spec.ts` |
| **M3** | **ACEPTADO, aplicado** | `ActivityLog.clearedAt(tripId)` se añade al puerto. «Exportar respaldo» pide `exportAll({ activity: 'visible' })` y solo incluye el historial importado posterior a la marca, que es lo que muestra el Resumen. El respaldo de seguridad previo a importar sigue usando `'complete'`, el valor por defecto, para no perder nada. Test de regresión: borrar, exportar y restaurar no recupera lo borrado | `activity-log.ts`, `dexie-activity-log.ts`, `trip-data-gateway.ts`, `dexie-trip-data-gateway.ts`, `export-backup.use-case.ts` y sus specs |
| **m1** | **ACEPTADO, aplicado** | `SaveGroup` anota el grupo resultante (`saved.value.groupId`) y, si fusiona, «Grupo actualizado», aunque se pidiera uno nuevo | `group.use-cases.ts`, `trip-activity.use-cases.spec.ts` |
| **m2 · M01 con el mapa limpio** | **ACEPTADO, aplicado** | Sin países pintados ni paradas, «Limpiar todo el mapa» solo anuncia «El mapa ya está limpio», como el legacy: sin diálogo, sin guardado y sin entrada en la bitácora | `planner.page.ts`, `planner.page.html`, `planner.store.ts`, `planner.page.spec.ts`, `e2e/planner.spec.ts` |
| **m2 · cursor de los pines** | **ACEPTADO, aplicado** | `.tr-map-stop` usa `cursor: pointer`, porque tocar un pin centra el mapa. No se cambia `destroy()`: el `<g>` se elimina con sus listeners | `world-map.component.css` |
| **m2 · doble carga del Resumen** | **ACEPTADO, aplicado** | El Resumen carga una vez al entrar y recarga solo cuando se cierra el modal «Editar viaje» | `summary.page.ts`, `summary.page.spec.ts`, `e2e/summary.spec.ts` |
| **m2 · `<a z-button>` con `role="button"`** | **APLAZADO a S05** | Es un comportamiento de `ZardButtonComponent` que afecta a todos los enlaces con aspecto de botón, no solo al Resumen. Se resolverá con una solución común, sin editar el código de Zard a mano | S05 |
| **m2 · desempate en el mismo milisegundo** | **APLAZADO a S05–S06** | Hoy ningún flujo anota dos entradas en el mismo milisegundo cuyo orden importe. Se revisará cuando Reservas, Agenda y Finanzas escriban en la bitácora | S05–S06 |
| **m2 · RN-65 en la matriz** | **ACEPTADO, aplicado** | Pasa a «Hecho» | `parity-matrix.md` |
| **§5.4 · historial legacy sin PII** | **RECHAZADO** | No aplica (ver §1) | Sin cambio |

## 3. Evidencia de la corrección

Rama `chore/S04-sr-cierre`, que une `claude/s04-sr-cierre-planner-e73e6b`, `claude/s04-sr-cierre-budget-160488` y `claude/s04-sr-cierre-bitacora-6e890a`, sin archivos en común:

- `format:check`, `lint` (0 errores; 7 avisos de directivas `eslint-disable` sin uso, ya presentes en `main` y en archivos que este PR no toca), `typecheck`, `arch` (547 módulos y 2653 dependencias, sin infracciones), `arch:selftest` (66 infracciones sembradas en 29 reglas) y `check:cases` (18 casos, 17 `net` = 0,00): correctos;
- `test:ci`: 80 archivos y 597 tests en verde (14 nuevos);
- `build`: bundle inicial de 515,76 kB raw (128,85 kB transferidos), `planner-page` de 172,06 kB (48,15 kB), `budget-page` de 15,50 kB (5,08 kB) y `summary-page` de 9,68 kB (3,66 kB), dentro de los umbrales de ADR-023;
- E2E en paralelo, tres pasadas seguidas: 70 pasan y 4 se omiten a propósito en cada una, sin fallos (Gemini vio 1 fallo en la primera de sus tres);
- `budget.spec.ts` y `planner.spec.ts` con `--repeat-each=10` en paralelo: 240 pasan y 20 se omiten a propósito, sin fallos (Gemini vio 2 fallos de 20 solo en `budget.spec.ts:26`).
