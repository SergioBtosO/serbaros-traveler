# Modelo de dominio (DDD ligero) de Traveler V1

> Estado: **Aceptado por el PO** el 25-nov-2026 (TVA-001/002; decisiones D-01 a D-18). El glosario y las reglas marcadas "PO" las tiene que validar el Product Owner.
> Criterio: hay **entidad** si existe identidad o ciclo de vida; hay **VO** si es un valor validado; hay **agregado** solo si una invariante exige consistencia transaccional sobre más de un objeto. Toda entidad persistida de forma independiente es una "raíz simple": un agregado de una entidad, sin pretensión de ser más.

## 1. Agregados en resumen

| Agregado | Contexto | Contenido | Invariantes que lo justifican |
|---|---|---|---|
| **Trip** | Trip Management | Definición, `Member[]`, `Origin[]`, `Group[]`, `MemberFieldsConfig` | RN-01, RN-02, RN-03 (el máximo sube con los integrantes), RN-06, RN-15 (orígenes únicos), RN-16 (quitar un origen limpia `livesIn`), RN-19 (grupo ≥1 integrante existente; fusión por conjunto igual), RN-11 |
| **TripPlan** | Planning | `Route[≤3]` con `Stop[]`, `agendaRouteId`, `editingRouteId`, `PaintedCountry[]`, `BudgetSettings`, `RouteStyle` | RN-22 (≤3 y nunca 0), RN-23, RN-25 (las referencias de ruta siempre válidas), RN-28, RN-30 (añadir una parada pinta su país: misma transacción), RN-31, RN-37 (cambiar el transporte borra la tarifa personalizada) |
| **CommonFund** | Finance | `closed`, `Contribution[]`, gastos pagados por el fondo | RN-61, RN-62, **D-04** y **D-15**: aportes y gastos del fondo se integran en el saldo de cada persona (en vivo con el fondo abierto o cerrado); el cierre, el déficit y la devolución deben ver un conjunto coherente y no contar dos veces el sobrante. Confirmado como agregado (S00) |

**Raíces simples** (sin invariante entre objetos): `BookingItem`, `BookingGate` (aprobación + checklist), `Payment`, `AgendaEntry`, `Experience`, `TravelerProfile`.

**Descartados como agregados**:

- un "Trip gigante" con reservas, agenda y finanzas: no hay invariante que lo exija y sería un punto de conflicto en V2.x;
- `Settlement`: es un cálculo, no un estado;
- `Notification`: es derivada;
- `Report`: es una proyección;
- `Schedule`: es derivado.

## 2. Glosario (lenguaje ubicuo, a validar)

