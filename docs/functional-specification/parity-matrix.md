# Matriz de paridad funcional (`legacy/index.html` → Traveler V1)

> **Estado:** Borrador para validación (S00 / cierre documental hacia `docs/functional-specification/parity-matrix.md`).
> **Fuente legacy:** `legacy/index.html` (SHA-256 `5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001`).
> **Fuentes normativas:** `docs/analysis/01-functional-inventory.md` (`P01–P28`, `M01–M12`, `RN-01–RN-70`), `docs/agent-work/S00-decisiones-po.md` (`D-01–D-19`), `docs/architecture/domain-model.md` y `docs/architecture/decisions/ADR-*.md`.
> **Tratamientos:**
> - **Paridad:** se mantiene el comportamiento verificado del legacy.
> - **Cambio aprobado (`D-xx`):** modificación funcional aprobada por el Product Owner.
> - **Corregido (`ADR-xxx`):** corrección técnica/seguridad o comportamiento `D1c` que no se replica.
> - **Pendiente PO (`F-Qx`/`T-Qx`):** decisión diferida al arranque del sprint destino.

---

## 1. Pantallas y subvistas (`P01–P28`)

| ID | Pantalla / Subvista | Contexto / Módulo | Sprint | Tratamiento | Estado |
|---|---|---|---|---|---|
| `P01` | Portada / onboarding (sin perfil) | `profile` | S02 (`TV1-016`) | Paridad (sin datos reales ni `DEFAULT_USER_BACKUP`, `ADR-007`) | Parcial (S02: portada, formulario x2 y perfil en IndexedDB. S03, D-30: aviso de datos de la versión anterior también en la portada; sin migración automática del perfil legacy) |
| `P02` | Dashboard · Inicio | `reporting` | S02 (`TV1-017`) | Paridad de KPIs (5 tarjetas, recientes máx. 4) | Hecho con datos reales de trips y planning (S03, TV1-017: `TripsMetricsSource` y tarjeta reciente del legacy, m5). Coste estimado por persona y del grupo desde S04 (TV1-030 PR 2): por persona de la ruta de agenda en EUR, con el estilo del plan, × personas efectivas (D-01). El gasto real llega en S06 |
| `P03` | Dashboard · Viajes | `reporting` / `trips` | S02 (`TV1-017`), S03 | Paridad con cambio `D-21` (confirmar siempre al eliminar, `ADR-013`) | Hecho (S03, TV1-021: tarjeta del legacy con editar, duplicar con IDs nuevos y eliminar con confirmación; importes estimados a 0 hasta S04/S06) |
| `P04` | Dashboard · Finanzas | `reporting` | S02 (`TV1-017`), S06 | Paridad + precisión `Money` (`D-13`, `ADR-018`) | Pendiente (S02: solo el estado vacío) |
| `P05` | Dashboard · Estadísticas | `reporting` | S02 (`TV1-017`), S06 | Paridad (pendiente decisión `chart` vs CSS/D3, informe 03) | Pendiente (S02: solo el estado vacío) |
| `P06` | Notificaciones | `notifications` | S02 (`TV1-019`) | Paridad (política `RN-66/67` sin gateway en V1, C6) | Hecho para trips (S03, TV1-019: `TripsAlertSource` con viajes reales y destino correcto, con E2E); reservas pendientes y bitácora en S05 |
| `P07` | Perfil | `profile` / `data-portability` | S02 (`TV1-018`), S03 | Cambio `D-11` (`ThemePort`); cerrar sesión con paridad `D-20`; pendiente `F-Q11` | Parcial (S03: acceso a «Respaldo y datos» con exportar, importar, restaurar y borrar todo; KPI del Viajero pendientes) |
| `P08` | Planificador · Resumen | `planning` / `trips` | S04 (`TV1-028/029`) | Paridad (preparación 0/3, cuenta regresiva, bitácora) | Hecho (S04, cierre, D-38: subpestaña «Resumen» del Planificador con su URL; estado temporal (RN-08), «Preparación del viaje» 0/3 con enlace a cada sección (RN-09), «Definición y reglas» con «Configurar» e «Historial de cambios» (RN-10). Mira la ruta de agenda (C2)) |
| `P09` | Planificador · Definición | `trips` | S03 (`TV1-020`) | Paridad (`MemberFieldsConfig`, `ADR-007`) | Parcial (S03, TV1-020: `MemberFieldsConfig` y definición en el dominio; pantalla del Planificador en S04) |
| `P10` | Planificador · Rutas | `planning` | S04 (`TV1-027/028`) | Paridad (≤3 rutas, `agendaRouteId` / `editingRouteId`, C2) | Hecho (TV1-027: buscador de ciudades con lista rápida y Nominatim, añadir, reordenar, noches y quitar paradas de la ruta en edición, «Pintar el país al añadir». TV1-028 (PR de rutas): barra de rutas con hasta 3, ruta vacía o duplicada con `StopId` nuevos, renombrar, elegir la que se edita y la de agenda, eliminar con confirmación (D-21); transporte de cada tramo con sus km, cortar y reconectar (RN-29) y «Repetir» una parada. «Ver ruta» y «Ajustar línea» (trazado, estilo de trazo, grosor, altura del arco, color único, por transporte o por parada, y opacidad), que se guardan en el plan. TV1-029 (PR de orígenes): «Añadir ciudad como: Parada / Origen», tarjeta «Orígenes y destino» con la ventana M08 (dónde se unen y dejan la ruta, en qué llegan y regresan, y quién vive allí) y quitar con confirmación, «Convertir en origen» de cada parada, y las casas de los orígenes en el mapa con su línea punteada. Pendiente: la confirmación «hay trabajo» al cambiar la agenda (cuando existan Reservas y Agenda, S05)) |
| `P11` | Planificador · Integrantes | `trips` | S03 (`TV1-020`) | Cambio `D-16` (estado `baja`) + `StopId` (C11) | Hecho (S04, TV1-029 PR 1: subpestaña «Integrantes» del Planificador con su URL; alta y edición con datos personales según los campos solicitados, confirmado/pendiente, baja (D-16) y reactivación como pendiente (D-32), borrado con confirmación (D-21) y «Campos». PR 2: «Recorrido de esta persona» sobre las paradas de la ruta de agenda (C11) y «Vive en» / «Sin origen» en cada tarjeta. PR 3: resumen del recorrido en cada tarjeta con los avisos de RN-18. Las tarjetas de viaje y las notificaciones enlazan a `planificador/integrantes` (M1 de la second review de S04)) |
| `P12` | Planificador · Grupos | `trips` | S03 (`TV1-020`) | Paridad (`AutoOriginGroups` + `Group` personalizado) | Hecho (S04, TV1-029 PR 3: subpestaña «Grupos» con «Por origen» (cada origen con su gente y su tramo de ruta, el destino y «Sin origen») y «Personalizados» con tipos, fusión de grupos con las mismas personas (RN-19) y eliminar con confirmación. Los orígenes se editan en «Mapa y rutas») |
| `P13` | Planificador · Presupuesto | `planning` | S04 (`TV1-030`) | Cambios `D-01`, `D-02`, `D-13`, `D-17` (casos `PRE-01..04`) | Hecho (S04, TV1-030. PR 1: subpestaña «Presupuesto» del Planificador con su URL; estilo Mochilero/Estándar/Confort, moneda EUR/USD/COP, resumen por persona de la ruta en edición (hospedaje con media por noche, comida por días con el día extra, transporte con sus tramos y total) y desglose por parada y tramo con tarifas personalizadas editables y «Restablecer». PR 2: «Total grupo (N confirmados / N viajeros / mín. N pers.)» con HeadcountPolicy y meta de grupo o por persona con barra, porcentaje y disponible/exceso, y enlace a «Editar viaje». Casos PRE-01 a PRE-04 y PER-01 en tests. Cierre de S04 (D-39): aviso de que Inicio y Mis viajes estiman con la ruta de agenda y en euros) |
| `P14` | Mapa del Planificador | `planning` (`presentation/map`) | S04 (`TV1-025..027`) | Cambio `D-10` / `ADR-004` (solo D3 encapsulado, sin CDN) | Hecho. TV1-025/026 hechas: mapa D3 con atlas autoalojado, Natural Earth, Mercator y globo, zoom de 1 a 18 con botones, rueda y pellizco, y globo que gira con ratón y dedo. TV1-027 (PR de países): pincel con las cuatro categorías y color personalizado, pintar, recolorear y desmarcar desde el mapa (RN-31), tooltip con ratón, nombres en español (también «Chipre del Norte» y «Macedonia del Norte», que el legacy dejaba en inglés) y lista de países con buscador y pestañas Todos/Pintados (la del legacy está oculta en la v33; aquí es la vía accesible con teclado). TV1-027 (PR de ciudades): pines de las paradas de la ruta en edición, agrupados por lugar con anillo y números si se repite (RN-26), tooltip con ratón y ocultos en la cara oculta del globo. TV1-028 (PR de líneas): líneas de la ruta en edición en arco (con ida y vuelta separadas), geodésica o recta, flecha de dirección e insignia con el color del transporte y su tooltip; en el globo, geodésicas. Cierre de S04 (D-38): tocar un pin centra el mapa (gira el globo o acerca a ×5,5, legacy `focusCity`) y la insignia de cada tramo lleva el icono de lucide de su medio, dibujado sin `innerHTML`; los pines muestran el cursor de pulsar. El pellizco en dispositivo físico pasa a S07 (D-41) |
| `P15` | Reservas · Puerta de aprobación | `bookings` | S05 (`TV1-031`) | Paridad (pendiente `F-Q1`: exigir 3/3) | Pendiente |
| `P16` | Reservas · Resumen | `bookings` | S05 (`TV1-031`) | Cambio `D-03` y `D-14` (KPI Real excluye `pending` y sin pagador) | Pendiente |
| `P17` | Reservas · Alojamientos | `bookings` | S05 (`TV1-032`) | Paridad | Pendiente |
| `P18` | Reservas · Transportes | `bookings` | S05 (`TV1-032`) | Paridad | Pendiente |
| `P19` | Reservas · Actividades | `bookings` | S05 (`TV1-032`) | Paridad | Pendiente |
| `P20` | Reservas · Por destino | `bookings` | S05 (`TV1-032`) | Paridad | Pendiente |
| `P21` | Agenda · Hoy/Día | `agenda` | S05 (`TV1-033`) | Paridad (`DayTimeline` propio en `shared/ui`) | Pendiente |
| `P22` | Agenda · Semana | `agenda` | S05 (`TV1-033`) | Paridad (`WeekGrid` propio en `shared/ui`) | Pendiente |
| `P23` | Agenda · Mes | `agenda` | S05 (`TV1-033`) | Paridad (`calendar` Zard + franjas por destino) | Pendiente |
| `P24` | Agenda · Calificaciones | `agenda` | S05 (`TV1-033`) | Paridad | Pendiente |
| `P25` | Balance · Liquidar | `finance` | S06 (`TV1-035`) | Cambios `D-03`, `D-04`, `D-13..D-16` (casos `BAL-*`, `LIM-*`) | Pendiente |
| `P26` | Balance · Control de gastos | `finance` | S06 (`TV1-035`) | Cambios `D-03`, `D-13`, `D-14` | Pendiente |
| `P27` | Balance · Fondo común | `finance` | S06 (`TV1-036`) | Cambios `D-04`, `D-13`, `D-15` (casos `FON-01..04`) | Pendiente |
| `P28` | Balance · Grupos | `finance` | S06 (`TV1-036`) | Paridad + integración saldo V1 (`D-04`) | Pendiente |

