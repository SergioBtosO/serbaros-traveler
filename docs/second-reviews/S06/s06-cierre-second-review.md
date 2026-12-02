# Segunda opinión de cierre de S06 · Traveler by Serbaros (PR #52 a #61)

- **Fecha:** 2026-12-02
- **Rol ejecutado (en solo lectura sobre `main`):** `second-reviewer`
- **Commit auditado en `main`:** `23b7b50` (`23b7b500b63efd317410d5d39255791853c33f98`, `Merge pull request #61 from SergioBtosO/feature/S06-format-amount`)

---

## Resumen ejecutivo

La entrega completa de **S06** (`PR #52`–`#61`) cubre **deudas de datos heredadas de S05** (`M2` portada V1, `DuplicateTrip` con payloads sin consumir, `m8` reintento sin adjuntos y errores de archivo unificados), **Balance, pagos con recibo, tasas propias y Control de gastos** (`TV1-035`, más `B1` tras copiar viajes), **Fondo común y Grupos** (`TV1-036`, con reintegro de déficit `D-51`/`D-53` y huérfanos legacy `D-55`), **respaldo nativo v6 de finanzas** (`B2`), **informes seguros Word/HTML/PDF, PNG del mapa D3 y Dashboard · Finanzas `P04`** (`TV1-037`, con `D-54` acotada a totales del viaje) y la **unificación de importes con `formatAmount`** (`D-50`).

En `main` (`23b7b50`) se mantienen intactos los límites hexagonales (**`837` módulos, `4790` dependencias, `0` violaciones**, autoprueba `66` infracciones / `29` reglas sin falsos positivos), los **18 casos financieros** validados (`17` bloques `net = 0.00`), la suite unitaria y de integración (**`155` archivos / `1179` tests en verde**), el presupuesto de bundle inicial (**`530.85 kB` raw / `131.53 kB` transferidos**, por debajo de `650 kB` / `180 kB` y **`0.90 kB` inferior al cierre de S05**) y la pasada E2E completa con `E2E_WORKERS=2` (**`104 passed, 4 skipped`**).

No hay bloqueantes de código ni de integridad de datos. Para dar S06 por cerrado limpiamente solo falta el PR de cierre con el ajuste documental pendiente (`[m1]`: filas rezagadas de [parity-matrix.md](../../functional-specification/parity-matrix.md), medición S06 en [ADR-023](../../architecture/decisions/ADR-023-presupuesto-bundle-inicial.md), §5.2/§7/§8.5 de [hexagonal-architecture.md](../../architecture/hexagonal-architecture.md) y la nota de `D-49` en [S06-decisiones-po.md](../../agent-work/S06-decisiones-po.md)), además de la limpieza menor de código muerto tras `#61` (`[m2]` en `reporting/domain/dashboard-summary.ts`).

---

## 1. Alcance: commits, PR y archivos revisados

Rango auditado en `main`: `7aa0649..23b7b50` (`git log --first-parent 6b50e71..23b7b50`):