| Término (UI) | Código | Contexto | Definición y notas |
|---|---|---|---|
| Viaje | `Trip` | Trip Mgmt | Unidad de planificación en grupo |
| Definición del viaje | `TripDefinition` | Trip Mgmt | Título, fechas, mín./máx., moneda base, meta y portada |
| **Integrante** | `Member` | Trip Mgmt | Persona del viaje (legacy: `tripMeta.travelers[]`). **No confundir con Viajero** |
| **Viajero** | `TravelerProfile` | Profile | Usuario local del dispositivo (legacy: `vjr_…`). "Viajero" también es un **rol** de integrante: término **ambiguo** (PO) |
| Organizador / "Líder" | `MemberRole.Organizer` | Trip Mgmt | No es un rol en V1 (D-23); se define en V2 |
| Origen | `Origin` | Trip Mgmt | Ciudad donde viven integrantes; no forma parte de la ruta |
| Grupo (por origen / personalizado) | `Group` / auto-grupo | Trip Mgmt | El grupo por origen es derivado; el personalizado se persiste (legacy: `subgroups`) |
| Datos solicitados | `MemberFieldsConfig` | Trip Mgmt | Obligatorio u opcional por campo (RN-11) |
| Personas efectivas | `HeadcountPolicy` | Trip Mgmt | **D-01**: regla única confirmados → registrados → mínimo en todo el producto; el reparto del Balance usa los registrados. Sustituye a los 4 criterios del legacy (RN-36, RN-06, 01 §9.3) |
| Plan de viaje | `TripPlan` | Planning | Rutas, países pintados y ajustes de presupuesto de un viaje |
| Ruta | `Route` | Planning | Secuencia de paradas; hasta 3 alternativas |
| **Ruta de agenda** | `agendaRouteId` | Planning | La que gobiernan Reservas, Agenda y Balance ("ruta activa" en AGENTS.md) |
| Ruta en edición | `editingRouteId` | Planning | La que se edita en el Planificador (legacy `activeRouteId`) |
| Parada / Destino | `Stop` | Planning | El destino es la 1ª parada (punto de encuentro) |
| Tramo | `Leg` | Planning | Entre dos paradas consecutivas; puede estar cortado (RN-29) |
| Trayecto propio | `OwnLeg` | Planning | Llegada o salida de un integrante desde su origen |
| Presencia | `Presence` | Planning | Qué integrantes están en cada parada (de la unión a la salida) |
| País pintado | `PaintedCountry` | Planning | País con categoría o color (RN-31) |
| Estilo de presupuesto | `BudgetTier` | Planning | Mochilero, Estándar o Confort |
| Presupuesto estimado / Meta / Presupuesto aprobado | `BudgetEstimate` / `BudgetGoal` / — | Planning / Trip / Booking | Tres conceptos distintos que la UI mezcla |
| Puerta de aprobación | `BookingGate` | Booking | 3 checks + `approved` |
| Reserva / gasto (partida) | `BookingItem` | Booking | Un único objeto (C3). Las categorías comida y otros son "solo gasto" |
| Gasto | `Expense` (VO) | Finance | Vista financiera de una partida: coste, pagador, participantes |
| Cuota, saldo neto, liquidación | `Share`, `NetBalance`, `Settlement` | Finance | RN-53, RN-57, RN-58 |
| Pago | `Payment` | Finance | Transferencia entre integrantes (RN-60) |
| Fondo común, aporte, cierre, devolución | `CommonFund`, `Contribution`, `close()`, `Refund` | Finance | RN-56, RN-61, RN-62 |
| Elemento de agenda | `ScheduleItem` | Agenda | Derivado: trayecto, noche de hotel, reserva o entrada propia |
| Entrada propia | `AgendaEntry` | Agenda | RN-48 |
| Experiencia | `Experience` | Agenda | Hecho, calificación 1–5, reseña y foto de un `ScheduleItem` (el término está **inferido** en 01) |
| Bitácora | `ActivityEntry` | Trip Mgmt (registro transversal) | Máx. 50 por viaje (RN-10) |
| Respaldo | `Backup` | Data Portability | Snapshot exportable o restaurable |

## 3. Shared kernel (VOs comunes, TS puro)

| VO | Reglas |
|---|---|
| `TripId`, `MemberId`, `RouteId`, `StopId`, `BookingItemId`, `PaymentId`… | Tipos marcados (*branded*) sobre UUID. `LegacyId` aparte (ADR-019) |
| `Currency` | `EUR`, `USD`, `COP` (RN-04); conjunto cerrado y extensible por ADR |
| `Money` | `amountMinor: bigint/number entero` + `Currency` (escala 2 para EUR, USD y COP, **D-13**). Sin sumar monedas distintas sin conversión explícita (ADR-018) |
| `ExchangeRateTable` | Versión, fecha y tasas desde EUR (`legacy-2026-11`: 1 / 1,08 / 4650) |
| `LocalDate` | `YYYY-MM-DD` sin zona. Las fechas de viaje y de la agenda |
| `DateRange` | `start ≤ end` (RN-02); los dos extremos son opcionales mientras sea "Fechas por definir" (RN-08) |
| `LocalTime` | `HH:mm` (agenda, RN-48) |
| `Instant` | UTC ISO (`createdAt`, `updatedAt`, `paidAt`) |
| `SafeUrl` | Solo `http:` o `https:` (ADR-016) |
| `FileRef` | `fileId`, MIME permitido, tamaño en bytes (ADR-017) |
| `GeoPoint` | lat ∈ [-90, 90] y lon ∈ [-180, 180] |
| `Result<T,E>`, `DomainError` | Errores esperados con código |

## 4. Modelo por contexto

