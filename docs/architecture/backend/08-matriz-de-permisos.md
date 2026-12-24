# Backend V1: matriz de permisos

> **Aceptado** por el PO el 22-dic-2026 con ADR-026 (`TV2-003`, `D-101`). Concreta `D-84` y `D-89` a `D-94`. `plan.my-view` quedó cerrada con `D-103`. Las rutas de cada operación están en [09](09-convenciones-api-y-transicion.md#3-trazabilidad).

## 1. Cómo se aplica

1. **Sin sesión válida:** `401`.
2. **Sin membresía en el viaje:** `404`, exista o no.
3. **Con membresía, sin la capacidad:** `403`.
4. **Con la capacidad:** se aplican después las reglas del dominio (puerta `D-70`, versiones, saldos).

- Cada caso de uso declara **una** capacidad (`BR-6`). La matriz es una tabla de datos en `access/domain` (`Permissions`), no condiciones repartidas por el código. `ContractDocsTest` la compara con este documento.
- El rol se lee en la misma transacción que la escritura. No se guarda en caché.
- `Member.role` («Organizador», «Invitado»…) no concede nada.
- La interfaz oculta lo que no se puede hacer, pero quien decide es la API.

## 2. Matriz

**O** = `owner`, **E** = `editor`, **V** = `viewer`. «Propio» significa registrado por esa cuenta.

### Cuenta (sin viaje)

| Capacidad           | Operaciones                                                                                                            | Quién             |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------- |
| `account.self`      | Ver y cambiar su nombre, notificaciones vistas, sesiones, consultar el efecto de borrar su cuenta (`D-109`) y borrarla | La propia persona |
| `trip.create`       | `CreateTrip`, `ImportTrip` y consultar el estado de su propia subida                                                   | Cualquier cuenta  |
| `places.search`     | `SearchPlacesQuery` por el proxy                                                                                       | Cualquier cuenta  |
| `invitation.accept` | Ver y aceptar una invitación con su token                                                                              | Cualquier cuenta  |

### Viaje e integrantes

| Capacidad           | Operaciones                                                                                                    | O   | E   | V   | Origen         |
| ------------------- | -------------------------------------------------------------------------------------------------------------- | --- | --- | --- | -------------- |
| `trip.read`         | Viaje, plan, reservas, agenda, gastos, pagos, fondo, balance, tasas, bitácora y archivos                       | Sí  | Sí  | Sí  | `D-84`         |
| `trip.export`       | `ExportTripReport`, `ExportBackup`; sin PII de terceros salvo `owner`                                          | Sí  | Sí  | Sí  | `D-100`        |
| `trip.duplicate`    | `DuplicateTrip`                                                                                                | Sí  | Sí  | Sí  | `D-89`         |
| `trip.define`       | `UpdateTripDefinition`, `SetTripCover`, `ConfigureMemberFields`                                                | Sí  | No  | No  | `D-90`         |
| `trip.budget-goal`  | `UpdateBudgetGoal` (en la app, `SetBudgetGoal`)                                                                | Sí  | Sí  | No  | `D-90`         |
| `trip.people`       | `AddMember`, `UpdateMember`, `SetMemberStatus`, `DeactivateMember`, `RemoveMember`, `SaveGroup`, `RemoveGroup` | Sí  | No  | No  | `D-84`, `D-90` |
| `trip.origins`      | `AddOrigin`, `UpdateOrigin`, `RemoveOrigin`, `SetResidents`                                                    | Sí  | No  | No  | `D-90`         |
| `personal-data.own` | Leer, cambiar y borrar la ficha vinculada a su cuenta (`D-110`)                                                | Sí  | Sí  | Sí  | `D-84`         |
| `personal-data.any` | Leer, cambiar y borrar cualquier ficha                                                                         | Sí  | No  | No  | `D-84`         |
| `activity.clear`    | `ClearTripActivity`, `ClearSummaryActivity`                                                                    | Sí  | No  | No  | `D-100`        |
| `trip.delete`       | `DeleteTrip`                                                                                                   | Sí  | No  | No  | `D-84`         |

### Acceso

| Capacidad           | Operaciones                                                                        | O   | E   | V   | Origen  |
| ------------------- | ---------------------------------------------------------------------------------- | --- | --- | --- | ------- |
| `membership.read`   | Ver quién tiene acceso y con qué rol                                               | Sí  | Sí  | Sí  | `D-100` |
| `membership.manage` | Invitar, revocar, cambiar rol, nombrar co-`owner`, expulsar                        | Sí  | No  | No  | `D-84`  |
| `membership.link`   | Proponer, confirmar o rechazar un vínculo entre cuenta e integrante, y desvincular | Sí  | No  | No  | `D-91`  |
| `membership.leave`  | Salir del viaje. El último `owner` no puede                                        | Sí  | Sí  | Sí  | `D-100` |

### Plan y presupuesto

| Capacidad           | Operaciones                                                                                                                                                                                                                                                                                                 | O   | E   | V   | Origen  |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- | --- | --- | ------- |
| `plan.edit`         | `CreateRoute`, `RenameRoute`, `DeleteRoute` (si no es la de agenda), `AddRouteStop`, `MoveRouteStop`, `RemoveRouteStop`, `SetStopNights`, `SetStopTransport`, `SetLegConnection`, `ToggleCountry`, `ClearMap`, `UpdateRouteStyle`, `SetBudgetSettings`, `SetCustomRate`, `ResetCustomRates`, `SetFreeStays` | Sí  | Sí  | No  | `D-84`  |
| `plan.agenda-route` | `SetAgendaRoute`; `DeleteRoute` **si es la ruta de agenda**                                                                                                                                                                                                                                                 | Sí  | No  | No  | `D-84`  |
| `plan.my-view`      | `SelectEditingRoute`: la ruta en edición es de cada persona                                                                                                                                                                                                                                                 | Sí  | Sí  | Sí  | `D-103` |

### Reservas y agenda

| Capacidad            | Operaciones                                                                                                                   | O   | E   | V   | Origen         |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --- | --- | --- | -------------- |
| `bookings.edit`      | `SaveBookingItem`, `CreateBookingExpense`, `CycleBookingStatus`, `DeleteBookingItem`, `SyncRouteBookings`, recibos            | Sí  | Sí  | No  | `D-84`         |
| `bookings.checklist` | `UpdateChecklist`                                                                                                             | Sí  | Sí  | No  | `D-90`         |
| `bookings.gate`      | `SetGateCheck`, `ApproveBookingGate`, `ReopenBookingGate`                                                                     | Sí  | No  | No  | `D-84`, `D-90` |
| `agenda.edit`        | `AddAgendaEntry`, `UpdateAgendaEntry`, `RemoveAgendaEntry`, `UpdateExperience`, `SetExperiencePhoto`, `RemoveExperiencePhoto` | Sí  | Sí  | No  | `D-84`         |

### Dinero

| Capacidad           | Operaciones                                                          | O   | E           | V   | Origen         |
| ------------------- | -------------------------------------------------------------------- | --- | ----------- | --- | -------------- |
| `money.record`      | `RegisterPayment`, `Contribute`, `ConfirmContribution`, comprobantes | Sí  | Sí          | No  | `D-84`, `D-90` |
| `money.delete`      | `DeletePayment`, `DeleteContribution`                                | Sí  | Solo propio | No  | `D-90`         |
| `money.settle-fund` | `SetFundClosed`, `SettleFundDeficit`                                 | Sí  | No          | No  | `D-84`, `D-90` |
| `money.rates`       | `SetTripExchangeRates`, `ResetTripExchangeRates`                     | Sí  | No          | No  | `D-84`         |

**Solo locales, sin permiso en la API:** tema, respaldos, restauración, datos legacy y `EraseAllData`, que borra el dispositivo y no la cuenta.

**Los archivos no tienen capacidad propia.** Se leen con `trip.read` y se suben o borran con la de la entidad a la que pertenecen: la portada con `trip.define`, un recibo con `bookings.edit` o `money.record`, una foto con `agenda.edit`.

## 3. Reglas que la tabla no muestra

- **«Propio» en pagos y aportes.** Se compara con `created_by`. **El modelo de `TV2-001` no lo guardaba en los aportes**; se añade a `fund_contribution`. Si es nulo, porque la cuenta se borró, solo puede borrarlo un `owner`.
- **En un viaje subido**, todo figura como registrado por quien lo subió, que es `owner`.
- **`DeleteRoute` declara `plan.edit`** y comprueba además `plan.agenda-route` si la ruta es la de agenda. Es la única operación con una segunda capacidad según el estado.
- **El correo de un miembro** solo lo ve un `owner`, y solo mientras ese miembro tiene un vínculo pendiente (`proposed_member_id`). Confirmar o rechazar lo oculta. Vale igual al vincular a mano después (`D-91`, `D-99`; [07, §5](07-identidad-y-sesiones.md#estado-del-vínculo)). `membership.read` muestra nombre y rol.
- **Un `editor` cambia el saldo indirectamente.** Puede editar cualquier gasto, y eso mueve el balance. Es lo que dice `D-84`. Queda en la bitácora.
- **Borrar un gasto ajeno** lo permite `D-84` a un `editor`; un pago ajeno, no (`D-90`).
- **Sin `owner` no se queda ningún viaje.** Salir, expulsar o bajar de rol se comprueba con `TripLock`.
- **`ConvertStopToOrigin`** no se expone en la API: está retirado de la interfaz (`D-74`). Si vuelve, exige `trip.origins`.
- **`RenameLinkedMembers`** no existe en los viajes con cuenta (`D-100`). Se basa en `travelerProfileId`, que el servidor no guarda, y dejaría a un `viewer` cambiar el viaje. El nombre de la cuenta y el del integrante son independientes; el segundo lo cambia un `owner`. RN-65 sigue igual en los viajes locales.

## 4. Pruebas

- **Se generan desde la tabla y el contrato** (`TripPermissionsTest`): una operación nueva entra sola al tener controlador.
- **Qué prueban:** cada operación con `owner`, `editor`, `viewer`, un miembro de otro viaje, un antiguo miembro y sin sesión. Un caso de uso sin capacidad hace fallar la CI.
- **Ids cruzados:** `tripId` propio con el id de una entidad de otro viaje.
- **Casos por estado:** borrar la ruta de agenda como `editor`; borrar un aporte ajeno, propio y sin autor.
- **PII:** ninguna respuesta a un `editor` o `viewer` contiene datos de otra ficha, tampoco al exportar o duplicar.
- **Dos `owner` se quitan a la vez:** uno de los dos falla.

### En la app (`TV2-021`)

La app llama a estos roles **«Gestión del viaje»**: `owner` «Administra», `editor` «Colabora» y `viewer` «Consulta». `Member.role` se muestra como **«Tipo de integrante»** y no concede nada (`D-136`).

`app/src/app/shared/kernel/domain/trip-permissions.ts` repite la matriz solo para no ofrecer lo que la API va a rechazar; quien decide es la API. `npm run check:cases` la compara con §2 en la CI. En el E2E `shared-trips.spec.ts`, un `viewer` pulsa todo lo que ve en cada pantalla y no debe salir ningún cambio, salvo su ruta en edición (`plan.my-view`).

## 5. Para `TV2-002`

Hecho: cada operación de [`traveler-v1.yaml`](../../../api/openapi/traveler-v1.yaml) declara su capacidad en `x-traveler-capability` y sus respuestas `401`, `403` y `404`. Así los tests pueden comparar el contrato con esta matriz. `trip.export` no tiene operación: el archivo se genera en la app (`D-108`).