- **PR #52 (`7aa0649`):** arranque técnico S06 (`D-48`..`D-51`, `Dexie v6` con `payments`, `commonFunds` y `tripExchangeRates`, contratos entre `bookings`, `finance`, `reporting` y `trips`).
- **PR #53 (`ccadc45`):** deudas de datos de S05 (`M2` portada V1 en respaldo v6, `DuplicateTrip` conservando `legacyPayloads` sin consumir, `m8` «importar sin adjuntos» ante `IMPORT_QUOTA_EXCEEDED`, traducción unificada `file-storage-errors.ts` en el kernel, `D-52`).
- **PR #54 (`2ef034f`) y #57 (`7745d9d`):** actualización de prompts de coordinación (`Traveler_Prompts_Agentes.md`).
- **PR #55 (`f145e2d`):** `TV1-035` — `SettlementCalculator` (`BAL-01..03`, `LIM-01..03`, `PER-01`), `Payment` con recibo ≤ 5 MB en `FileStorage` (`RN-64`), `TripExchangeRates` (`D-48`), `BalancePage` (`P25`, `P26`, `M05`), `PaymentsWorkspace` (`localStorage#finance-payments-v1`), `GetFinanceSummariesQuery` real y conexión en `trips` (`D-16` / `DuplicateTrip`).
- **PR #56 (`ae5b379`):** `TV1-036` — `CommonFund`, `FundRefundCalculator` (`FON-01..04`), `SettleFundDeficit`/`ConfirmContribution` (`D-51`/`D-53`), consumo legacy del fondo con huérfanos (`D-55`), `FundPanelComponent` (`P27`, `M06`) y `GroupsPanelComponent` (`P28`).
- **PR #58 (`310a080`):** `B1` — copia de viaje sin duplicar pagos ni re-importar legacy de otro viaje, remapeo de integrantes y `D-48` en partidas antiguas (`appliedRate`).
- **PR #59 (`ea5baab`):** `B2` — `ExportTripFinance` / `RestoreTripFinance`, `v1.finance` y `consumedParts` en `data-portability`, borrado en `DexieTripScopedDataEraser`, snapshot `pre-restore`, adenda S06 de `ADR-005` y `RN-64`.
- **PR #60 (`8a9d6ac`):** `TV1-037` — `ExportTripReport` (Word `.doc` HTML con BOM y HTML con `SafeHtmlReportRenderer`), `TripReportPrintPage` (`imprimir/viajes/:tripId`), `D3MapImageRenderer` diferido, `TripExportMenuComponent`, `P04` Dashboard · Finanzas (`/finanzas` con gasto real de Balance) y `D-54` corregida a totales del viaje.
- **PR #61 (`23b7b50`):** `D-50` — sustitución de `formatMoney`, `formatTripAmount` legacy y `CurrencyPipe` por `formatAmount` en toda la app y `v1Display` de `casos-financieros-S00.json`; eliminación de `formatMoney`.

---

## 2. Estado de hallazgos previos de S05 (`M2`, `DuplicateTrip`, `m2..m8`, `O1..O6`)

_(Referencia: [s05-cierre-resolucion.md](../S05/s05-cierre-resolucion.md) y `docs/agent-work/S05-informe.md` §6)._

| ID (S05)               | Qué pedía                                                                                           | Estado actual en `23b7b50`    | Evidencia verificada                                                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`M2`**               | Incluir portada V1 (`Trip.definition.cover`) en respaldo v6                                         | **Resuelto (`#53`)**          | `v1.covers` / `coverData` con patrón `D-46`; `e2e/s06-cover-backup.spec.ts` y `s06-deudas-datos.integration.spec.ts`.                             |
| **`DuplicateTrip`**    | Copiar `legacyPayloads` sin consumir al duplicar                                                    | **Resuelto (`#53`, `#58`)**   | `DuplicateTrip` conserva lo no consumido con el nuevo `idMap`; `B1` (`#58`) evita duplicar pagos ya materializados.                               |
| **`m8`**               | Opción «Importar sin adjuntos» al agotar cuota (`IMPORT_QUOTA_EXCEEDED`)                            | **Resuelto (`#53`)**          | `DexieTripDataGateway` y `BackupPage` ofrecen reintentar sin adjuntos; probado en `s06-deudas-datos.integration.spec.ts` y `backup.page.spec.ts`. |
| **`FileStorageError`** | Unificar traducción de errores de adjuntos en el kernel                                             | **Resuelto (`#53`)**          | `shared/kernel/application/file-storage-errors.ts` reutilizado por `trips`, `agenda` y `finance` (`RegisterPayment`).                             |
| **`m2`, `m3`**         | Mover `SetTripCover` a `trips.providers.ts` y unificar `busy() \|\| coverBusy()`                    | **Pendiente (no bloqueante)** | `SetTripCover` sigue provisto en `TripFormDialogComponent` (`:101-112`); el template deshabilita submit (`[disabled]="busy() \|\| coverBusy()"`). |
| **`m6`, `m7`**         | Agenda en `ActivityLog` / `CountAgendaSummaries` legacy; `source.routeId` y `Experience` huérfana   | **Pendiente (no bloqueante)** | Sin cambios en `agenda` durante S06; fuera de alcance de Finanzas/Informes.                                                                       |
| **`O1`, `O4`, `O5`**   | Portada en `Inicio` (`P02`); `ownleg_*` en `bookings`; unificar consumo legacy y `fallbackCurrency` | **Pendiente (no bloqueante)** | `bookings`/`agenda` mantienen su mecanismo actual; `finance` usa `MigrationRecord` (`#55`/`#59`) y `legacyImport` en `CommonFund` (`#56`).        |
| **`P06`**              | Bitácora en notificaciones                                                                          | **Pendiente (no bloqueante)** | `TripsAlertSource` (`trips-alert-source.ts:33`) sigue emitiendo `history: []`.                                                                    |

