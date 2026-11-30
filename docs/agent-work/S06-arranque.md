# S06 · Arranque técnico (fase 1)

> Rama `chore/S06-arranque`, 30-nov-2026. Fija lo que comparten las tres sesiones de la fase 2 (finance-saldos, finance-fondo y reporting) para que trabajen en paralelo sin tocar los mismos archivos. **No implementa reglas de negocio.**
> Decisiones del PO: `S06-decisiones-po.md` (ronda 9, D-48 a D-51). Contratos: `docs/architecture/hexagonal-architecture.md` §5.2. Comportamiento legacy de Balance, fondo e informes: traspaso del `functional-analyst` (`s06-legacy-finanzas-informes.md` en la carpeta de notas de las sesiones; resumen en §6 de este documento).
> En paralelo trabaja la sesión «S06 deudas de datos de S05» (`features/data-portability/**`, `features/trips/**`, `features/agenda/**/photo-errors*` y un archivo nuevo de errores de archivos en `shared/kernel`). Este arranque **no** toca esos archivos.

## 1. Qué queda fijado

| Pieza | Archivos (en `app/src/app/`) |
|---|---|
| Dexie v6 | `shared/infrastructure/db/finance-tables.ts` (nuevo: `payments`, `commonFunds`, `tripExchangeRates`), `traveler-db.ts` (versión 6), `shared-infrastructure.providers.ts` (`FinanceDbTables`). Test de upgrade v5 → v6 sin pérdida en `traveler-db.spec.ts`. `dexie-trip-scoped-data-eraser.ts` borra las tres tablas con el viaje |
| Tasas por viaje (D-48) | `shared/kernel/application/exchange-rate-provider.ts` (puerto), `shared/kernel/domain/exchange-rates.ts` (`AppliedExchangeRate`), `shared/infrastructure/fixed-exchange-rate-provider.ts` (adaptador provisional: siempre `legacy-2026-11`) |
| Formato de importes (D-50) | `shared/kernel/domain/money-format.ts` (`formatAmount`), `shared/kernel/domain/amount-format.spec.ts` |
| ACL `BookingItem → Expense` (C3) | bookings: `application/trip-expenses.query.ts` (`ListTripExpensesQuery` y su implementación real) con spec, `public-api.ts`, `bookings.providers.ts`. finance: `domain/expense.ts`, `application/expense-source.ts`, `infrastructure/acl/bookings-expense-source.ts` |
| Payload legacy de finanzas (B1) | `features/finance/application/legacy-finance-payload-reader.ts`, `infrastructure/acl/pending-payload-finance-reader.ts` (pagos, fondo y subgrupos, solo lectura) |
| Feature finance | `features/finance/**`: `domain/` (vocabulario y `Expense`), contratos públicos (`application/trip-finance.contracts.ts`) y del fondo (`application/fund-contracts.ts`), stubs en `infrastructure/null/`, página Balance vacía, `finance.providers.ts`, `finance-fund.providers.ts`, `finance.routes.ts`, `public-api.ts` |
| Informes (TV1-037) | `features/reporting/application/trip-report-model.ts`, `report-ports.ts`, `get-trip-report.query.ts` (+ spec), `infrastructure/null/null-report-adapters.ts` (+ spec), `presentation/trip-report-print.page.ts`, `reporting.routes.ts` (`REPORT_ROUTES`), `reporting.providers.ts` |
| Métricas con gasto real | `features/reporting/domain/dashboard-summary.ts` (`TripMetrics.actualSpentEurCents`), `infrastructure/trips-metrics-source.ts` (+ spec) sobre `GetFinanceSummariesQuery` |
| Shell y rutas | `core/shell/shell.routes.ts` (`provideFinanceFeature()`, `REPORT_ROUTES`), `core/trip-workspace/trip-workspace.routes.ts` (`balance` → `FINANCE_ROUTES`). Se borra `core/shell/placeholder-page.component.ts`, que ya no usaba nadie |
| Docs | `S06-decisiones-po.md`; `architecture-overview.md` (F-Q13, F-Q14, C4); ADR-018 (D-48, D-50); `hexagonal-architecture.md` §5.2 y §8.5; `parity-matrix.md` (P04, P25, P27, P28, RN-04, RN-56, D1c-7 y la sección de informes y D-48 a D-51) |

