# S08 · Arranque técnico — Descubrimiento y contratos del backend

> **Estado a 22-dic-2026: S08 en curso.** Arranque `T0` fusionado (PR #115, `3b8603e`), puerta Beta → V1 cumplida (§1) y las tres historias aceptadas por el PO; falta fusionar `TV2-002` (PR #118) y el cierre (§3). Decisiones `D-82`..`D-110` en [S08-decisiones-po.md](S08-decisiones-po.md).
> Fase **V1 `1.0.0`** (backend con cuentas, sin sync; «V2 · F8» en los documentos del 17-nov, ADR-025).
> Historias: **TV2-001**, **TV2-002** y **TV2-003**, todas P0. Fuentes: backlog, guía S08 y guía consolidada.

## 1. Prerrequisitos (puerta Beta → V1): cumplida, 5 de 5

| Condición                        | Estado                            | Evidencia                                                                                                                            |
| -------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Beta aceptada                    | Cumplida                          | `D-77`, `D-79`, tag y prerelease `v0.1.0`. La UAT no se repitió en `staging` tras las correcciones del PR #96 (`V1-checklist.md` §4) |
| Backup y restore probados        | Cumplida                          | `e2e/upgrade/restore-upgrade.spec.ts`, incluido en la CI en verde de `e87d405`; `docs/runbooks/restore.md`                           |
| Seguridad y privacidad revisadas | Cumplida para la app sin servidor | `docs/reports/S07/calidad-privacidad.md`. El backend necesita su propio threat model (TV2-001)                                       |
| Fixtures financieros aprobados   | Cumplida con observación          | `check:cases`: 18 casos, 17 bloques `net` a 0,00. No cubren reparto desigual ni ingresos, que solo tienen tests unitarios            |
| Dominio y contratos documentados | Cumplida                          | `domain-model.md` alineado con `v0.1.0` en `T0` (§2), PR #115 fusionado el 22-dic-2026                                               |

Comprobaciones locales del 22-dic: `check:cases` y `arch` en verde (899 módulos, 0 violaciones), 64 tests seleccionados de respaldo, restauración y liquidación en verde, y SHA-256 de `legacy/index.html` correcto. No se ejecutó la suite completa en local.

## 2. Desfase de `domain-model.md` resuelto en `T0`

| Tema                                   | Documento anterior (13-dic)                                           | Código (`v0.1.0`) y actualización del 22-dic                                                                    |
| -------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Monedas (ADR-024, `d036848`)           | `EUR`, `USD` y `COP`; tasas del viaje solo `USD`/`COP`; escala 2 fija | 12 monedas con `displayDecimals` (`0` en `COP`, `JPY`, `CLP`) y tasas editables por viaje para las 11 no base   |
| Reparto desigual (`fe57dc6`)           | No aparecía                                                           | `ExpenseSplit` (`equal`, `shares` o `exact`) en `BookingItem` y `Expense`, y `SettlementCalculator`             |
| Ingresos y devoluciones (`f868790`)    | No aparecía                                                           | `direction`: `'expense' \| 'income'` en `BookingItem` y `Expense`                                               |
| Comprobante del gasto (`cd90ab2`)      | Solo en `Payment`                                                     | `receipt` y `receiptName` también en `BookingItem` y `Expense`                                                  |
| Origen de una partida generada         | `lodging`, `leg`, `ownLegArr`, `ownLegDep`                            | `lodging` y `leg` con `fromStopRef` (`ownLeg_*` pospuesto)                                                      |
| Sincronización de Reservas (`99268fd`) | Indicaba «no borra» y solo recálculo de coste                         | Actualiza título/ubicación/notas en `pending` no editadas y retira obsoletas `pending` sin edición ni `receipt` |
| Paradas y transporte (`D-65`, `Stop`)  | Auto `< 450 km`; sin `paint` ni convenio gratuito                     | **Tren** `< 450 km` (`RN-27`); añade `paint` y `isFreeStay` («Casa 0 €»)                                        |
| Conversión parada → origen (`D-74`)    | Activa en `ConvertStopToOrigin` sin salvedad                          | Retirada de la UI en Beta `0.1.0` (`RN-17`); se mantiene `Origin` en Rutas (`RN-16`)                            |
| Pendientes cerrados en Beta            | `RN-05`, `RN-45`, `RN-68`, `RN-69`, `F-Q16` como abiertos             | Reflejadas `D-20`, `D-25`/`D-33`, `D-47`, `D-67`, `D-70` y cierre `ADR-025`                                     |

Con `domain-model.md` al día y las decisiones `D-82`..`D-88` registradas, el PR #115 desbloqueó `TV2-001`.

## 3. Orden de trabajo

En serie, con una rama por tarea desde `development` actualizada y un PR a `development`. Push, PR y merge requieren aprobación del PO.

| Orden | Tarea                                                                           | Rama                             | Estimación | Depende de           | Estado                              |
| ----- | ------------------------------------------------------------------------------- | -------------------------------- | ---------- | -------------------- | ----------------------------------- |
| 0     | `T0`: este arranque, `domain-model.md` al día y ronda de decisiones del PO (§5) | `chore/S08-arranque`             | —          | —                    | Fusionado, PR #115 (`3b8603e`)      |
| 1     | `TV2-001`: contextos, modelo relacional, threat model y despliegue              | `feature/TV2-001-modelo-backend` | 3 d        | `T0`                 | Fusionado, PR #116 (`124b4aa`)      |
| 2     | `TV2-003`: proveedor OIDC/OAuth 2.0, sesiones y matriz de permisos              | `feature/TV2-003-identidad`      | 2 d        | `TV2-001`            | Fusionado, PR #117 (`fffb2d4`)      |
| 3     | `TV2-002`: contratos REST y OpenAPI versionada                                  | `feature/TV2-002-openapi`        | 2 d        | `TV2-001`, `TV2-003` | Aceptado (`D-110`); PR #118 abierto |
| 4     | Cierre: segunda opinión, resolución e informe                                   | `chore/S08-cierre`               | —          | 1–3                  | Pendiente                           |

Al ejecutar `TV2-003` antes que `TV2-002`, los contratos OpenAPI incorporan desde el principio la matriz de roles, membresías y permisos sin doble pasada.

## 4. Entregables y criterios de aceptación

`TV2-001` y `TV2-003` están en `development`; `TV2-002`, en el PR #118.

| Historia  | Criterio del backlog                                                                                | Entregables                                                                                                                                                                                                       |
| --------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TV2-001` | Modelo revisado; riesgos, privacidad y límites modulares aprobados                                  | `ADR-010` (aceptado, `D-95`); `docs/architecture/backend/`: módulos y ownership, modelo relacional y mapping agregado ↔ recurso, clasificación y retención de datos, threat model, despliegue, backup y auditoría |
| `TV2-002` | Contratos para viajes, usuarios, grupos, reservas, agenda y balance; errores y paginación definidos | `api/openapi/traveler-v1.yaml` y guía de convenciones; compatibilidad con el cliente Beta y plan de transición                                                                                                    |
| `TV2-003` | ADR de proveedor; flujos seguros y matriz de permisos aprobados                                     | `ADR-026` (aceptado, `D-101`): comparación de proveedores, sesiones, refresh y revocación; matriz de roles y permisos                                                                                             |

**DoD:** contratos revisados (`D-110`, pendiente de fusionar), ownership y permisos claros (01 y 08), amenazas priorizadas (05) y ADR aprobados (ADR-010 y ADR-026). Para cerrar el sprint faltan la verificación arquitectónica y la segunda opinión.

**Fuera de alcance:** login, base de datos productiva, scaffold de NestJS (S09) y Sync Engine (`1.1`).

## 5. Decisiones cerradas del PO (`D-82`..`D-88`)

Registradas el 22-dic-2026 en [S08-decisiones-po.md](S08-decisiones-po.md):

1. **`D-82` · Datos locales y cuenta (`1.0.0`):** servidor (PostgreSQL) como fuente de verdad con cuenta, edición con conexión (`version`/`If-Match`, `409 Conflict`, sin LWW), `IndexedDB` como réplica de solo lectura offline y **subida única idempotente** de viajes Beta `0.1.x`; `SyncCoordinator` queda en `1.1` (alineado en `AGENTS.md`).
2. **`D-83` · Colaboración en `1.0.0`:** viajes compartidos por invitación (`owner` / `editor` / `viewer`) sin edición simultánea en tiempo real.
3. **`D-84` · Roles y permisos (`D-23`):** `Member.role` descriptivo separado de `TripMembership.role`; solo `owner` (admite co-`owner`) ve PII de terceros, aprueba/reabre `BookingGate`, cambia `agendaRouteId`/tasas, cierra Fondo común, gestiona membresías/bajas o borra el viaje.
4. **`D-85` · Uso sin cuenta:** se mantiene el modo local-first sin registro como opción por defecto al empezar.
5. **`D-86` · OIDC, alojamiento y S3 (A2):** acceso universal con región externa alineada al VPS de Coolify; OIDC gestionado (tier gratis, comparativa en `TV2-003`/`ADR-026`) + NestJS/PostgreSQL/S3 autoalojado en Coolify (sin tarjeta externa, `FileStorage` portable).
6. **`D-87` · Proxy de Nominatim (`D-12`):** incluido en `api/` para `1.0.0` con caché compartida en servidor.
7. **`D-88` · Código compartido (`ADR-022`):** solo contrato OpenAPI (`api/openapi/traveler-v1.yaml`) y fixtures financieros compartidos en `1.0.0` (sin `packages/`).

## 6. Riesgos

| Riesgo                                                           | Mitigación                                                            |
| ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| Diseñar el modelo relacional con documentación desfasada         | `T0` antes de `TV2-001`                                               |
| Que el sync entre en la `1.0.0` sin decidirlo                    | Resolver la decisión 1 antes de los contratos                         |
| PII de terceros en el servidor (documento, nacimiento, teléfono) | Clasificación, retención y permisos en `TV2-001`, antes del contrato  |
| Escrituras concurrentes sobre gastos, aportes o pagos            | Control de versión por agregado en el contrato; nunca last-write-wins |