---

## 3. Checklist de DoD, reglas, integridad, arquitectura y `TV1-035..037`

### 3.1 Cumplimiento funcional, integridad de datos y coherencia entre contextos

| Eje de revisión                                                             | Estado         | Evidencia verificada                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reglas S06 (`D-01`, `D-03`, `D-04`, `D-13..D-16`, `D-48..D-55`)             | **Verificado** | `D-48` (`TripExchangeRates`, `AppliedExchangeRate` en `BookingItem`, `Payment` y `Contribution`); `D-49` (`PlanningReportPlanReader` sobre `GetReportPlanQuery`, `imprimir/viajes/:tripId`); `D-50` (`formatAmount` único en toda la app y `v1Display`, eliminado `formatMoney`); `D-51`/`D-53` (`SettleFundDeficit`, `ConfirmContribution`, `origin: 'deficit-advance'`); `D-52` (snapshots locales referencian adjuntos con `ATTACHMENT_DROPPED`); `D-54` (`FinanceReportFinanceSource` con totales del viaje); `D-55` (`legacyImport.orphans` en `CommonFund` con aviso en `P27`). |
| Respaldo v6 de finanzas (`B2`) e integridad                                 | **Verificado** | `ExportTripFinance`/`RestoreTripFinance` (`#59`), `consumedParts` en `data-portability`, `DexieTripScopedDataEraser` borra `localStorage#finance-payments-v1` de `migrations` y `commonFunds`, snapshot `pre-restore` incluye finanzas; cubierto por `s06-b2-respaldo-finanzas.integration.spec.ts` (`5` tests) y `e2e/s06-finance-backup.spec.ts`.                                                                                                                                                                                                                                   |
| Coherencia entre contextos (`bookings` ↔ `finance` ↔ `reporting` ↔ `trips`) | **Verificado** | C3 cumplido sin `ExpenseRepository`: `BookingsExpenseSource` consume `ListTripExpensesQuery`; `TripsMetricsSource` consume `GetFinanceSummariesQuery` (P04 y `D-54`); `BookingsMemberReferences` + consultas de `finance` protegen baja `D-16` (`FeatureTripDependents`). `arch` (`837` módulos, `4790` deps, `0` infracciones).                                                                                                                                                                                                                                                      |
| Seguridad `ADR-016` y bundle `ADR-023`                                      | **Verificado** | `SafeHtmlReportRenderer` usa builder escapado (`safe-html.ts`) y solo imágenes `blob:`/`data:image`; `TripReportPrintPage` usa plantillas Angular sin `window.open`/`document.write`. `D3MapImageRenderer` carga en diferido (`LazyMapImageRenderer`). Bundle inicial **`530.85 kB` raw / `131.53 kB` transf.** (`≤ 650 kB` / `≤ 180 kB`).                                                                                                                                                                                                                                            |

### 3.2 Definition of Done de S06 y estado de `TV1-035`, `TV1-036`, `TV1-037`