### Decisiones de modelado del arranque

- **Tablas.** Solo las que guardan estado:
  - `payments`: raíz simple. Total o parcial es un campo, no otra tabla.
  - `commonFunds`: agregado por viaje, con los aportes dentro, porque el cierre, el sobrante y el déficit (D-15) tienen que ver un conjunto coherente.
  - `tripExchangeRates`: tasas propias del viaje (D-48).

  **No** van tablas para gastos (son `bookingItems`, C3), subgrupos (son `Trip.groups`), liquidaciones (son un cálculo) ni recibos (van a `files`, ADR-017).

- **Borrado con el viaje.** Lo hace `DexieTripScopedDataEraser`, como con los adjuntos. Así no hacía falta un `RemoveTripFinance` que conectar en trips, que es zona de la otra sesión. Copiar al duplicar sí necesita contrato (`CopyTripFinance`).
- **`ListTripExpensesQuery` es real, no un stub.** Solo reutiliza reglas que ya existen en bookings (`isActualExpense`, `resolveParticipants` y `headcount`). Así la fase 2 de finance no tiene que tocar bookings para leer gastos, y Reservas y Balance dan las mismas cifras.
- **Contratos internos del fondo** (`FundMemberReferences`, `CopyTripFund`). finance-saldos implementa los contratos públicos y les pide al fondo su parte. Así ninguna de las dos sesiones edita el archivo de la otra.
- **`TripAlertSource` no se amplía.** El legacy no avisa de pagos, aportes ni saldos.

## 2. Evidencia (ejecutada en `app/` el 30-nov-2026, sobre el árbol final)

| Comando | Resultado |
|---|---|
| `npm run format:check` | `All matched files use Prettier code style!` |
| `npm run lint` | `All files pass linting.` |
| `npm run typecheck` | Sin errores (app, spec y e2e) |
| `npm run arch` | `✔ no dependency violations found (743 modules, 3868 dependencies cruised)` |
| `npm run arch:selftest` | `66 infracciones sembradas detectadas (29 reglas) y ningún falso positivo` |
| `npm run check:cases` | `18 casos con esquema válido; 17 bloques "net" suman 0.00` |
| `npm run test:ci` | `Test Files 126 passed (126)`, `Tests 967 passed (967)` |
| `npm run build` | Exit 0. Inicial **532,03 kB** raw (132,36 kB transferidos), +0,28 kB sobre el cierre de S05 (531,75 kB): `FinanceDbTables` en la raíz. finance e informes van en el chunk diferido `shell-routes` (162,98 kB) y en sus páginas diferidas |
| `E2E_WORKERS=2 E2E_PORT=4386 npm run e2e` | `92 passed (2.6m)`, `4 skipped` (las mismas omisiones de antes) |

## 3. Riesgos

- **Stubs con apariencia de dato real.** Hasta que se fusione la fase 2, los stubs responden en neutro:
  - el gasto real del dashboard es 0;
  - `HasMemberFinanceReferencesQuery` responde «sin referencias»;
  - Balance está vacío.

  Antes no había finanzas, así que no se pierde nada. Los pagos y el fondo legacy siguen intactos en `legacyPayloads`.

- **trips sin conectar.** `MemberReferences` (D-16) y `TripDependents` (copia al duplicar) todavía no consultan finance: sus adaptadores están en `features/trips/**`, que es de la sesión de deudas. La conexión es la primera tarea de finance-saldos **cuando esa sesión se fusione**, y debe ir antes de que finance guarde pagos o aportes. Si no, borrar a un integrante con pagos no ofrecería la baja, y duplicar un viaje no copiaría sus finanzas.
- **Subgrupos legacy sin dueño.** La migración deja `booking.subgroups` en el payload y `Trip.groups` vacío (`portable-trip-mapper.ts`, `groups: []`). El Planificador → Grupos no los muestra hoy (deuda heredada de S03).
  - Pasarlos a `Trip.groups` es un cambio de trips.
  - **Lo decide el coordinador** cuando se fusione la sesión de deudas.
  - Mientras tanto, finance-fondo solo los **lee** para Balance → Grupos (`LegacyFinancePayloadReader`).