### 4.1 Trip Management

- **Trip** (raíz): `id`, `definition` (`title` no vacío, RN-01; `dates: DateRange`, RN-02; `membersMin ≥ 1`, `membersMax ≥ membersMin`, ≤ 99, RN-03; `baseCurrency`; `budgetGoal?: {scope: person|group, amount: Money}`, RN-06; `cover?: FileRef`, RN-07), `members`, `origins`, `groups`, `fieldsConfig`.
- **Member** (entidad): `name` obligatorio; `personalData: PersonalData` (fecha de nacimiento, documento, ciudad, país, teléfono y correo, todos opcionales y sensibles, ADR-007); `role` (RN-13); `status` (`confirmado`, `pendiente` o `baja`; **D-16**); `color` (paleta de 8, RN-14); `travelerProfileId?`; `livesIn: OriginId | "destination" | none`; `itinerary: {joinStopRef?, leaveStopRef?, arrivalMode?, departureMode?, returnTo?}`. Los `StopRef` se referencian **por id** (C11).
- **Origin** (entidad): nombre único normalizado (RN-15), `GeoPoint?`, preferencias heredables por los integrantes (01 §5).
- **Group** (entidad): `name`, `types[]` (sin tipo es "Grupo"), `memberIds` (≥1 y todos existentes). Si el conjunto coincide con otro grupo, se fusionan los tipos (RN-19).
- **Comportamientos con invariante**:
  - `addMember` sube `membersMax` si se supera (RN-03);
  - `removeOrigin` deja a sus integrantes sin origen (RN-16);
  - `deactivateMember` (**D-16**, sustituye el borrado físico con referencias huérfanas de RN-20): si el integrante tiene referencias (o al solicitar baja), no se borra; pasa a estado `baja`, desaparece de nuevas asignaciones (pagador, participante o nuevo aporte) y conserva su historial, sus grupos y su saldo hasta que se liquide (puede recibir o hacer pagos de liquidación). Si no tiene referencias, puede eliminarse del agregado limpiando grupos.
- **Servicios**: `HeadcountPolicy` (un único punto para el criterio confirmados → registrados → mínimo, **decidido en D-01**; la meta de grupo deja de usar el máximo) y `AutoOriginGroups` (derivado: por origen, "Destino" y "Sin origen").
- **Pendientes del PO**: moneda bloqueada en borrador (RN-05, F-Q8). El "Líder" no es un rol en V1: el texto se sustituye por uno honesto (D-23, RN-12).

### 4.2 Planning

- **TripPlan** (raíz, id = `tripId`): `routes: Route[1..3]` (RN-22); `agendaRouteId` y `editingRouteId` siempre válidos (RN-25: al borrar la ruta de agenda pasa a la primera restante); `paintedCountries: Map<CountryKey, {category|color}>`; `budget: {tier, displayCurrency, customRates}`; `routeStyle` (preferencia visual).
- **Route** (entidad): `name` de 1 a 40 caracteres (si queda vacío se revierte, RN-23) y `stops[]`. Al duplicar una ruta se generan **StopIds nuevos** (C7).
- **Stop** (entidad): `place {name, countryKey, countryNameEs/En, GeoPoint}`, `nights ≥ 0` (2 por defecto; 0 si es la 1ª, RN-28), `transportFromPrev: TransportMode` (por defecto avión, o auto si está a menos de 450 km, RN-27), `connectedFromPrev`, `customRates?`. La repetición está permitida (RN-26).
- **Comportamientos**:
  - `addStop` pinta el país si la opción está activa (RN-30);
  - `setTransport` borra la tarifa personalizada del tramo (RN-37);
  - `toggleCountry` (RN-31);
  - `setAgendaRoute` emite `AgendaRouteChanged` (RN-24; la confirmación cuando "hay trabajo" la pide la presentación a partir de `GetBookingOverviewQuery`).