| Criterio DoD / Historia                                                                | Estado                                         | Evidencia verificada                                                                                                                                                                                                                                                                                                                                                             | Pendiente / Notas                                                                                                                                                                  |
| -------------------------------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **DoD · Saldos cuadran con fixtures `BAL` / `FON` / `LIM` / `PER`**                    | **Cumplido**                                   | `settlement-fixtures.spec.ts` (`BAL-01..03`, `LIM-01..03`, `PER-01`), `fund-refund-calculator.spec.ts` (`FON-01..04`), `fund-settlement.spec.ts` (`FON-01..04` extremo a extremo con `SettlementCalculator` y `D-51`), `check:cases` (`18` casos, `17` bloques `net = 0.00`).                                                                                                    | —                                                                                                                                                                                  |
| **DoD · Operaciones auditables**                                                       | **Cumplido**                                   | `ActivityLog` registra altas/borrados en `RegisterPayment` y `DeletePayment` (`payment.use-cases.ts:96,136`), tasas `D-48` (`exchange-rate.use-cases.ts`), y las 5 mutaciones del fondo común (`Contribute`, `DeleteContribution`, `SetFundClosed`, `ConfirmContribution`, `SettleFundDeficit` en `fund.use-cases.ts:249-317`). Todo usa `memberRef(id)` sin PII.                | Agenda sigue pendiente de bitácora (`[m6]` S05) y Notificaciones no lee bitácora aún (`P06`).                                                                                      |
| **DoD · Exportaciones legibles**                                                       | **Cumplido**                                   | Informes Word `.doc` (HTML con BOM), HTML autocontenido, vista imprimible A4 (`/imprimir/viajes/:tripId`), PNG del mapa D3 1600×900 (`map-image-svg.ts`, `D3MapImageRenderer`) y respaldo nativo v6 legible con importes unificados por `formatAmount` (`D-50`). Cubierto por `export-trip-report.use-case.spec.ts`, `safe-html-report-renderer.spec.ts` y `e2e/report.spec.ts`. | —                                                                                                                                                                                  |
| **DoD · PII minimizada**                                                               | **Cumplido**                                   | `TripsReportTripReader` (`report-trip-reader.ts:17`) filtra `personalData` (sin documento, nacimiento, teléfono, correo, ciudad ni país); `FinanceReportFinanceSource` (`D-54`) solo expone totales del viaje; `ActivityLog` guarda solo IDs (`memberRef`); `ExportBackup` excluye `personalData` y recibos/adjuntos por defecto (`D-07`, `D-46`).                               | Verificado con datos sintéticos en `report-trip-reader.spec.ts` (`DOC-SINTETICO-1`).                                                                                               |
| **`TV1-035` · Liquidación entre personas y pagos (`P25`, `P26`, `M05`, `B1`, `B2`)**   | **Hecho**                                      | PR #55 (`BalancePage`, `SettlePanelComponent`, `ExpenseControlPanelComponent`, `PaymentDialogComponent`, tasas `D-48`, `PaymentsWorkspace`), PR #58 (`B1`), PR #59 (`B2`) y PR #61 (`D-50`). `e2e/balance.spec.ts` y `e2e/s06-finance-backup.spec.ts` en verde.                                                                                                                  | Actualizar filas `RN-20`, `RN-36`, `D-48`, `D-50` en `parity-matrix.md` (`[m1]`).                                                                                                  |
| **`TV1-036` · Fondo común y grupos (`P27`, `P28`, `M06`, `D-51`, `D-53`, `D-55`)**     | **Hecho**                                      | PR #56 (`CommonFund`, `FundRefundCalculator`, `FundPanelComponent`, `GroupsPanelComponent`, `GetTripGroupsQuery`, `FON-01..04`) y PR #59 (`B2`). `e2e/fund.spec.ts` y `e2e/s06-finance-backup.spec.ts` en verde.                                                                                                                                                                 | Actualizar fila `D-51` en `parity-matrix.md` (`[m1]`).                                                                                                                             |
| **`TV1-037` · Informes, PNG y Dashboard Finanzas (`P04`, `INF-1..5`, `D-49`, `D-54`)** | **Hecho (con alcance acotado al backlog S07)** | PR #60 (`SafeHtmlReportRenderer`, `TripReportPrintPage`, `D3MapImageRenderer`, `TripExportMenuComponent`, `FinancesPage`) y PR #61 (`home.page.html`, `trip-format.ts` con `D-50`). `e2e/report.spec.ts` en verde.                                                                                                                                                               | Desglose por persona (`D-54`) y tarjetas por categoría (`P04`) diferidos a S07 por decisión del PO del 01-dic (`[O1]`); `P05` Estadísticas sigue pendiente en `PendingModulePage`. |