---

## 2. Modales y diálogos (`M01–M12`)

| ID | Modal / Diálogo | Contexto / Módulo | Sprint | Tratamiento | Estado |
|---|---|---|---|---|---|
| `M01` | Confirmación "Limpiar todo el mapa" | `planning` | S04 | Paridad (`ZardAlertDialog`) | Hecho (S04, cierre, D-38: «Limpiar todo el mapa» en el panel del Planificador con `tr-confirm-dialog` (D-21); `ClearMap` desmarca los países y vacía la ruta en edición, como el legacy; las demás rutas, los orígenes y los integrantes no cambian. Con el mapa ya limpio solo avisa «El mapa ya está limpio», sin diálogo, como el legacy; resolución del cierre de S04, m2) |
| `M02` | Define tu viaje / Editar tu viaje | `trips` | S02/S03 | Paridad + cambio `D-25` (moneda base siempre editable, con aviso); modal enlazable en el outlet `modal` | Parcial (S03, TV1-021: título, fechas, mín./máx., moneda y meta; pendientes la portada con `FileStorage` y los integrantes del borrador) |
| `M03` | Datos del integrante | `trips` | S03 | Paridad + `PersonalData` opcional (`D-07`) + `StopId` (`C11`) | Hecho (S04, TV1-029 PR 1: alta y edición del integrante en «Integrantes» con datos personales opcionales (D-07) según los campos solicitados (RN-11), estado y baja; el recorrido usa `StopId` de la ruta de agenda (C11)) |
| `M04` | Reserva / gasto | `bookings` / `finance` | S05/S06 | Paridad (`BookingItem` único, C3; `SafeUrl` `ADR-016`) | Pendiente |
| `M05` | Registrar pago | `finance` | S06 | Cambio `D-13` (pre-rellenado exacto `R7`; comprobante `ADR-017`) | Pendiente |
| `M06` | Aportar al fondo común | `finance` | S06 | Paridad (`Money > 0`) | Pendiente |
| `M07` | Nuevo / editar grupo | `trips` | S03 | Paridad | Hecho (S04, TV1-029 PR 3: nuevo y editar grupo personalizado en «Grupos», con tipos y fusión de grupos con las mismas personas (RN-19)) |
| `M08` | Origen | `trips` / `planning` | S03/S04 | Paridad + `StopId` (`C11`) | Hecho (S04, TV1-029 PR 2: ventana «Origen» desde «Mapa y rutas», con dónde se une y deja la ruta (paradas de la ruta de agenda, C11), cómo llega y regresa y quién vive allí) |
| `M09` | Nueva actividad del día | `agenda` | S05 | Paridad | Pendiente |
| `M10` | Calificar y reseñar | `agenda` | S05 | Paridad + foto en `FileStorage` (`ADR-017`) | Pendiente |
| `M11` | Lightbox de foto | `agenda` | S05 | Paridad (dialog + `blob:` `ADR-016/017`) | Pendiente |
| `M12` | `askConfirm` genérico | `shared/ui` | S02 | Cambio `D-21` (`ConfirmDialogComponent` declarativo sobre `alert-dialog` de Zard, sin `ZardAlertDialogService`) | Hecho (S02: `tr-confirm-dialog` en `shared/ui/confirm-dialog`) |