- **Servicios de dominio**:
  - `RouteMetrics`: Haversine, km que excluyen los tramos cortados (RN-29).
  - `BudgetEstimator`: tarifas por ciudad → país → defecto según estilo, comida × **días de estancia (noches + 1), decisiones D-02 y D-17** (el día extra se cobra con la tarifa de la **última parada** de la ruta aunque tenga 0 noches; un viaje de 0 noches cuenta 1 día; el legacy usa noches, RN-34), transporte por tabla o fórmula con multiplicadores 0,78/1,0/1,45 (RN-33, RN-35). Las tarifas personalizadas se guardan en la moneda en que se escriben y la conversión de subtotales se hace una sola vez con half-even (**D-13**, ADR-018).
  - `PresenceCalculator`: de la unión a la salida; la salida es la última aparición tras la unión; si falta el dato, la ruta completa, con aviso (RN-18).
- **Multiagregado**: `ConvertStopToOrigin` modifica TripPlan (quita la parada y, si era la 1ª, la siguiente pasa a ser el destino) y Trip (añade el origen) en una transacción (RN-17).
- **Pendiente del PO**: preset Eurotrip (F-Q16).

### 4.2.1 Implementación en S03 (TV1-020, TVA-006)

Código en `features/trips/domain`, `features/planning/domain` y `shared/kernel/domain`. Precisiones respecto a §4.1 y §4.2, todas de paridad con el legacy salvo que se indique:

- **Inmutable y funcional.** Cada comando recibe el agregado y devuelve `Result` con uno nuevo. Ninguno toca `meta`: el caso de uso llama a `touch` (hexagonal-architecture §7.1).
- **Códigos en inglés.** Roles `organizer | traveler | partner | guest`; estados `confirmed | pending | inactive` (`inactive` es la baja, D-16); tipos de grupo `couple | family | room | friends | group`; `livesIn: OriginId | 'destination' | null`. La traducción desde el legacy es del ACL del migrador.
- **RN-03.** El máximo sube cuando los integrantes **activos** lo superan, con tope de 99. Editar la definición no lo exige (el legacy tampoco).
- **RN-11.** No es retroactiva: solo se aplica al añadir o editar. El fixture v4 tiene integrantes sin el documento que el viaje exige.
- **D-16.** `removeMember` exige que el caso de uso indique si hay referencias externas (partidas, pagos, aportes). Si las hay, se ofrece la baja. Al borrar, los grupos que quedan vacíos desaparecen y los que quedan iguales se fusionan (RN-19).
- **RN-28.** Una parada nueva tiene 2 noches, también la 1.ª (`addCityPin`). La regla «0 en la 1.ª» solo vale al normalizar datos legacy sin `nights` (`defaultNightsWhenMissing`).
- **RN-30.** El país de la parada lo resuelve el catálogo geográfico y llega como opción de `addStop`. El dominio no conoce el atlas.
- **C7.** `validateTripPlan` rechaza `StopId` repetidos en el plan, también entre rutas. `duplicateRoute` pide un `StopId` nuevo por parada y devuelve el mapa original → copia.
- **Tarifas personalizadas.** Viven en cada parada (`Stop.customRates`, `Money` en la moneda en que se escriben, D-13), no en `budget`.

### 4.3 Booking