---

## 4. Consistencia documental, matriz de paridad y guardarraíles

### 4.1 Consistencia documental verificada en `23b7b50` (`[m1]`)

- **`docs/functional-specification/parity-matrix.md`:**
  - `RN-20` (`:83`) sigue en `Parcial (S03… efectos en saldos con S06)` aunque `TV1-035/036` ya aplican `D-16` en pagos y déficit (`LIM-01`).
  - `RN-36` (`:90`) sigue en `Parcial … Falta Balance (S06)` aunque `SettlementCalculator` ya implementa `D-01`/`D-18` (`PER-01`).
  - `D-48`, `D-50` y `D-51` (`:147-149`) siguen en `Parcial (arranque…)` / `Pendiente` aunque `#55`, `#56`, `#60` y `#61` los completaron en código.
  - `P05` (`:23`) figura asignada a S06, pero `reporting.routes.ts:32-41` sigue cargando `PendingModulePage` (conviene reflejar su paso a S07/backlog).
- **`docs/architecture/decisions/ADR-023-presupuesto-bundle-inicial.md`:** se detiene en el cierre de S05 (`531.75 kB`, `:87-90`) sin la medición real de cierre de S06 (`530.85 kB` raw / `131.53 kB` transferidos).
- **`docs/architecture/hexagonal-architecture.md`:** §5.2 (`:181-191`) conserva la columna `Hoy` previa a la fase 2 (`Stub` / `Nulos`), §7 (`:206`) indica `payments y funds llegan en S06` sin listar `tripExchangeRates` ni `v6`, y §8.5 (`:269`) dice `sin gasto real` justo antes de `:271` (`D-54`).
- **`docs/agent-work/S06-decisiones-po.md`:** la nota de aplicación de `D-49` (`:34`) sigue diciendo `no incorpora gasto real ni Balance`, cuando `D-54` ya amplió `D-49` (aunque ya figura la nota de `D-54`).

### 4.2 Guardarraíles verificados

- `legacy/index.html` SHA-256 = `5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001` (idéntico a `legacy/SHA256SUMS:1`).
- CI en `main`: `#52` (`46518000821`), `#53` (`46521881165`), `#54` (`46534775197`), `#56` (`46639498037`), `#58` (`46672123145`), `#59` (`46732928047`) y `#60` (`46872215875`) completados en verde; `#55` y `#57` en `main` fueron superados inmediatamente por `#54` y `#58` tras pasar su CI de PR; `#61` pasó ambos checks de PR y su ejecución post-merge (`46892520097`) estaba en curso al cerrar esta auditoría.

---

## 5. Nuevos hallazgos y seguimiento (`m1..m4`, `O1..O2`)

1. **`[m1]` Rezago documental de cierre S06** _(Menor · bloqueante documental para cerrar S06)_
   - **Dónde:** `parity-matrix.md` (`:23,83,90,147-149`), `ADR-023` (`:87-91`), `hexagonal-architecture.md` (`:181-191,206,269`) y `S06-decisiones-po.md` (`:34`).
   - **Qué hacer:** actualizar las filas/secciones en el PR de cierre de S06.