- **Respaldo.** Hoy `TripDataGateway.exportAll` no saca las tablas nuevas. Es el mismo punto que en S05 (adenda de ADR-005).
  - Cuando finance consuma pagos y fondo, el respaldo v6 tiene que llevarlos **una sola vez**: sin duplicar con el payload, y con los recibos solo con «Incluir adjuntos» (D-27, D-46).
  - Toca `data-portability`, que es de la sesión de deudas, así que **se coordina con el coordinador** tras su fusión. Las dos sesiones de finance publican `Export/RestoreTripFinance` en su `public-api.ts`, como hicieron bookings y agenda.
- **D-48 y las partidas.** «Cada gasto guarda la tasa» obliga a añadir la tasa aplicada a `BookingItem` (dominio, mapper y formulario de bookings). Se asigna a finance-saldos (§4.1). Lo guardado antes de S06 se interpreta con `legacy-2026-11`.
- **D-50 cambia textos visibles.** Hay unos 15 usos de `formatMoney` en bookings, planning y trips. Además están los `v1Display` de `docs/testing/casos-financieros-S00.json` y 10 E2E con importes. No es mecánico y uno de los usos está en trips (`trip-form-dialog`), así que **no se sustituye en este arranque**: queda como tarea propia (§5). `formatAmount` usa el espacio de no separación de `Intl`, y los E2E tendrán que contar con él.
- **USD y COP con D-50.** «116,13 US$» y «500.000 COP» son la salida de `Intl` es-ES. Es una interpretación técnica que conviene que el PO vea en la fase 2.
- **Bundle.** finance y los informes van en el inyector diferido del shell (ADR-023). El inicial sube 0,28 kB (§2).

## 4. Fase 2: archivos por sesión (sin solapes)

Regla general: **nadie** añade versiones a `traveler-db.ts`, ni toca `shared-infrastructure.providers.ts`, `core/shell/shell.routes.ts`, `core/trip-workspace/trip-workspace.routes.ts` o las `public-api.ts` ajenas, salvo lo que se asigna abajo. Tampoco se toca nada de la sesión de deudas (`features/data-portability/**`, `features/trips/**`) hasta que se fusione y lo asigne el coordinador. Si una sesión necesita algo fuera de su lista, lo pide al coordinador.

Orden de fusión recomendado: **deudas de datos → finance-saldos → finance-fondo → reporting**. reporting es independiente y puede ir en cualquier momento, salvo P04.

### 4.1 Sesión finance-saldos (TV1-035: gastos, pagos y liquidación)

- `app/src/app/features/finance/**`, **salvo** lo del fondo (§4.2). En concreto:
  - `domain/`: `expense.ts`, `finance-vocabulary.ts` (dueña; finance-fondo pide los cambios), `payment.ts`, `settlement-calculator.ts`, `balance.ts`, conversión con tasas y sus specs (casos `BAL-*`, `LIM-*`, `PER-*`).
  - `application/`: `expense-source.ts`, `trip-finance.contracts.ts`, `legacy-finance-payload-reader.ts` (dueña; finance-fondo lo usa sin editarlo), los casos de uso de pagos (RegisterPayment, DeletePayment con confirmación D-21), la consulta de Balance, las tasas del viaje (SetTripExchangeRates) y el consumo de `payments` del payload (`MigrationRecord` `localStorage#finance-payments-v1`, recibos a `FileStorage` con D-27).
  - `infrastructure/`: `acl/**`, `dexie/` de pagos y de tasas, con su `ExchangeRateProvider`; borra `null/null-finance-contracts.*`.
  - `presentation/`: `balance.page.*` (dueña de la página y sus pestañas), Liquidar (P25), Control de gastos (P26) y Registrar pago (M05, con recibo).
  - `finance.providers.ts`, `finance.routes.ts`, `public-api.ts`.