- **BookingGate** (raíz simple por viaje, clave `tripId`): `routeApproved`, `budgetApproved`, `membersConfirmed`, `approved`, `checklist: Task[]` (4 tareas por defecto). `approveAll()` marca los 3 checks y aprueba sin exigir 3/3 (RN-38, **D-42**: la presentación confirma antes indicando qué checks faltan); `reopen()` (RN-46); `invalidateRoute()` pone solo `routeApproved = false` y conserva `approved`, el checklist y las partidas (manejador de `AgendaRouteChanged`, RN-24/25, **D-43**).
- **BookingItem** (raíz simple): `category` (alojamiento, transporte, actividad, comida, otros); `title` obligatorio; `status` (pendiente, reservado, pagado; las altas manuales nacen "reservado", RN-43); `cost: Money ≥ 0`; `payer: MemberId | FUND | none`; `participants: {mode: manual|auto, ids}`; `dates?: DateRange`; `location`; `code` (localizador, sensible); `url?: SafeUrl`; `notes`; `source?: {kind: lodging|leg|ownLegArr|ownLegDep, stopRef, routeId}` con su `sourceKey`; `routeStopRef?`; `manuallyEdited: boolean` (**D-45**: se pone a `true` cuando el usuario edita coste o reparto de una partida generada; las altas manuales no se recalculan nunca).
- **Servicios**:
  - `RouteToBookingSync`: idempotente por `[tripId+sourceKey]` (índice no único: el legacy puede traer una clave repetida); añade las claves que faltan y no borra (RN-40, se conserva); solo alojamiento con noches > 0 y personas presentes (RN-42); **D-18**: coste y reparto usan **las mismas personas** (la regla única de `D-01` aplicada a los presentes en ese tramo: confirmados presentes → registrados presentes → mínimo; sustituye al legacy de RN-41 donde el coste ignoraba pendientes pero el reparto los incluía). **D-45**: si después cambian las personas (un pendiente se confirma), recalcula coste y reparto **solo** de las partidas generadas que siguen en `pending` y con `manuallyEdited = false`; las reservadas, pagadas o editadas no se tocan.
  - `ParticipantResolver`: manual > presencia > guardados > todos (01 §5; excluye integrantes en estado `baja` en nuevas asignaciones automáticas, `D-16`).
  - `BookingProgress`: (reservados + pagados) / total (RN-44). El KPI "Real" de Reservas sigue **D-14** (`reserved` o `paid` **con pagador**).
- **Observación de paridad**: las partidas de comida y otros no salen en las pestañas de Reservas (RN-45). Es una regla de presentación: se mantiene como paridad **asumida, pendiente de validación del PO** (`S05-decisiones-po.md`).

### 4.4 Agenda & Experiences

- **AgendaEntry** (raíz simple): `date: LocalDate` y `title` obligatorios, `time` (10:00 por defecto), `type` (actividad, comida, alojamiento, trayecto, nota), `location`, `notes` (RN-48).
- **Experience** (raíz simple, clave `[tripId+itemKey]`): `done`, `rating 1..5?` (RN-49), `review`, `photo?: FileRef` (comprimida a 960 px y 0,72, RN-50; el binario va a `FileStorage`, ADR-017). `itemKey` es la `ScheduleItemKey` serializada (`features/agenda/domain/schedule-item-key.ts`): `leg:<routeId>:<stopId>`, `night:<routeId>:<stopId>:<n>`, `booking:<bookingItemId>` o `entry:<entryId>`. Las del legacy (`leg_`, `hotel_`, `bk_`, `ent_`) se recalculan con el `idMap` al consumir el payload (B1).
- **Servicio** `ScheduleBuilder`: el calendario empieza en `startDate` (o hoy) y suma noches; la fecha de regreso **no** lo limita, pero si se pasa de ella se muestra un aviso (RN-47, **D-44**). Cruza las reservas por `routeStopRef` (y por `location` solo como fallback legacy, con aviso, 01 §9.9). Calcula el avance (RN-51) y la nota media (RN-49). Es derivado: no se guarda ni se cachea, así que agenda no se suscribe a `AgendaRouteChanged` en V1.

### 4.5 Finance