2. **`[m2]` Exportaciones muertas y comentarios desfasados en `reporting/domain/dashboard-summary.ts`** _(Menor)_
   - **Dónde:** `app/src/app/features/reporting/domain/dashboard-summary.ts:6,31,40-52`.
   - **Qué ocurre:** tras `#61` (`trip-format.ts` pasó a `convertMoney` + `formatAmount`), `LEGACY_RATES_FROM_EUR` y `eurCentsIn` ya no tienen ningún importador en código ni en specs; además los comentarios de `:6` y `:31` siguen diciendo `a la espera del VO Money de ADR-018 (S06)` y `hasta la fase 2 de S06 es 0`.
   - **Propuesta:** retirar `LEGACY_RATES_FROM_EUR`/`eurCentsIn` y corregir ambos comentarios en el PR de cierre o al abrir S07 (coste trivial, cero riesgo funcional).

3. **`[m3]` Pre-filtro por `file.type` en `RegisterPayment`** _(Menor)_
   - **Dónde:** `app/src/app/features/finance/application/payment.use-cases.ts:57-65`.
   - **Qué ocurre:** a diferencia de `SetExperiencePhoto` (`M3` de S05), `RegisterPayment` comprueba `FILE_MIME_TYPES.includes(file.type)` antes de delegar en `IndexedDbFileStorage.put` (que valida _magic bytes_). Un archivo válido sin `file.type` declarado por el SO/navegador se rechaza antes de inspeccionar cabecera.
   - **Propuesta:** en S07 (o limpieza técnica), delegar la comprobación MIME en `FileStorage.put` y mapear `receiptFileError` igualmente. No bloquea S06 porque los casos válidos de navegador y `D-27` (≤ 5 MB) están cubiertos y probados.

4. **`[m4]` Deuda técnica menor arrastrada de S05 sin bloquear S06** _(Menor)_
   - **Dónde:** `m2`/`m3` (`TripFormDialogComponent` y `SetTripCover`), `m6` (`agenda` sin `ActivityLog` ni conteo legacy en `CountAgendaSummaries`), `m7` (`source.routeId` y `Experience` huérfana), `O4` (`ownleg_*`), `O5` (marca legacy y `baseCurrency` en `bookings`/`agenda`) y `P06` (`history: []` en `TripsAlertSource`).
   - **Propuesta:** mantener inventariado en el backlog técnico de S07/S08 según prioridad del PO.

5. **`[O1]` Alcances funcionales diferidos explícitamente a S07 / backlog** _(Oportunidad / Backlog PO)_
   - **Dónde:** decisión del PO del 01-dic (`D-54`, `P04`) y `reporting.routes.ts:32-41` (`P05`).
   - **Qué incluye:** desglose por persona en la sección de finanzas del informe (`D-54`), tarjetas de hospedaje, comida y transporte en `Dashboard · Finanzas` (`P04`), `Dashboard · Estadísticas` (`P05`) y portada en tarjeta de `Inicio` (`O1` S05).

6. **`[O2]` Vigilancia de bundle inicial (`ADR-023`)** _(Oportunidad)_
   - **Datos:** S06 cierra en **`530.85 kB`** raw / **`131.53 kB`** transf., **`0.90 kB` por debajo** del cierre de S05 (`531.75 kB`), gracias a retirar `formatMoney` y `CurrencyPipe` en `#61`. Margen de **`119.15 kB`** respecto al aviso de `650 kB`. Seguir vigilando en S07 al introducir Service Worker/PWA y caché OSM.

---

## 6. Lista priorizada «Para cerrar S06»

### Para incluir en el PR de cierre (`chore/S06-cierre`)

1. **Actualizar documentación rezagada (`[m1]`):** `parity-matrix.md` (`RN-20`, `RN-36`, `D-48`, `D-50`, `D-51`, `P05`, tabla `S06`), medición S06 en `ADR-023`, §5.2/§7/§8.5 en `hexagonal-architecture.md` y nota de `D-49` en `S06-decisiones-po.md`.
2. **Publicar resolución de esta segunda opinión (`docs/second-reviews/S06/s06-cierre-resolucion.md`) e informe técnico (`docs/agent-work/S06-informe.md`):** con estado `#52`–`#61`, decisiones `D-48`–`D-55`, evidencia real, riesgos, backlog de S07 (`D-54` por persona, tarjetas de `P04`, `P05`, deuda menor) y recomendación para S07.
3. _(Opcional trivial)_ Limpiar `LEGACY_RATES_FROM_EUR`/`eurCentsIn` y comentarios de `dashboard-summary.ts` (`[m2]`).