- `HasMemberFinanceReferencesQuery` = pagos **o** `FundMemberReferences`. `CopyTripFinance` = pagos y tasas **más** `CopyTripFund`. `GetFinanceSummariesQuery` real.
- `app/src/app/shared/infrastructure/db/finance-tables.ts`: solo comentarios o tipos de registro, sin cambiar el esquema.
- `app/src/app/shared/infrastructure/fixed-exchange-rate-provider.ts`: lo puede borrar si su adaptador Dexie lo sustituye.
- bookings, solo D-48: `features/bookings/domain/booking-item.ts`, `application/booking.use-cases.ts`, `application/trip-expenses.query.ts`, `infrastructure/dexie/booking-record-mappers.ts` y sus specs.
- **Tras fusionar la sesión de deudas:** `features/trips/infrastructure/acl/feature-trip-dependents.ts` (+ spec) y `bookings-member-references.ts`. Si renombra la clase, también la línea de `MemberReferences` en `trips.providers.ts`.
- E2E: `app/e2e/balance.spec.ts` (nuevo).
- Docs: `parity-matrix.md` filas P25, P26, M04 (parte finance), M05, RN-53–RN-55, RN-57–RN-60, RN-63 (pagos) y RN-64; `domain-model.md` §4.5 (Expense, Payment, SettlementCalculator); ADR-018 (estado de D-48).

### 4.2 Sesión finance-fondo (TV1-036: fondo común, aportes y grupos)

- `app/src/app/features/finance/`:
  - `domain/common-fund.ts`, `fund-refund-calculator.ts`, `contribution.ts` y sus specs (casos `FON-01..04`, D-04, D-15, **D-51**: aporte `pending`).
  - `application/fund-contracts.ts` (dueña).
  - Archivos nuevos `application/fund.use-cases.ts` (Contribute, DeleteContribution con D-21, Close/Reopen, registrar reintegro D-51), `application/fund-balance.ts` (lo que saldos necesita para el aporte imputado, D-15) y el consumo de `fund` del payload (`MigrationRecord` `localStorage#finance-fund-v1`).
  - `infrastructure/dexie/dexie-common-fund-repository.ts` (+ spec de contrato); borra `infrastructure/null/null-fund-contracts.ts`.
  - `presentation/fund/**` (P27 y M06) y `presentation/groups/**` (P28: grupos de `Trip.groups` y subgrupos legacy leídos del payload, solo vista).
  - `finance-fund.providers.ts` (dueña).
- Integración con saldos: el saldo en vivo con el aporte imputado (D-15) lo calcula `SettlementCalculator` (saldos) con lo que expone `fund-balance.ts`. **Se acuerda la firma de `fund-balance.ts` el primer día** entre las dos sesiones, vía coordinador.
- Para mostrar sus paneles en Balance hace falta una línea en `balance.page.html`, que es de saldos. La añade **la sesión que se fusione en segundo lugar**. Con el orden recomendado, finance-fondo.
- E2E: `app/e2e/fund.spec.ts` (nuevo).
- Docs: `parity-matrix.md` filas P27, P28, M06, RN-56, RN-61, RN-62 y RN-63 (aportes); `domain-model.md` §4.5 (CommonFund, FundRefundCalculator, D-51).

### 4.3 Sesión reporting (TV1-037: Word, PDF, HTML y PNG del mapa)

- `app/src/app/features/reporting/`:
  - `application/trip-report-model.ts`, `report-ports.ts`, `get-trip-report.query.ts` (+ spec), una nueva `export-trip-report.use-case.ts` y la fecha local del nombre de archivo.
  - `infrastructure/acl/report-*.ts` (ACL sobre `GetTripQuery` de trips, sin PII, y sobre `GetAgendaRoutePlanQuery` de planning, D-49).
  - `infrastructure/safe-html-report-renderer.ts` (ADR-016) e `infrastructure/map-image/**` (D3 permitido solo aquí, ADR-004).
  - Borra `infrastructure/null/null-report-adapters.*`.
  - `presentation/trip-report-print.page.*` (CSS de impresión) y un menú de exportación nuevo en `presentation/`.
  - `reporting.providers.ts`, `reporting.routes.ts`.