- **Expense** (VO que produce `ExpenseSource`): `{itemId, amount: Money, appliedRate?: AppliedExchangeRate, payer, participants, category, kind: 'actual' | 'planned'}`. **D-03 y D-14**: las partidas `reserved` o `paid` **con pagador** (integrante o fondo) son gasto real (`actual`); las `pending` **o sin pagador** (`none`) son gasto previsto (`planned`) hasta que alguien las pague. Esta distinción aplica en todo el producto, incluido el KPI "Real" de Reservas. Solo el gasto real entra en los saldos y la liquidación (el legacy cuenta todos los estados y suma sin repartir los sin pagador, RN-54/RN-55). **D-48**: `BookingItem` guarda `appliedRate` con la tabla vigente del viaje al registrar o confirmar coste; si falta (datos previos a S06), los gastos reales usan `legacy-2026-11`.
- **Payment** (raíz simple): `from ≠ to`, `amount > 0`, necesita ≥2 integrantes (RN-60); `appliedRate: AppliedExchangeRate` (D-48); `type` total o parcial (el importe pre-rellenado de pago "total" es el pendiente exacto, **D-13** R7); `date: LocalDate`; `method`; `receipt?: FileRef` (ADR-017, ≤ 5 MB imagen o PDF). Se permiten pagos hacia o desde integrantes en estado `baja` para liquidar su saldo (**D-16**). La moneda por defecto es la del presupuesto vigente (01 §9.12); se registra explícitamente en `Money`.
- **TripExchangeRates** (raíz por viaje, **D-48**): tabla propia `USD`/`COP` por `1 EUR` en fracciones exactas (`tripExchangeRates`); sin ella, el viaje usa `legacy-2026-11`. Cambiarla o restablecerla no mueve gastos ni pagos ya registrados.
- **CommonFund** (agregado, **D-04, D-15, D-51 y D-53**): `contribute(Contribution)` (RN-61; se permite con el fondo cerrado, como en el legacy; bloquea nuevos aportes de integrantes de baja D-16; cada aporte guarda `appliedRate`, D-48), `closeFund()` / `reopenFund()` (RN-62), `removeContribution` (con confirmación D-21 en presentación), `confirmContribution` (`pending` → `paid`, D-51) y `settleDeficit` (D-51/D-53: `pending-shares` crea aportes `pending` con `origin: 'deficit-share'`; `advanced-by` crea un aporte `paid` con `origin: 'deficit-advance'` marcado «cubre déficit», admitiendo integrantes de baja). **D-15 (saldo en vivo):** tanto con el fondo abierto como cerrado, los saldos individuales ya usan el *aporte imputado* (`aporte − parte proporcional del sobrante`, descontando el sobrante previsto). Si el fondo gasta más de lo aportado (**déficit**), el déficit se reparte proporcionalmente entre los aportantes según lo aportado y la UI muestra un aviso explícito.
- **Servicios**:
  - `SettlementCalculator` (puro): conversión única con redondeo **half-even** a céntimos antes de repartir y céntimo sobrante asignado uno a uno por orden de alta (**D-13**); reparto a partes iguales entre participantes (RN-53); los gastos sin pagador cuentan como previstos (**D-14**) y no se reparten (RN-55); los aportes imputados del fondo entran en el saldo individual y los gastos reales pagados por el fondo se reparten entre sus participantes (**D-04 y D-15**, sustituye a RN-56); el sobrante al cerrar se devuelve sin contarlo dos veces (ver casos de TV1-004); saldo = pagado + aporte imputado − cuota + enviados − recibidos (RN-57); modo greedy o uno a uno con umbral `SettlementTolerance` = 0,50 EUR (RN-58/59; los residuos por debajo de 0,50 € se muestran como "Saldado", **D-13**).
  - `FundRefundCalculator`: `computeFundStatement` calcula la devolución proporcional del sobrante o el reparto proporcional del déficit (`allocateByLargestRemainder` con `BigInt`, mayor resto sobre céntimos y desempate por orden de alta, **D-13, D-15**), incluye aportes `paid` y `pending` en `contributed` (D-51) e informa `unallocatedDeficit` si nadie aportó; `isRefundVisible` aplica el umbral > 0,50 EUR al cerrar (RN-62).
  - `GroupBalance`: suma de los saldos de los miembros.
- **Regla de V2.x**: nunca LWW sobre Payment, CommonFund ni BookingItem.

### 4.6 Profile

- **TravelerProfile** (raíz simple): `name` de 1 a 60 caracteres (RN-65), `createdAt`, `seenNotificationKeys` (RN-67). El tema es una preferencia aparte (`ThemePreferenceStore`, RN-70).
- **Renombrar** propaga el nombre a los integrantes con `travelerProfileId` en todos los viajes, a través de `LinkedMemberRenamer` (RN-65).
- **Cerrar sesión** y **borrar todo**: RN-68. Cerrar sesión borra solo el perfil (D-20); el alcance de borrar todo está pendiente (F-Q11).
- **Estadísticas**: países por las paradas de la ruta de agenda (RN-69, paridad) frente a países pintados (01 §9.11). Requiere validación.

### 4.7 Módulos sin dominio propio