### Para pasar al backlog técnico/funcional de S07

4. Alcance funcional diferido (`[O1]`): `D-54` desglose por persona, tarjetas de hospedaje/comida/transporte de `P04`, `P05` Estadísticas, `P06` bitácora en notificaciones, `O1` portada en `Inicio`.
5. Limpieza técnica heredada (`[m3]`, `[m4]`): `RegisterPayment` `file.type`, `m2`/`m3`/`m6`/`m7` de S05, `O4` (`ownleg_*`), `O5`.

---

## 7. Veredicto para cerrar S06 y empezar S07

- **Veredicto:** **LISTO CON OBSERVACIONES**
- **Justificación:** Todo el alcance funcional y técnico de S06 (`TV1-035`, `TV1-036`, `TV1-037`, deudas `M2`/`DuplicateTrip`/`m8`/`B1`/`B2`, `D-48`..`D-55`) está integrado en `main` (`23b7b50`) cumpliendo los límites hexagonales (`837` módulos, `0` violaciones), los 18 casos financieros (`BAL`/`FON`/`LIM`/`PER`/`PRE`), las reglas de seguridad (`ADR-016`/`017`, PII minimizada), el presupuesto de bundle (`530.85 kB` / `131.53 kB`) y toda la batería de pruebas (`155` archivos / `1179` unitarios-integración, `104/104` E2E activos con `E2E_WORKERS=2`). Solo resta el PR de cierre documental (`[m1]`, resolución e informe).

---

## 8. Registro de comandos ejecutados en `23b7b50`

| Paso                    | Comando                                                                                                                     | Resultado real observado                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Guardarraíl legacy      | `Get-FileHash legacy/index.html -Algorithm SHA256`                                                                          | `5279957D444F335B423BAEF5505614F165C748113024BBB80C02FAF40B228001` (igual que `legacy/SHA256SUMS`)                                                                                                                                                                                                                                                                                                                            |
| Estáticos, arch y casos | `npm run format:check && npm run lint && npm run typecheck && npm run arch && npm run arch:selftest && npm run check:cases` | Exit 0 · Prettier OK; ESLint `0` errores (`7` warnings preexistentes en `unused eslint-disable directive`); `tsc` (app/spec/e2e) OK; `depcruise` **`837` módulos / `4790` deps**, `0` infracciones; `arch:selftest` **`66` infracciones (`29` reglas)**, `0` falsos positivos; `check:cases` **`18` casos (`17` bloques `net = 0.00`)**                                                                                       |
| Unitarios e integración | `npm run test:ci`                                                                                                           | Exit 0 (`23.22s`) · **`Test Files 155 passed (155)`**, **`Tests 1179 passed (1179)`**                                                                                                                                                                                                                                                                                                                                         |
| Build de producción     | `npm run build`                                                                                                             | Exit 0 (`10.204s`) · Inicial **`530.85 kB`** raw (**`131.53 kB`** transf.: `main` `420.92 kB` / `116.84 kB` + `styles` `109.93 kB` / `14.68 kB`); `shell-routes` `214.06 kB`, `planner-page` `130.69 kB`, `balance-page` `80.23 kB`, `data-portability-routes` `63.90 kB`, `bookings-page` `50.54 kB`, `agenda-page` `49.14 kB`, `members-page` `27.17 kB`, `backup-page` `19.92 kB`, `trip-form-dialog-component` `17.85 kB` |
| E2E completo (`main`)   | `E2E_WORKERS=2 E2E_PORT=4396 npm run e2e`                                                                                   | Exit 0 (`3.1m`) · **`104 passed, 4 skipped`** (`escritorio` + `movil`, incluye `balance`, `fund`, `report`, `s06-cover-backup`, `s06-finance-backup`, `bookings`, `budget`, `summary`, `trips`)                                                                                                                                                                                                                               |