---

## 3. Reglas de negocio (`RN-01–RN-70`)

| Rango / ID | Resumen de regla | Contexto | Sprint | Tratamiento | Estado |
|---|---|---|---|---|---|
| `RN-01`–`RN-03` | Título obligatorio, `start ≤ end`, min/max integrantes (auto-sube max) | `trips` | S03 | Paridad (mensaje del legacy «La fecha de regreso no puede ser anterior al inicio»; tope 99) | Hecho (S03: `createTripDefinition`/`addMember` en TV1-020; validados en M02 y E2E en TV1-021) |
| `RN-04` | Monedas `EUR`, `USD`, `COP` con tasas fijas | `shared/kernel` | S03/S04/S06 | Cambio `D-13` / `ADR-018` (`Money` escala 2, half-even, tarifas en moneda escrita, 2 dec. EUR/USD y 0 COP) | Parcial (S03: `Currency` y `Money` en unidades menores en el kernel (D-13, ADR-018); conversión y tasas en S04/S06. S04, TV1-030: `convertMoney` con la tabla `legacy-2026-11` (1 EUR = 1,08 USD = 4650 COP) en fracciones exactas y un solo redondeo half-even, y `formatMoney` con el formato de los fixtures) |
| `RN-05` | Bloqueo de moneda base en "borrador" | `trips` | S03 | Cambio aprobado `D-25` (se puede cambiar siempre, con recálculo y aviso; la meta conserva su moneda) | Hecho (S03: `UpdateTripDefinition` devuelve `baseCurrencyChanged`, M02 avisa y hay E2E. S04, TV1-030 PR 2: con D-33 la meta en la base anterior se convierte y M02 avisa del nuevo importe) |
| `RN-06` | Meta de presupuesto por persona o grupo | `trips` / `planning` | S04 | Cambio `D-01` (meta de grupo usa `HeadcountPolicy`, no `membersMax`; caso `PRE-03`) | Hecho (S04, TV1-030 PR 2: `goalProgress` en planning; la meta de grupo usa las personas de HeadcountPolicy, PRE-03; con D-33 la meta en la moneda base anterior se convierte al cambiarla) |
| `RN-07` | Portada JPEG 1280×800 máx., calidad 0,8 | `trips` / `kernel` | S03 | Corregido `ADR-017` (`Blob` en `FileStorage`, límite de entrada, sin borrado silencioso) | Parcial (S03: las portadas legacy se conservan en `legacyPayloads`, sin borrado silencioso; `FileStorage` con Blob pendiente, ADR-017) |
| `RN-08`–`RN-09` | Estado temporal y preparación 0/3 indicativa | `planning` / `trips` | S04 | Paridad | Hecho (S04, cierre: `tripTimeStatus` en el Resumen: «Faltan N días» (o «Falta 1 día»), «Viaje en curso», «Viaje finalizado» o «Fechas por definir»; RN-09: `tripReadiness` con ruta ≥ 2 paradas, presupuesto > 0 y algún confirmado, solo indicativa) |
| `RN-10` | Bitácora máx. 50 entradas; borrar sin confirmar | `trips` | S03 | Paridad de límite (sin PII `ADR-007`); cambio aprobado `D-21` (confirmar al borrar) | Hecho (S04, cierre: `ActivityLog` con la tabla `activity` (v4), 50 entradas por viaje, y los textos del legacy en rutas, presupuesto, integrantes, grupos, orígenes y definición; los integrantes se citan por id y se resuelven al leer (ADR-007). El historial legacy importado se muestra sin reescribirlo y el respaldo exporta las dos partes. «Borrar historial» confirma (D-21) y oculta lo importado sin borrarlo. Reservas, Agenda y Balance anotarán en S05–S06) |
| `RN-11` | `MemberFieldsConfig` obligatorio/opcional | `trips` | S03 | Paridad + `D-07` (`PersonalData` opcional por defecto) | Hecho (S04, TV1-029: «Campos» con obligatorio u opcional por dato; el formulario marca cada campo y el dominio valida) |
| `RN-12` | Texto "Solo el Líder ve estos datos" sin control | `trips` | S02/S03 | Cambio aprobado `D-23` (texto honesto sin roles en V1) | Hecho (S04, TV1-029: «Estos datos se guardan solo en este dispositivo. No entran en el respaldo salvo que marques «Incluir datos personales de los integrantes» al exportarlo.», en la pantalla, el formulario y «Campos») |
| `RN-13`–`RN-19` | Roles, paleta 8 colores, orígenes únicos, convertir parada, presencia, grupos | `trips` / `planning` | S03/S04 | Paridad (`StopId` sustituye a nombre de parada en `C11`) | Hecho (S03: roles, colores, orígenes únicos (RN-15), quitar origen (RN-16) y grupos (RN-19) en el dominio. S04, TV1-029: convertir parada (RN-17), residentes de cada origen y presencia por ruta (`travelerSpan` y `routePresence`, RN-18). Reservas (S05) consumirá la presencia) |
| `RN-20` | Eliminar integrante sin confirmar ni limpiar referencias | `trips` | S03/S06 | Cambio `D-16` (estado `baja`, conserva historial/saldo, sin nuevas asignaciones; caso `LIM-01`) | Parcial (S03: baja `D-16` en el dominio, sin nuevas asignaciones; efectos en saldos con S06) |
| `RN-21` | Migración V30 de orígenes | `data-portability` | S03 | Paridad en ACL `LegacyFormatReader` | Hecho (S03: `migrateV30Origins` en el ACL, con fixture `formato-v30-origenes`) |
| `RN-22`–`RN-23` | ≤3 rutas (nunca 0), nombre 1–40 chars | `planning` | S04 | Paridad | Hecho (S04, TV1-028: `MAX_ROUTES = 3` y nunca 0; nombre limpio y recortado a 40, `ROUTE_NAME_REQUIRED` si queda vacío) |
| `RN-24` | Cambiar ruta de agenda: confirma si hay trabajo, `routeApproved=false` | `planning` / `bookings` | S04/S05 | Paridad vía `AgendaRouteChanged` (`ADR-020`); pendiente `F-Q1` | Parcial (S04, TV1-028: `SetAgendaRoute` y `DeleteRoute` emiten `AgendaRouteChanged`; faltan el aviso «hay trabajo» y el suscriptor de Reservas, S05) |
| `RN-25`–`RN-33` | Borrar ruta agenda, ciudades repetidas, transporte 450 km, noches, tramos cortados, pintar países, tarifas | `planning` | S04 | Paridad (cruce por `StopId` nuevo al duplicar rutas, `C7`/`ADR-019`) | Hecho (S04: RN-25 a RN-32 con UI en TV1-027/028; tarifas RN-33 en TV1-030: tablas ciudad → país → por defecto del legacy, versión `legacy-2026-11`, y tarifas personalizadas en la moneda en que se escriben) |
| `RN-34` | Comida multiplicada por noches (UI rotula días) | `planning` | S04 | Cambios `D-02` y `D-17` (`noches + 1`, día extra tarifa última parada, 0 noches = 1 día; casos `PRE-01/04`) | Hecho (S04, TV1-030: `estimateBudget` con `PRE-01` y `PRE-04` a/b/c en tests) |
| `RN-35` | Transporte por tabla/fórmula × estilo (0,78/1/1,45) | `planning` | S04 | Paridad | Hecho (S04, TV1-030: `StaticRateCatalog` con los 18 tramos conocidos y la fórmula por km del legacy, redondeo a euros enteros como el legacy; solo suman los tramos conectados, RN-29) |
| `RN-36` | Personas efectivas (confirmados → registrados → mínimo) | `trips` / `planning` / `bookings` | S04/S05/S06 | Cambios `D-01` y `D-18` (regla unificada en todo el producto; Balance reparte entre registrados; casos `PER-01`, `RES-02`) | Parcial (S04, TV1-030 PR 2: `headcountOf` en trips con el origen de la cifra; la usan el total del grupo y la meta del Presupuesto y el dashboard, PER-01. Reservas (S05) y Balance (S06) pendientes) |
| `RN-37` | Cambiar transporte borra tarifa personalizada | `planning` | S04 | Paridad | Hecho (S04, TV1-028: `setStopTransport` quita la tarifa del tramo y lo reconecta) |
| `RN-38` | Aprobar puerta marca 3 checks sin validar 3/3 | `bookings` | S05 | Pendiente PO (`F-Q1`) | Pendiente |
| `RN-39`–`RN-40` | Primera aprobación genera reservas; sync idempotente por `sourceId` | `bookings` | S05 | Paridad (ver precisión `D-18` en `S05-decisiones-po.md` sobre confirmaciones posteriores) | Pendiente |
| `RN-41` | Coste reserva generada = estimación × confirmados presentes, pero reparto incluía pendientes | `bookings` | S05 | Cambio `D-18` (coste y reparto usan las mismas personas según `D-01` en presentes; caso `RES-02`) | Pendiente |
| `RN-42`–`RN-44` | Solo alojamiento si noches > 0 y presentes; categorías/estados; % avance | `bookings` | S05 | Paridad (`D-14` aplica al KPI "Real" en `P16`) | Pendiente |
| `RN-45` | Comida y otros no salen en pestañas de Reservas | `bookings` | S05 | Pendiente PO (validación de presentación) | Pendiente |
| `RN-46` | "Ver estado de aprobación" reabre puerta sin borrar | `bookings` | S05 | Paridad | Pendiente |
| `RN-47` | Calendario empieza en `startDate` y avanza por noches (regreso no limita) | `agenda` | S05 | Paridad mientras no cambie `F-Q15` (pendiente PO) | Pendiente |
| `RN-48`–`RN-51` | Entradas agenda, calificación 1–5, foto 960px/0,72, % avance | `agenda` | S05 | Paridad (`FileStorage` `ADR-017`; cruce por `routeStopRef` `C11`) | Pendiente |
| `RN-52` | Eliminar entrada de agenda sin confirmar | `agenda` | S05 | Cambio aprobado `D-21` (confirmar al borrar) | Pendiente |
| `RN-53` | Reparto a partes iguales con pagador y coste > 0 | `finance` | S06 | Paridad + `D-13` (céntimos sobrantes por orden de alta) | Pendiente |
| `RN-54` | Todas las reservas cuentan como gasto (incluidas `pending`) | `finance` / `bookings` | S05/S06 | Cambios `D-03` y `D-14` (`pending` o sin pagador = previsto; `reserved`/`paid` con pagador = real) | Pendiente |
| `RN-55` | Gastos sin pagador suman al total pero no se reparten | `finance` | S06 | Cambio `D-14` (cuentan como **previsto**, no entran en gasto real ni saldos; caso `LIM-02`) | Pendiente |
| `RN-56` | Gastos del fondo no se reparten y aportes no entran en saldo | `finance` | S06 | Cambios `D-04` y `D-15` (integrados en saldo único en vivo, reparto proporcional de déficit con aviso; `FON-01..04`) | Pendiente |
| `RN-57`–`RN-61` | Fórmula saldo, greedy/1a1 con umbral 0,50 €, banner saldado, pagos ≥2 integrantes, aportes > 0 | `finance` | S06 | Paridad + `D-04`/`D-13`/`D-15` (pre-rellenado exacto `R7`, "Saldado" < 0,50 €) | Pendiente |
| `RN-62` | Cierre del fondo y devolución proporcional (> 0,5 €) | `finance` | S06 | Cambios `D-04`, `D-13`, `D-15` (mayor resto en céntimos; saldo en vivo evita doble conteo; `FON-01..04`) | Pendiente |
| `RN-63` | Eliminar gasto, pago o aporte sin confirmar | `bookings` / `finance` | S05/S06 | Cambio aprobado `D-21` (confirmar al borrar) | Pendiente |
| `RN-64` | Comprobante dataURL sin límite de tamaño ni compresión | `finance` | S06 | Corregido `ADR-017` (`Blob` en `FileStorage` con límite y validación MIME) | Pendiente |
| `RN-65` | Nombre del perfil ≤60 chars; al renombrar propaga `viajeroId` | `profile` / `trips` | S02/S03 | Paridad | Hecho (S02: validación y renombrado; S04: `RenameTraveler` propaga el nombre a las fichas vinculadas con `TripsLinkedMemberRenamer`, compuesto solo en el shell; PR #28, `61f5643`) |
| `RN-66` | Notificaciones pendientes (0–30 días, reservas, sin origen, sin confirmar) y actividad (15/viaje, máx. 30) | `notifications` | S02/S03 | Paridad | Parcial (S02: política pura `NotificationPolicy` con claves `start_`/`pend_`/`nohome_`/`trvpend_`; datos reales con `trips` en S03) |
| `RN-67` | Abrir Notificaciones marca todas las pendientes como vistas (`seenNotifications`) | `notifications` / `profile` | S02 | Paridad | Hecho (S02: `MarkPendingAsSeen` → ACL `ProfileSeenNotificationsStore` → `MarkNotificationsSeen`) |
| `RN-68` | Cerrar sesión (solo perfil) / Borrar todo (deja claves v3/v2) | `profile` | S02/S03 | Cerrar sesión: paridad `D-20`. Borrar todo: `D-26` (solo IndexedDB) | Hecho (S03: «Borrar todos los datos» en `/respaldo`, D-26: borra solo IndexedDB con confirmación D-21 y respaldo previo opcional; no toca claves legacy) |
| `RN-69` | Estadísticas de perfil cuentan paradas de ruta de agenda (no pintados) | `reporting` / `profile` | S02/S06 | Paridad por defecto (pendiente validar `01 §9.11`) | Pendiente |
| `RN-70` | Tema `obsidian` (defecto) / `daylight` | `profile` | S01/S02 | Cambio `D-11` (`ThemePort` propio, sin `dark-mode` de Zard) | Hecho (S01: `ThemePort`, arranque y selector en el shell; S02: UI de perfil y `theme-color`) |

---

## 4. Comportamientos de producción NO replicados y correcciones (`D1c` / `ADR-013..019`)

| Código / Origen | Comportamiento observado en `legacy/index.html` | Tratamiento en Traveler V1 | Sprint | Estado |
|---|---|---|---|---|
| `D1c-1` (`ADR-013/017`) | Al llenarse `localStorage`, borra sin aviso portadas > 500 KB (`persistAppStore`) | **NO replicar.** Almacenamiento `Blob` en IndexedDB (`FileStorage`), aviso explícito ante `QuotaExceededError` | S03 | Parcial (S03: nada se borra en silencio, las portadas legacy quedan en `legacyPayloads` y hay retención de respaldos con aviso (m8); `FileStorage` con Blob y aviso de cuota pendientes) |
| `D1c-2` (`ADR-014`) | Importar varios viajes reemplaza todos los existentes sin backup previo | **NO replicar.** Vista previa + backup automático previo + copiar con UUID nuevos por defecto (`D-06`) | S03 | Hecho (S03, TV1-024: copia con UUID nuevos por defecto; reemplazar exige confirmación y snapshot previo) |
| `D1c-3` (`ADR-014`) | Importar un viaje sobrescribe sin confirmar si coincide el título | **NO replicar.** Identidad por `id`/`legacyId`; nunca sobrescribir por título sin elección explícita y backup (`D-06`) | S03 | Hecho (S03, TV1-024: identidad por `id`/`legacyId`; el título solo avisa) |
| `D1c-4` (`ADR-005/014`) | Export unificado (`trips` v4 + 5 campos del viaje activo) y portadas JPEG 1280×800 | **Sí se lee** en ACL `LegacyFormatReader`; export V1 excluye PII por defecto (`D-07`) | S03 | Hecho (S03: el ACL lee el export unificado; export V1 sin PII por defecto; volcado legacy completo con aviso de PII, D-30) |
| `D1c-5` (`ADR-008`) | `manifest.json` 404, sin Service Worker (no es PWA real) | **Corregido (`D-08`).** PWA instalable y offline con Angular SW y assets autoalojados | S07 | Pendiente |
| `D1c-6` (`ADR-015`) | Nominatim sin throttle 1 req/s, sin caché, sin atribución visible ni kill switch | **Corregido (`D-12`).** `NominatimGeocoder` con cola 1/s, caché 30 días, atribución OSM y `/config/features.json` | S04 | Parcial (S04, TV1-027: `NominatimGeocoder` con cola 1/s, timeout, atribución OSM y aviso de privacidad; caché de 50 búsquedas en memoria. Caché en IndexedDB con TTL y `/config/features.json` pasan a S07, a confirmar por el PO) |
| `D1c-7` (`ADR-016`) | `innerHTML`, `escapeHtml` sin `'`, `document.write`, `javascript:` en URLs, CDN sin SRI | **Corregido.** Plantillas Angular + lint `DR-12` + `SafeUrl` + CSP estricta + ruta `/print` | S01–S06 | Parcial (S01: `DR-12` y CSP verificadas por E2E; `DR-12` endurecida en S02; pendientes `SafeUrl` y `/print`) |
| `D1c-8` (`ADR-007`) | `DEFAULT_USER_BACKUP` y preset Eurotrip con datos reales | **NO portar.** Datos sintéticos; eventual demo solo sintética (`F-Q16`, `T-Q6`) | S03/S04 | Pendiente |
| `D1c-9` (`ADR-019`) | Duplicar ruta comparte IDs de parada (`C7`); IDs con `Math.random` | **Corregido.** UUID nuevo por `IdGenerator` (`crypto.randomUUID`), conservando `legacyId` | S03/S04 | Hecho (S03: IDs UUID por `IdGenerator`, `StopId` nuevos al duplicar (`copyTrip`/`copyTripPlan`, C7) y `LegacyId` aparte) |

## Cambio aprobado D-30 (S03)

| Código | Comportamiento del legacy | Tratamiento en Traveler V1 | Sprint | Estado |
|---|---|---|---|---|
| `D-30` | Al arrancar, `loadAppStore` migra v3/v2 a v4 automáticamente (l. 5693–5712) | **Cambio aprobado.** Sin migración automática: aviso «Hemos encontrado datos de la versión anterior» con «Exportar mis datos» (volcado completo con aviso de PII) y «Empezar de cero» (sin borrar claves legacy); carga manual por importación (TV1-024) | S03 | Hecho |