- `core/trip-workspace/trip-workspace.component.{ts,html}`: solo el menú «Exportar» (el legacy lo pone en el espacio del viaje, `workspace-only`).
- planning, si `GetAgendaRoutePlanQuery` no basta (países pintados, estilo, tarifas por parada): una consulta nueva `features/planning/application/report-plan.query.ts` (+ spec) y su export en `features/planning/public-api.ts`. Nadie más toca planning en S06.
- Si entra en el sprint, **P04 Dashboard · Finanzas**: `presentation/` del dashboard con `actualSpentEurCents`. Va después de finance-saldos.
- E2E: `app/e2e/report.spec.ts` (nuevo).
- Docs: `parity-matrix.md` filas INF-1..5, D1c-7 y P04; `hexagonal-architecture.md` §8.5 (estado).

## 5. Pendiente para después de la fase 2: sustituir `formatMoney` por `formatAmount` (D-50)

Es una tarea propia, porque cruza bookings, planning, trips, reporting, fixtures y E2E. Va **después** de las tres sesiones y de la de deudas:

- `features/bookings/application/booking.use-cases.ts` y `presentation/{booking-destinations,booking-item-card,booking-summary,gate-panel}.component.ts`.
- `features/planning/application/activity-notes.ts` y `presentation/{budget/budget.page,summary/summary.page}.ts`.
- `features/trips/presentation/trip-form-dialog.component.ts`.
- `features/reporting/presentation/trip-format.ts`, `trip-card.component.ts` y `home.page.html` (el pipe `currency`, que pasa a la forma compacta).
- Fixtures: los `v1Display` de `docs/testing/casos-financieros-S00.json`, `features/planning/infrastructure/rates/budget-fixtures.spec.ts` y `shared/kernel/domain/exchange-rates.spec.ts` (`formatMoney`). Cambian textos, no cifras. Se registra como aplicación de D-50.
- E2E con importes: `agenda`, `bookings`, `budget`, `groups`, `members`, `origins`, `photos`, `planner`, `s05-export` y `summary`.
- Al terminar, se borra `formatMoney` y `DISPLAY_DECIMALS` queda solo para `formatAmount`.

## 6. Comportamiento legacy de referencia (resumen)

- **Tasas.** `CURRENCY_RATES` (L5434): EUR 1, USD 1,08, COP 4650. Todo se acumula en EUR y se redondea a entero al mostrar, con el símbolo delante (L5985). Cada pago, aporte y gasto guarda su `currency`, pero no la tasa.
- **Balance.** `computeFullSettlementData` (L10264-10410).
  - Neto = pagó − cuota + enviados − recibidos.
  - Umbral de 0,5 €.
  - Liquidación «simplificada» (voraz) o «uno a uno».
  - En el legacy, los gastos sin pagador se ignoran en el reparto y todos los estados cuentan; D-03 y D-14 lo cambian.
- **Pagos.** Campos: de, a, tipo total o parcial (solo etiqueta), importe > 0, fecha, medio, nota y comprobante como data URL sin límite. Necesitan ≥ 2 integrantes. Se borran sin confirmar; D-21 lo cambia.
- **Fondo.**
  - En el legacy, los aportes no entran en el neto y los gastos del fondo no generan cuotas; D-04 y D-15 lo cambian.
  - El déficit se muestra sin aviso; D-15 y D-51 lo cambian.
  - El reintegro al cerrar solo se muestra. Cerrar no bloquea movimientos.
  - Los aportes no tienen estado.
- **Subgrupos.** `{id, name, types[], memberIds[]}`. Solo vista en Balance (suman pagó, cuota y neto); no cambian el reparto.
- **Informes** (L11878-12198).
  - Word .doc HTML con BOM, PDF por `window.open` + `print`, HTML y PNG del mapa (canvas ×2 con marca).
  - Nombres `serbaros-tracker-{informe,pdf,mapa}-YYYY-MM-DD`, con la fecha en UTC.
  - Contenido: estimación por persona, itinerario, integrantes (nombre, rol y estado), países y portada. Sin gasto real.
  - Usan la **ruta en edición**; D-49 lo cambia a la ruta de agenda.
- **Alertas.** Ninguna de finanzas (`buildNotifications`, L14540-14564).
- **Borrar un integrante.** No hay cascada ni confirmación: pagos, aportes y grupos quedan huérfanos. D-16 lo cambia con la baja lógica.