- **Notifications**: la política `NotificationPolicy` (RN-66) es una función pura en `notifications/application`. Cubre los viajes que empiezan en 0–30 días, las reservas pendientes, los integrantes sin origen y los no confirmados, y la actividad (15 por viaje y 30 en total).
- **Reporting**: solo proyecciones.

## 5. Eventos de dominio (mínimos, in-process)

| Evento | Emisor | Consumidores | Justificación |
|---|---|---|---|
| `AgendaRouteChanged {tripId, routeId}` | TripPlan (lo publican `SetAgendaRoute` y `DeleteRoute` en su transacción) | BookingGate (`invalidateRoute`, D-43). Agenda no lo necesita en V1: su calendario es derivado | RN-24/25; evita el ciclo Planning↔Booking |
| *(Sin evento de baja en V1)* | — | — | Con **D-16** (`baja` lógica dentro de `Trip`), las referencias históricas se conservan y no hay reacciones cruzadas que ejecutar en V1; no se emite `MemberRemoved` |

No hay otros eventos. La bitácora no es un evento de dominio: la escribe cada caso de uso a través de `ActivityRecorder` (en código, `ActivityLog`, cierre de S04), guardando IDs y no nombres.

## 6. Reglas legacy: conservar, corregir o decidir

| Tratamiento | Reglas |
|---|---|
| **Conservar (paridad)** | RN-01–04, 06–11, 13–19, 21–23, 25–33, 35, 37, 39–44, 46–53, 55, 57–62, 65–67, 70 |
| **Corregir por ADR (no se replica)** | Borrado silencioso de portadas por cuota (02 §3.5) → ADR-013/017. Importación que reemplaza o sobrescribe (01 §7.3) → ADR-014. IDs de parada compartidos al duplicar (C7) → ADR-019. URL sin esquema validado, XSS → ADR-016. Recibos sin límite (RN-64) → ADR-017 |
| **Decidido en S00** | RN-34 → D-02/D-17, RN-36/RN-06 → D-01/D-18, RN-54 → D-03/D-14, RN-56/RN-62 → D-04/D-15, RN-20 → D-16, RN-04 → D-13 (`docs/agent-work/S00-decisiones-po.md`) |
| **Decidir con el PO** | RN-05 (F-Q8), RN-45 (paridad asumida, pendiente de validar), RN-68 (F-Q11), RN-69. Decididas en S02: RN-12 (D-23), RN-10/52/63 (D-21, confirmar siempre), RN-68 cerrar sesión (D-20). Decididas en S05: RN-38 (D-42), RN-24 (D-43), RN-47 (D-44), RN-40/41 recálculo (D-45) |

## 7. Correspondencia legacy → modelo (para el ACL)

| Legacy | Modelo |
|---|---|
| `trip.tripMeta.{title,startDate,endDate,membersMin/Max,baseCurrency,estimatedBudget,coverImage}` | `Trip.definition` (portada → `FileRef`) |
| `tripMeta.travelers[]` | `Trip.members` (`viajeroId` → `travelerProfileId`; `joinCity`/`leaveCity` → `StopRef` resuelto contra la ruta de agenda) |
| `tripMeta.origins[]`, `memberFieldsConfig` | `Trip.origins`, `Trip.fieldsConfig` |
| `booking.subgroups[]` | `Trip.groups` |
| `routes[]`, `agendaRouteId`, `activeRouteId`, `selectedCountries`, `budgetTier`, `budgetCurrency`, `routeConfig`, `showRoutes` | `TripPlan` (`pinnedCities` del viaje se descarta: es derivado) |
| `booking.{approved, routeApproved, budgetApproved, membersConfirmed, checklist}` | `BookingGate` |
| `booking.items[]` | `BookingItem` (`sourceId` → `source` + `sourceKey`; `payerId "__fund__"` → `FUND`) |
| `booking.payments[]`, `booking.fund` | `Payment`, `CommonFund` |
| `agenda.entries[]`, `agenda.meta{clave}` | `AgendaEntry`, `Experience` (clave recalculada con `idMap`) |
| `history[]` | `ActivityEntry` (el mensaje legacy se conserva como texto; los nuevos son plantilla + IDs) |
| `serbaros_traveler_profile_v1` | `TravelerProfile` (sujeto a T-Q3) |
