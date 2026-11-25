# 01 — Inventario funcional de Traveler (legacy)

> Agente: `functional-analyst (Prompt 02)`, en solo lectura, 25-nov-2026. Revisado y aprobado por el Product Owner para incorporarlo al repositorio. Comprobación del coordinador al publicarlo: la sesión que lo generó verificó 4 hallazgos clave en `legacy/index.html`. El resto de referencias a líneas no se han comprobado una por una.

> Agente: `functional-analyst`, solo lectura, 25-nov-2026.
> Fuente analizada: `legacy/index.html`, captura de producción de traveler.serbaros.com (SHA-256 `5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001`, 14.773 líneas). No se ha modificado.
> Método: lectura de las plantillas `<template id="tpl-app-*">` (l. 1625–4942) y de las funciones del motor (l. 4980–14770), localizadas con Grep. No se ejecutó la aplicación en un navegador. Todo lo que depende del renderizado real (CSS, visibilidad por breakpoint, comportamiento de `localStorage` en un navegador concreto) está marcado como **requires validation**.
> Etiquetas:
> - **verified**: comprobado leyendo el código o la plantilla citada.
> - **inferred**: deducido del código, pero no se puede confirmar sin ejecutarlo o sin preguntar al producto.
> - **requires validation**: lo tiene que confirmar el Product Owner o una prueba en navegador.
>
> Privacidad: no se reproducen nombres, documentos, teléfonos, correos ni ciudades de los registros de ejemplo (`DEFAULT_USER_BACKUP`, l. 5264; `createDefaultEurotripObject`, l. 5567). Se citan solo identificadores de código.

---

## 1. Resumen ejecutivo

Traveler es una SPA local-first de un solo archivo. Su propósito es planificar viajes en grupo y recorrer cuatro fases por viaje: **Planificador → Reservas → Agenda → Balance**. Por encima de los viajes hay un **Dashboard global** (Inicio, Viajes, Finanzas, Estadísticas), una pantalla de **Notificaciones**, una de **Perfil** y una **portada de onboarding**.

Todo se guarda en `localStorage`. No hay backend, autenticación, roles ni sincronización (**verified**: l. 2230 "Por ahora tu perfil vive solo en este dispositivo"; las únicas llamadas de red son CDN de D3/TopoJSON, world-atlas y Nominatim, l. 6074–6088, 6572, 7502).

La UI se monta con Custom Elements nativos que clonan plantillas (`registerTravelerTailAdminV33Components`, l. 4946–4976). Hay 12 hosts: `app-header`, `app-dashboard-view`, `app-notifications-view`, `app-profile-view`, `app-planner-view`, `app-booking-view`, `app-agenda-view`, `app-balance-view`, `app-footer`, `app-mobile-nav`, `app-onboarding-view` y `app-modals` (**verified**).

El código está estratificado por versiones (V28–V33). Las versiones posteriores **envuelven** funciones anteriores por reasignación (`setAppView`, `renderPinnedCitiesList`, `renderSubgroupsSubpanel`, `addCityPin`, `renderDashboard`, entre otras; l. 13527, 13533, 13712, 14233, 14284, 14466, 14479). Por eso el comportamiento efectivo es el de la última envoltura (**verified**).

---

## 2. Inventario de pantallas

### 2.1 Vistas principales (`appStore.view`)

Valores permitidos: `dashboard | workspace | booking | agenda | balance | profile | notifications` (`setAppView`, l. 11400–11401). El atributo `body[data-app-view]` refleja la vista activa (**verified**).

| # | Pantalla | Contenedor / selector | Contenido principal | Estado |
|---|---|---|---|---|
| P01 | Portada / onboarding (sin perfil) | `#viajero-onboarding` (tpl l. 3887) | Propuesta de valor, secciones `#land-features`, `#land-how` y `#land-groups`, formulario `.onb-form` con el nombre (x2), tema | verified |
| P02 | Dashboard · Inicio | `#dash-page-home` (l. 1897) | 5 KPIs globales: países únicos y % mundial, viajes e integrantes, paradas y noches, km, coste por persona. Viajes recientes (máx. 4) y "Explorar módulos" | verified |
| P03 | Dashboard · Viajes | `#dash-page-trips` (l. 2036) | Buscador `#dash-trips-search`, rejilla `#dash-trips-grid` de tarjetas (abrir, reservas, agenda, balance, integrantes, editar, duplicar, eliminar) | verified |
| P04 | Dashboard · Finanzas | `#dash-page-finances` (l. 2064) | Selector de moneda (EUR/USD/COP), KPIs de hospedaje, comida, transporte y total grupal; tabla "Presupuesto por Viaje" | verified |
| P05 | Dashboard · Estadísticas | `#dash-page-stats` (l. 2134) | Países del historial global, barras por medio de transporte, ranking por km y noches | verified |
| P06 | Notificaciones | `#notifications-view` (l. 2187) | "Pendientes" (`#notif-pending-list`) y "Actividad reciente" (`#notif-activity-list`) | verified |
| P07 | Perfil | `#profile-view` (l. 2207) | Avatar, "Viajero desde…", 4 KPIs, formulario del nombre, tema, respaldo JSON, cerrar sesión, borrar todos los datos | verified |
| P08 | Planificador · Resumen | `#subpanel-map-countries` (l. 2423) | Cuenta regresiva, "Preparación del viaje" (0/3), tarjetas de definición, "Historial de cambios" | verified |
| P09 | Planificador · Definición | `#subpanel-trip-definition` (l. 2498) | Resumen de la definición y "Datos solicitados a los integrantes" (Obligatorio/Opcional por campo) | verified |
| P10 | Planificador · Rutas | `#panel-cities` (l. 2636) | Barra de rutas alternativas (máx. 3), modo Parada/Origen, buscador de ciudades, ajustes de la línea, tarjeta "Orígenes y destino", lista de paradas con transporte por tramo | verified |
| P11 | Planificador · Integrantes | `#panel-members` (l. 2572) | Contador `n / máx`, confirmados y pendientes, tarjetas con datos y recorrido por persona | verified |
| P12 | Planificador · Grupos | `#panel-groups` (l. 2603) | Grupos "Por origen" (automáticos) y "Personalizados" | verified |
| P13 | Planificador · Presupuesto | `#panel-budget` (l. 2811) | Estilo (Mochilero/Estándar/Confort), moneda, totales por persona, total del grupo, meta, desglose editable por parada y tramo | verified |
| P14 | Mapa del Planificador | `#map-container`, `svg#world-map` (l. 2932) | Pintado de países por categoría, proyecciones (Natural Earth, Mercator, Globo 3D), zoom, tooltip, pines de origen. En móvil se abre como vista previa (`openMapPreview`, l. 14512) | verified |
| P15 | Reservas · Puerta de aprobación | `#booking-approval-gate` (l. 3028) | 3 checks (ruta, presupuesto, integrantes) y botón "Aprobar y empezar a reservar" | verified |
| P16 | Reservas · Resumen | `#bk-tab-overview` (l. 3152) | KPIs (avance, coste real, presupuesto aprobado, pagado), estado por área, checklist | verified |
| P17 | Reservas · Alojamientos | `#bk-tab-lodging` (l. 3219) | Lista y "Añadir alojamiento" | verified |
| P18 | Reservas · Transportes | `#bk-tab-transport` (l. 3236) | Lista y "Añadir transporte" | verified |
| P19 | Reservas · Actividades | `#bk-tab-activities` (l. 3253) | Lista y "Añadir actividad" | verified |
| P20 | Reservas · Por destino | `#bk-tab-itinerary` (l. 3270) | Desglose expandible por parada y tramo con sus reservas | verified |
| P21 | Agenda · Hoy/Día | `#ag-panel-day` (l. 3397) | Tira de días, línea de tiempo (trayecto, hotel, actividades), presencia del día | verified |
| P22 | Agenda · Semana | `#ag-panel-week` (l. 3424) | Rejilla de 7 días | verified |
| P23 | Agenda · Mes | `#ag-panel-month` (l. 3443) | Calendario mensual con franjas por destino | verified |
| P24 | Agenda · Calificaciones | `#ag-panel-reviews` (l. 3467) | Tarjetas calificadas con filtro por categoría | verified |
| P25 | Balance · Liquidar | `#bal-panel-settle` (l. 3585) | Pagos simplificados o uno a uno, saldos netos, historial de pagos | verified |
| P26 | Balance · Control de gastos | `#bal-panel-control` (l. 3652) | Distribución por categoría y lista filtrable por categoría y pagador | verified |
| P27 | Balance · Fondo común | `#bal-panel-fund` (l. 3687) | Disponible, aportado, gastado, cierre con devolución proporcional, aportes, gastos del fondo | verified |
| P28 | Balance · Grupos | `#bal-panel-subgroups` (l. 3754) | Saldo por grupo de origen, destino y personalizados (versión V31, l. 14284) | verified |

### 2.2 Modales y diálogos

| # | Modal | Selector | Uso | Estado |
|---|---|---|---|---|
| M01 | Confirmación "Limpiar todo el mapa" | `#confirm-modal` (l. 4071) | Solo para limpiar el mapa | verified |
| M02 | Define tu viaje / Editar tu viaje | `#new-trip-modal`, `#new-trip-form` (l. 4094) | Crear o editar un viaje y sus viajeros iniciales | verified |
| M03 | Datos del integrante | `#member-form-modal`, `#member-data-form` (l. 4313) | Alta y edición de integrante, con el "Recorrido de esta persona" | verified |
| M04 | Reserva / gasto | `#booking-item-modal`, `#booking-item-form` (l. 4453) | Alta y edición de una reserva o un gasto | verified |
| M05 | Registrar pago | `#register-payment-modal` (l. 4583) | Pago total o parcial entre integrantes, con comprobante | verified |
| M06 | Aportar al fondo común | `#fund-contribution-modal` (l. 4672) | Aporte de un integrante al fondo | verified |
| M07 | Nuevo / editar grupo | `#subgroup-modal` (l. 4725) | Grupo personalizado con varios tipos | verified |
| M08 | Origen | `#origin-modal` (l. 4760) | Punto de unión y de salida, medios de transporte, quién vive allí | verified |
| M09 | Nueva actividad del día | `#agenda-entry-modal` (l. 4798) | Entrada personalizada de la agenda | verified |
| M10 | Calificar y reseñar | `#agenda-rating-modal` (l. 4858) | De 1 a 5 estrellas, reseña y foto | verified |
| M11 | Lightbox de foto | `#agenda-photo-lightbox` (l. 4924) | Ver el recuerdo a tamaño grande | verified |
| M12 | `askConfirm` genérico | creado dinámicamente, `role="alertdialog"` (l. 14741) | Confirmaciones destructivas posteriores a V28 | verified |

Elementos transversales:
- `#toast` (l. 4307): feedback de acciones.
- Menú de opciones `#doc-export-dropdown` (l. 1710).
- Menú móvil `#mobile-menu-dropdown` (l. 1784).
- Menú del viajero `#user-menu-dropdown` (l. 1685).
- Accesibilidad de modales (V28, l. 14696): foco retenido, Escape y foco devuelto.

Todo ello está **verified**.

---

## 3. Navegación

### 3.1 Estructura

| Nivel | Escritorio / iPad | Móvil | Evidencia | Estado |
|---|---|---|---|---|
| Global | Logo (`#btn-brand-home` → Dashboard Inicio), "Viajes" (`#btn-back-dashboard`, solo dentro de un viaje), campana (`#btn-header-notifications`), menú del viajero (Mi perfil, Mis viajes, Notificaciones, Cerrar sesión), tema, "Nuevo viaje", menú "…" | Barra inferior `#app-bottom-nav` (Inicio, Viajes, Notificaciones, Perfil) y menú hamburguesa | l. 1630–1757, 3826–3831, 14442–14448 | verified |
| Fases del viaje | `#trip-phase-switcher`: Planificador, Reservas (con insignia `%` o "Nuevo"), Agenda, Balance | `#mobile-phase-bar` (4 botones `data-phase-jump`) | l. 1644–1662, 1761–1781, 9607–9634 | verified |
| Dashboard | Aside `#dashboard-top-nav` (Inicio, Viajes, Finanzas, Estadísticas, Notificaciones, Mi perfil) | `#dashboard-bottom-nav`, recolocada como subnav bajo la cabecera (`mountMobileSubnavs`) | l. 1862–1891, 3790–3803, 14486–14503 | verified |
| Planificador | `#workspace-mode-bar`: Resumen, Rutas, Integrantes, Grupos, Presupuesto, Definición | `#mobile-bottom-nav` (sin Definición) | l. 2387–2416, 3806–3822 | verified |
| Reservas | Aside con Resumen, Alojamientos, Transportes, Actividades, Por Destino y "Ver estado de aprobación" | `#booking-bottom-nav` (sin "Por destino"; el botón `#btn-booking-toggle-itinerary` lo sustituye) | l. 3115–3146, 3838–3852, 12212 | verified |
| Agenda | Hoy/Día, Semana, Mes, Calificaciones | `#agenda-bottom-nav` | l. 3333–3353, 3855–3868 | verified |
| Balance | Liquidar, Control de gastos, Fondo común, Grupos | `#balance-bottom-nav` | l. 3519–3539, 3871–3884 | verified |
| iPad vertical | `#ipad-view-bar`: Completa / Dividida / Mapa | — | l. 2284–2296, `setIpadViewMode` l. 8060 | verified |

Las clases `workspace-only`, `trip-context-only` y `dashboard-only` limitan dónde aparece cada acción. Por ejemplo, las exportaciones Word/PDF/HTML/PNG, "Restaurar ruta" y "Limpiar mapa" solo aparecen dentro del Planificador. Esto se **infiere** del nombre de las clases. Su efecto real depende del CSS y del atributo `data-app-view`: **requires validation** en navegador.

### 3.2 Reglas de navegación

- Al entrar en Reservas, Agenda o Balance, la ruta en edición pasa a ser la ruta de agenda (`ensureAgendaRouteActive` dentro de la envoltura de `setAppView`, l. 13525–13530) (**verified**).
- Sin perfil de Viajero, la app queda `inert` y se muestra la portada (`requireViajero`, `setAppInert`, l. 14369–14389) (**verified**).
- Al arrancar, la vista inicial es el Dashboard (`appStore.view = 'dashboard'`, l. 5548; `window.onload`, l. 13346) (**verified**).
- Las notificaciones abren el destino que les corresponde: Reservas, Agenda, o el Planificador en la pestaña Grupos o Integrantes (`openNotificationTarget`, l. 14584) (**verified**).
- La puerta de aprobación tiene accesos directos al Planificador en Rutas, Presupuesto o Integrantes (`[data-gate-go]`, l. 11310) (**verified**).

---

## 4. Recorridos (journeys) y acciones

| ID | Recorrido | Pasos y acciones observadas | Evidencia | Estado |
|---|---|---|---|---|
| J01 | Primer acceso | Portada → escribir nombre → "Comienza a planificar" → se crea el perfil `{id, name, createdAt, seenNotifications}` → Dashboard Inicio | `.onb-form` submit, l. 14390–14402 | verified |
| J02 | Crear viaje | "Nuevo viaje" → modal M02 (título, fechas por defecto hoy+14 y hoy+21, mín. y máx. de integrantes, moneda base, portada, meta de presupuesto por persona o por grupo, viajeros) → "Iniciar viaje" → el viaje se inserta al principio y se abre el Planificador. El Viajero se añade automáticamente como "Organizador" confirmado | `openNewTripModal` l. 8243; submit l. 8467–8527; `getViajeroAsTraveler` l. 14338 | verified |
| J03 | Editar, duplicar o eliminar viaje | Tarjeta → editar (M02 en modo edit) / duplicar (copia con el sufijo "(Copia)") / eliminar (sin confirmación) | l. 9325–9365 | verified |
| J04 | Pintar países | Elegir categoría (Visitado, Próximo, Favorito, Viví aquí o color personalizado) → clic en un país: lo pinta; si tiene el mismo color, lo desmarca; si tiene otro, lo recolorea | `toggleCountry` l. 6690–6723; `CATEGORIES` l. 5442 | verified |
| J05 | Construir ruta | Buscar ciudad (sugerencias offline + Nominatim) → añadir parada → elegir transporte por tramo (7 medios) → ajustar noches → cortar o reconectar tramo → reordenar → eliminar → convertir en origen | `addCityPin` l. 6819; `setStopTransport` l. 6895; `toggleStopConnection` l. 6882; `moveCityOrder` l. 6940; `removeCityById` l. 6926; `convertStopToOrigin` l. 13664 | verified |
| J06 | Rutas alternativas | Duplicar ruta / ruta vacía (máx. 3) → cambiar entre rutas → renombrar (máx. 40) → "Usar para la agenda" → eliminar ruta (con confirmación) | l. 13405–13555 | verified |
| J07 | Orígenes | Modo "Origen" → buscar ciudad → se crea un origen → editar en M08 (dónde se une, dónde deja la ruta, medios de llegada y regreso, quién vive allí) → quitar (con confirmación) | `addTripOrigin` l. 13636; `openOriginModal` l. 13992; `removeTripOrigin` l. 13650 | verified |
| J08 | Integrantes | "Añadir" → M03 (nombre, campos configurables, recorrido personal, rol, estado) → editar, alternar confirmado/pendiente, eliminar (sin confirmación) | l. 8820–9028; l. 14141–14197 | verified |
| J09 | Grupos personalizados | "Nuevo grupo" → M07 (nombre, tipos múltiples, integrantes) → si ya existe un grupo con las mismas personas, se le suman los tipos → eliminar (con confirmación en el Planificador) | submit l. 11135–11174; l. 13975–13986 | verified |
| J10 | Configurar los datos solicitados | Definición → Obligatorio/Opcional por campo → "Guardar campos" | l. 8748–8797 | verified |
| J11 | Presupuesto estimado | Elegir estilo y moneda → editar noches y tarifas de hospedaje, comida y tramo → "Restablecer" las tarifas automáticas | `renderBudgetPanel` l. 7041; l. 11499–11530 | verified |
| J12 | Aprobar y pasar a Reservas | Reservas → marcar checks o pulsar "Aprobar y empezar a reservar" → si no hay reservas, se generan desde la ruta → organizador de reservas | l. 11300–11329 | verified |
| J13 | Sincronizar ruta → reservas | "Sincronizar ruta": añade las reservas que falten (alojamiento por parada, tramos, trayectos propios de llegada y regreso) | `syncRouteToBookingItems` l. 9491–9585 | verified |
| J14 | Gestionar reservas | Añadir o editar (M04) → estado (pendiente, reservado, pagado) → eliminar (sin confirmación) | l. 11187–11297; l. 9915 | verified |
| J15 | Checklist del viaje | Añadir tarea → marcar → eliminar. Hay 4 tareas por defecto | l. 5538–5543; l. 9777–9804; l. 11356–11369 | verified |
| J16 | Agenda diaria | Navegar por día, semana o mes → "Añadir actividad" (M09) → editar o eliminar entradas propias | l. 13210–13283; l. 12719 | verified |
| J17 | Completar y calificar experiencias | En cada tarjeta de la agenda: marcar como completado → calificar 1–5, reseña y foto (M10) → ver la foto (M11) → "Quitar nota" | `bindAgendaCardActions` l. 12685; l. 13314–13335 | verified |
| J18 | Cargar gasto | Balance → "Cargar gasto" → M04 con la categoría Comida por defecto | l. 11179 | verified |
| J19 | Liquidar | Ver las transferencias sugeridas (simplificadas o uno a uno) → "Registrar pago" (desde una sugerencia o manual) → historial → eliminar un pago (sin confirmación) | l. 10459–10655; l. 10913–10991 | verified |
| J20 | Fondo común | Aportar (M06) → elegir "Fondo común" como pagador de un gasto → cerrar fondo (devolución proporcional) o reabrirlo | l. 10743–10831; l. 11020–11051 | verified |
| J21 | Respaldo JSON | "Guardar respaldo JSON" (menú "…", menú móvil, Perfil) → descarga `serbaros-tracker-<slug>-<fecha>.json` | l. 11750–11776 | verified |
| J22 | Restaurar JSON | "Cargar respaldo JSON" (`#input-import-json`, `.json`) → importación de varios viajes o de uno solo (ver §7) | l. 11778–11873 | verified |
| J23 | Informes | Word (.doc), Imprimir/PDF (ventana de impresión; si se bloquea, descarga HTML), Reporte web (.html), captura PNG del mapa | `exportFullReport` l. 12145; `captureMapAsDataUrl` l. 11878; `#btn-export` l. 11936 | verified |
| J24 | Notificaciones | Badge de no vistas → abrir la vista (marca todas como vistas) → clic en una pendiente → navegar a su destino | l. 14540–14621 | verified |
| J25 | Perfil y sesión | Renombrar (se propaga a las fichas con `viajeroId`) → tema → cerrar sesión (con confirmación; borra solo el perfil) → borrar todos los datos (con confirmación) | l. 14651–14681; l. 14431 | verified |
| J26 | Limpiar mapa / restaurar ruta de ejemplo | "Limpiar todo el mapa" (con confirmación M01) / "Restaurar ruta Eurotrip" (sin confirmación; sobrescribe las paradas y los países) | l. 11720–11747; l. 11533–11544 | verified |

---

## 5. Relaciones entre conceptos

```
Viajero (perfil local, 1 por dispositivo)
  └─ se inserta como integrante "Organizador" en cada viaje nuevo (viajeroId)

Viaje (trip)
  ├─ tripMeta: título, fechas, mín/máx integrantes, moneda base, portada, meta de presupuesto
  │    ├─ travelers[] (integrantes) ── livesIn → Origen | "__dest__" (vive en el destino)
  │    │                              joinCity / leaveCity → nombre de parada de la ruta de agenda
  │    ├─ origins[] (ciudades donde viven integrantes; fuera de la ruta)
  │    └─ memberFieldsConfig (qué datos se piden)
  ├─ selectedCountries{} (países pintados, por viaje)
  ├─ routes[≤3] ── pinnedCities[] (paradas); route[0] = DESTINO / punto de encuentro
  │    ├─ activeRouteId (en edición en el Planificador)
  │    └─ agendaRouteId (ruta que usan Reservas, Agenda y Balance)
  ├─ pinnedCities[] (copia de la ruta de agenda, para compatibilidad v3)
  ├─ booking
  │    ├─ approved + routeApproved + budgetApproved + membersConfirmed
  │    ├─ items[] = reservas Y gastos (mismo objeto) ── payerId → integrante | "__fund__"
  │    │                                               participantIds → integrantes
  │    │                                               sourceId → parada / tramo / trayecto propio
  │    ├─ payments[] (liquidaciones entre integrantes)
  │    ├─ fund { closed, contributions[] }
  │    ├─ subgroups[] (grupos personalizados, tipos múltiples)
  │    └─ checklist[]
  ├─ agenda { entries[] (actividades propias), meta{clave → done, rating, review, photo} }
  └─ history[≤50] (bitácora)
```

| Relación | Regla observada | Evidencia | Estado |
|---|---|---|---|
| Viaje ↔ rutas | Entre 1 y 3 rutas. Siempre hay una de agenda y una en edición | `MAX_TRIP_ROUTES` l. 5504; `normalizeTripObject` l. 5634–5643; `createTripRoute` l. 13406 | verified |
| Ruta activa ↔ Reservas/Agenda/Balance | Al entrar en esas fases se fuerza la ruta de agenda | l. 13525–13530 | verified |
| Destino | Es la primera parada de la ruta | `renderOriginsCard` l. 14057–14062; `getTravelerPlan` l. 13723 | verified |
| Integrante ↔ origen | `livesIn` apunta al id de un origen o a `__dest__`. Lo que se define en la persona prevalece; lo vacío se hereda del origen | `getTravelerPlan` l. 13719–13732 | verified |
| Integrante ↔ tramo de ruta | Presencia desde la parada de unión hasta la de salida, buscadas por nombre (la salida es la última aparición tras la unión). Si no hay datos, la ruta completa | `getTravelerSpan` l. 13741–13759; `getRoutePresence` l. 13761 | verified |
| Grupos por origen | Automáticos: uno por origen, más "Destino" y "Sin origen" | `getAutoOriginGroups` l. 13885; `renderGroupsPanel` l. 13918 | verified |
| Reserva ↔ parada/tramo | Las generadas llevan `sourceId` (`lodging_<stopId>`, `transport_<prev>_<curr>`, `ownleg_arr_…`/`ownleg_dep_…`) y `routeStopId` | l. 9508, 9533, 9566 | verified |
| Reserva ↔ reparto | Prioridad: reparto manual > presencia automática > participantes guardados > todos | `getItemParticipantIds` l. 13828–13840 | verified |
| Reserva = gasto | El Balance trata todos los `booking.items` como gastos, sin mirar su estado | `computeFullSettlementData` l. 10301–10321 | verified |
| Agenda ↔ ruta/reservas | El calendario se genera desde `startDate` y las noches de cada parada. Alojamientos y tramos se cruzan con reservas por `routeStopId` o por el nombre en `location`. Actividades, comida y otros se colocan por `startDate` | `buildTripSchedule` l. 12346–12473 | verified |
| Experiencias | Son los elementos de la agenda (trayecto, hotel, actividad) con estado completado, calificación, reseña o foto, guardados en `agenda.meta` por clave | `getAgendaMeta`/`setAgendaMeta` l. 12331–12343; `#arm-item-title` "Experiencia" l. 4863 | inferred (el término "experiencia" solo aparece como texto por defecto) |
| Balance ↔ grupos | El saldo de un grupo es la suma de los saldos de sus miembros | l. 14299–14321 | verified |
| Informes ↔ viaje | Usan la ruta en edición (`state.pinnedCities`), los países pintados, el presupuesto y los viajeros. No incluyen reservas, agenda ni balance | `buildCompleteReportHtml` l. 11950–12139 | verified |
| Dashboard ↔ viajes | Agrega `trip.pinnedCities`, que es la ruta de agenda, con el estilo de presupuesto de cada viaje | `computeDetailedTripFinancialsEur` l. 9070; `syncStateToActiveTrip` l. 5786 | verified |

---

## 6. Reglas de negocio y validaciones

### 6.1 Viaje y definición

| ID | Regla | Evidencia | Estado |
|---|---|---|---|
| RN-01 | El título es obligatorio (`required` y `trim`) | `#trip-title` l. 4115; l. 8472 | verified |
| RN-02 | Las fechas de inicio y de regreso son obligatorias (HTML `required`). La de regreso no puede ser anterior a la de inicio (toast) | l. 4127, 4134; l. 8473–8476 | verified |
| RN-03 | Mínimo ≥ 1 y máximo ≥ mínimo. Inputs con `max=99`. Si se añaden viajeros por encima del máximo, el máximo sube automáticamente | l. 4148, 4156; l. 8427–8441, 8478–8479, 8624–8627, 8915–8917 | verified |
| RN-04 | Monedas soportadas: EUR, USD y COP, con tasas fijas desde EUR (1 / 1,08 / 4650). Los cálculos internos van en EUR y se redondean | `CURRENCY_RATES` l. 5435; `formatCurrencyFromEur` l. 5985; `convertDisplayNumberToEur` l. 5999 | verified |
| RN-05 | El texto "La puedes cambiar mientras el viaje sea un borrador" no tiene control asociado: la moneda base se puede cambiar siempre | l. 4176; submit l. 8481–8487 | verified (no hay control) / requires validation (intención) |
| RN-06 | La meta de presupuesto es opcional, por persona o por grupo. Con alcance de grupo se compara con el total por persona × `membersMax` | l. 4203–4245; l. 8354–8381 | verified |
| RN-07 | La portada se comprime a JPEG de 1280×800 como máximo, calidad 0,8. No hay límite de tamaño de entrada | `compressImageDataUrl` l. 8190; l. 8447–8457 | verified |
| RN-08 | Estado temporal: "Faltan N días", "Viaje en curso", "Viaje finalizado" o "Fechas por definir" | `renderTripSummaryPanel` l. 7748–7766 | verified |
| RN-09 | Preparación 0/3: ruta (≥ 2 paradas), presupuesto (> 0) e integrantes (≥ 1 confirmado). Es solo indicativa | l. 7769–7772 | verified |
| RN-10 | La bitácora guarda como máximo 50 entradas por viaje, en 7 categorías. "Borrar historial" no pide confirmación | `logTripChange` l. 7681–7693; l. 7861–7866 | verified |

### 6.2 Integrantes, orígenes y grupos

| ID | Regla | Evidencia | Estado |
|---|---|---|---|
| RN-11 | El nombre del integrante es obligatorio y fijo. Fecha de nacimiento, documento, ciudad, país, teléfono y correo se configuran como obligatorios u opcionales; la obligatoriedad se aplica con `required` nativo | `MEMBER_FIELD_DEFS` l. 5508; l. 8832–8846; l. 8897 | verified |
| RN-12 | El texto "Solo el Líder ve estos datos" no tiene control de acceso ni roles | l. 2534; no hay lógica de permisos | verified (ausencia) / requires validation (intención) |
| RN-13 | Roles disponibles: Organizador, Viajero, Pareja e Invitado. Estado: confirmado o pendiente (por defecto, confirmado). Los roles no tienen efecto funcional | l. 4265–4276, 4424–4436 | verified (sin efecto: inferred) |
| RN-14 | Color asignado según una paleta rotativa de 8 colores | `TRAVELER_PALETTE` l. 5506 | verified |
| RN-15 | No se admiten orígenes duplicados (el nombre se compara normalizado) | `addTripOrigin` l. 13639 | verified |
| RN-16 | Quitar un origen deja a sus habitantes sin origen (con confirmación) | l. 13650–13662 | verified |
| RN-17 | Al convertir una parada en origen, se quita de la ruta; si era la primera, la siguiente pasa a ser el destino | l. 13664–13682 | verified |
| RN-18 | Si una ciudad de unión o de salida no está en la ruta, se muestra un aviso y se asume el destino o el final | `getTravelerSpan` l. 13748–13756 | verified |
| RN-19 | Grupo personalizado: nombre y al menos 1 integrante. Sin tipo, se asigna "Grupo". Tipos: Pareja, Familia, Habitación, Amigos, Grupo. Si coincide el conjunto de personas con otro grupo, se fusionan los tipos | l. 5453; l. 11135–11174 | verified |
| RN-20 | Eliminar un integrante no pide confirmación y no limpia las referencias en reservas, pagos, aportes ni grupos | l. 9015–9027 | verified |
| RN-21 | Migración V30: los subgrupos de tipo "Origen" y el campo `originCity` se convierten en `origins` y `livesIn` | `migrateV30Origins` l. 13597–13628 | verified |

### 6.3 Mapa y rutas

| ID | Regla | Evidencia | Estado |
|---|---|---|---|
| RN-22 | Máximo 3 rutas por viaje. Al llegar al límite, los botones de crear se desactivan. No se puede eliminar la única ruta | l. 13406, 13492–13498, 13424 | verified |
| RN-23 | El nombre de la ruta tiene como máximo 40 caracteres; un nombre vacío se revierte | `#route-name-input maxlength=40` l. 2659; l. 13517–13522 | verified |
| RN-24 | Cambiar la ruta de agenda pide confirmación si hay trabajo (aprobada, con reservas o con entradas de agenda) y pone `routeApproved=false`. Conserva `approved` y las reservas | `setAgendaRoute` l. 13446–13465 | verified |
| RN-25 | Eliminar la ruta de agenda pasa la agenda a la primera ruta restante y pone `routeApproved=false` | l. 13435–13438 | verified |
| RN-26 | Una ciudad puede repetirse en la ruta (se marca como "2ª vez") | l. 6842–6856, 7244–7259 | verified |
| RN-27 | Transporte por defecto: avión, o auto si la parada anterior está a menos de 450 km. Medios: avión, tren, bus, auto, moto, caminando y barco | l. 6820–6826; `TRANSPORT_MODES` l. 5454 | verified |
| RN-28 | Noches por defecto en una parada nueva: 2. Si falta el dato, la primera parada tiene 0. Mínimo 0 | l. 6839; l. 5632; l. 7179 | verified |
| RN-29 | Un tramo cortado (`connectFromPrev=false`) no cuenta ni en km ni en coste de transporte | `calculateTotalRouteKm` l. 6958; l. 5870 | verified |
| RN-30 | "Pintar país al añadir" pinta automáticamente el país de la parada si no estaba pintado | l. 6858–6870 | verified |
| RN-31 | Al pintar el mismo color se desmarca el país; con otro color, se recolorea | l. 6694–6716 | verified |
| RN-32 | El % mundial se calcula sobre el total de países del TopoJSON (177 si no carga) | l. 7019; l. 9143 | verified |

### 6.4 Presupuesto estimado

| ID | Regla | Evidencia | Estado |
|---|---|---|---|
| RN-33 | Hospedaje y comida por persona y noche, según tabla por ciudad → país → por defecto, y según estilo (`budget`, `mid`, `comfort`). Las tarifas personalizadas prevalecen | l. 5827–5859; l. 5304, 5398 | verified |
| RN-34 | La comida se multiplica por **noches**, aunque la UI la rotula como días (`budget-sum-days` = `totalNights`) | l. 6018; l. 7046 | verified |
| RN-35 | Transporte por persona y tramo: tabla de tramos conocidos o fórmula por distancia y medio. Multiplicador por estilo de 0,78 / 1,0 / 1,45. A pie, 0 | `getEstimatedTransportLegInfoEur` l. 5869–5934 | verified |
| RN-36 | Personas efectivas (Dashboard y Reservas): confirmados; si no hay, registrados; si no, `membersMin` | l. 8677; l. 9095; l. 9671 | verified |
| RN-37 | Cambiar el transporte de un tramo borra su tarifa personalizada | l. 6900 | verified |

### 6.5 Reservas

| ID | Regla | Evidencia | Estado |
|---|---|---|---|
| RN-38 | La puerta de aprobación tiene 3 checks que se alternan por separado. "Aprobar y empezar a reservar" los marca todos y aprueba **sin comprobar** la preparación | l. 11300–11329 | verified |
| RN-39 | En la primera aprobación, si no hay reservas, se generan desde la ruta | l. 11324 | verified |
| RN-40 | La sincronización es idempotente por `sourceId`: solo añade lo que falta. No actualiza ni elimina reservas de paradas modificadas o borradas | `syncRouteToBookingItems` l. 9509, 9534, 9556 | verified |
| RN-41 | Coste de una reserva generada = estimación por persona × personas presentes (confirmadas presentes, o presentes, con mínimo 1). El pagador por defecto es el primer integrante; en trayectos propios, la primera persona del grupo | l. 9497–9500, 9518, 9544, 9563, 9570 | verified |
| RN-42 | Solo se genera alojamiento para paradas con noches > 0 y con personas presentes | l. 9507–9511 | verified |
| RN-43 | Nombre/proveedor obligatorio. Categorías: alojamiento, transporte, actividad, comida, otros. Estados: pendiente, reservado, pagado. Las altas manuales nacen como "reservado" | l. 4470–4486; l. 11199, 11265 | verified |
| RN-44 | Avance de reservas = (reservados + pagados) / total | `computeBookingStats` l. 9591–9594 | verified |
| RN-45 | Las reservas de comida y otros no aparecen en las listas por categoría de Reservas (solo hay pestañas para alojamiento, transporte y actividades) | l. 9724–9729, 9807–9809 | verified / requires validation (si en "Por destino" se ven) |
| RN-46 | "Ver estado de aprobación" vuelve a la puerta (`approved=false`) sin borrar reservas | l. 11331–11336 | verified |

### 6.6 Agenda y experiencias

| ID | Regla | Evidencia | Estado |
|---|---|---|---|
| RN-47 | Calendario: empieza en `startDate` (o en la fecha de hoy si no hay) y avanza según las noches de cada parada. La fecha de regreso **no** limita el calendario | `buildTripSchedule` l. 12350, 12373–12428 | verified |
| RN-48 | Una entrada de agenda necesita título y fecha. La hora por defecto es 10:00. Categorías: actividad, comida, alojamiento, trayecto, nota | l. 4813–4831; l. 13259 | verified |
| RN-49 | Calificación de 1 a 5 con etiquetas ("Malo" … "Imperdible"). La nota media solo cuenta elementos con estrellas | `STAR_LABELS` l. 12287; l. 12596–12600 | verified |
| RN-50 | La foto del recuerdo se comprime (960 px, calidad 0,72) | l. 13056, 13294 | verified |
| RN-51 | El avance del viaje es el % de elementos marcados como completados (trayectos, noches de hotel y actividades) | l. 12569–12596 | verified |
| RN-52 | Eliminar una entrada de agenda no pide confirmación | l. 12719–12731 | verified |

### 6.7 Balance

| ID | Regla | Evidencia | Estado |
|---|---|---|---|
| RN-53 | Cada gasto con pagador (un integrante) y coste > 0 se reparte **a partes iguales** entre sus participantes | l. 10313–10320 | verified |
| RN-54 | Las reservas cuentan como gasto **sea cual sea su estado** (también las pendientes) | l. 10301 (no se filtra por `status`) | verified |
| RN-55 | Gastos sin pagador: suman al total pero no se reparten | l. 10303, 10310 | verified |
| RN-56 | Los gastos pagados por el fondo común no se reparten entre integrantes; los aportes al fondo no modifican el saldo individual | l. 10306–10309, 10336–10339 | verified |
| RN-57 | Saldo neto = Pagó − Cuota + Pagos enviados − Pagos recibidos | l. 10337–10338; rótulo l. 3633 | verified |
| RN-58 | Pagos simplificados: algoritmo voraz (*greedy*) entre deudores y acreedores. En modo uno a uno, neto bilateral menos lo ya pagado. Umbral de 0,5 € | l. 10343–10394 | verified |
| RN-59 | Banner "¡Cuentas saldadas!" cuando hay integrantes, el total es > 0 y lo pendiente es < 0,5 € | l. 10466 | verified |
| RN-60 | Para registrar un pago hacen falta al menos 2 integrantes. Quien paga y quien recibe deben ser distintos. Importe > 0 (`min 0.01`). El pago se guarda en la moneda de presupuesto vigente | l. 10915–10918, 10963–10967, 10975 | verified |
| RN-61 | Para aportar al fondo hace falta al menos 1 integrante y un importe > 0. Se puede aportar con el fondo cerrado | l. 10999–11002, 11024 | verified |
| RN-62 | Al cerrar el fondo, el sobrante se devuelve en proporción a lo aportado por cada uno (si sobran más de 0,5 €). Es reversible ("Reabrir fondo") | l. 10760–10776; l. 11043–11051 | verified |
| RN-63 | Eliminar gasto, pago o aporte no pide confirmación | l. 10732–10738, 10646–10652, 10803–10808 | verified |
| RN-64 | Comprobante opcional (`image/*`, `.pdf`) guardado como dataURL, sin límite de tamaño ni compresión | l. 4659; l. 10948–10956 | verified |

### 6.8 Perfil, notificaciones y datos

| ID | Regla | Evidencia | Estado |
|---|---|---|---|
| RN-65 | Nombre del perfil obligatorio, de 60 caracteres como máximo. Al renombrar se actualizan las fichas con el mismo `viajeroId` en todos los viajes | l. 3913, 2226; l. 14651–14665 | verified |
| RN-66 | Notificaciones pendientes: viaje que empieza en 0–30 días, reservas pendientes, personas sin origen (solo si el viaje tiene orígenes), integrantes sin confirmar. La actividad son las últimas 15 entradas por viaje, con un máximo de 30 | `buildNotifications` l. 14540–14564 | verified |
| RN-67 | Abrir Notificaciones marca todas las pendientes como vistas (`seenNotifications` en el perfil) | l. 14618 | verified |
| RN-68 | "Cerrar sesión" borra solo el perfil; los viajes se quedan. "Borrar todos los datos" borra el perfil y `serbaros_tracker_multitrip_v4`, y recarga | l. 14431–14438; l. 14672–14681 | verified |
| RN-69 | Las estadísticas del perfil cuentan países por el nombre de país de las paradas de la ruta de agenda, no por los países pintados | `computeViajeroStats` l. 14624–14632 | verified |
| RN-70 | Tema: `daylight` u `obsidian` (por defecto, `obsidian`), persistido | l. 5952–5981; l. 13339–13343 | verified |

---

## 7. Datos, almacenamiento, import/export y respaldo

### 7.1 Claves de `localStorage`

| Clave | Contenido | Evidencia | Estado |
|---|---|---|---|
| `serbaros_tracker_multitrip_v4` | `{ activeTripId, trips[] }` | l. 5503, 5722–5744 | verified |
| `geotracker_saved_map_v3` / `geotracker_saved_map_v2` | Formato antiguo de un solo viaje. Se migra a un viaje `trip_migrated_1` si no hay datos v4. **No se borra** tras migrar | `loadAppStore` l. 5693–5712 | verified |
| `serbaros_traveler_theme_v1` | `'daylight'` o `'obsidian'` | l. 5952, 5959 | verified |
| `serbaros_traveler_profile_v1` | `{ id, name, createdAt, seenNotifications[] }` | l. 14327–14333, 14395 | verified |

Datos personales visibles en la UI (**verified**, M03 l. 4322–4418): nombre, fecha de nacimiento, documento, ciudad, país, teléfono, correo y recorrido. Se guardan en texto plano dentro del viaje y viajan en el JSON exportado.

### 7.2 Export unificado — observado en producción

`#btn-export-json` (l. 11750–11776, **verified**):

```
{ version: 4, exportedAt, activeTripId, trips: [...todos los viajes v4...],
  selectedCountries, pinnedCities, budgetTier, budgetCurrency, tripMeta }   // estos 5 campos son del viaje activo
```

- Los campos de nivel superior repiten los del viaje activo para compatibilidad con el formato v3. `pinnedCities` es la copia de la **ruta de agenda** (`syncStateToActiveTrip`, l. 5786) (**verified**).
- Archivo: `serbaros-tracker-<slug-del-título>-<AAAA-MM-DD>.json` (**verified**).
- Las portadas, los comprobantes y las fotos de la agenda van dentro del JSON como dataURL (**inferred**: forman parte de `trips[]` y no se filtran).

### 7.3 Importación

| Caso | Comportamiento | Evidencia | Estado |
|---|---|---|---|
| Archivo con `trips[]` no vacío (p. ej., un export unificado) | **Observado en producción: reemplaza TODOS los viajes existentes** (`appStore.trips = importedTrips`). Si ya hay viajes, se muestra `askConfirm` "¿Cargar viajes del respaldo?". Ese texto no avisa de que se reemplazan, y **no se ofrece ni se crea un backup previo**. Si no hay viajes, no pide confirmación | l. 11794–11812 | verified |
| Archivo de un solo viaje (`selectedCountries`, `pinnedCities` o `tripMeta`, sin `trips`) | **Observado en producción: sobrescribe el viaje cuyo título coincide** (comparación con `trim().toLowerCase()`). Conserva el `id` del existente y reemplaza el contenido entero, **sin confirmación**. Si no hay coincidencia, el viaje se inserta al principio | l. 11813–11846 | verified |
| Portadas importadas | Si `coverImage` supera 450.000 caracteres, se recomprime a JPEG de 1280×800 como máximo, calidad 0,8 | `sanitizeImportedTrip` l. 11786–11792 | verified |
| JSON inválido | Toast "Archivo JSON no válido" | l. 11866–11869 | verified |
| Formato no reconocido | Toast "Formato JSON no reconocido" | l. 11847–11849 | verified |

Prioridad: un archivo con `trips[]` siempre toma la ruta de "reemplazar todo", aunque también traiga los campos v3 (**verified**, orden de los `if`, l. 11794 y 11813).

### 7.4 Pérdida de portadas al llenarse `localStorage` — observado en producción

`persistAppStore` (l. 5722–5744, **verified**):

1. Si `setItem` lanza **cualquier** excepción (no solo `QuotaExceededError`), se recorren **todos los viajes** y se vacía `coverImage` cuando su dataURL supera 500.000 caracteres (umbral en caracteres de la cadena base64, que el producto llama "500 KB").
2. Se reintenta el guardado.
3. **El usuario no recibe ningún aviso.** Solo hay `console.warn`.
4. Si el reintento falla, los datos no se guardan y tampoco se avisa (`console.warn`).

Este comportamiento está en la lista de AGENTS.md de los que **no se replican**.

### 7.5 Otros flujos de datos

| Flujo | Comportamiento | Evidencia | Estado |
|---|---|---|---|
| Informe Word | HTML con BOM descargado como `serbaros-tracker-informe-<fecha>.doc` | l. 12175–12183 | verified |
| Informe PDF | Abre una ventana con impresión automática. Si el navegador bloquea la ventana emergente, descarga `serbaros-tracker-pdf-<fecha>.html` | l. 12152–12171 | verified |
| Informe HTML | `serbaros-tracker-informe-<fecha>.html` | l. 12184–12192 | verified |
| Contenido del informe | KPIs, portada, captura del mapa, itinerario con presupuesto por persona, viajeros (nombre, rol, estado) y países pintados | l. 12062–12134 | verified |
| PNG del mapa | `serbaros-tracker-mapa-<fecha>.png`. Si falla, toast de error | l. 11936–11947 | verified |
| Ruta de ejemplo | "Restaurar ruta Eurotrip" sobrescribe las paradas de la ruta en edición y los países pintados con datos precargados, sin confirmación | l. 11533–11544 | verified |
| Limpiar mapa | Vacía los países pintados y las paradas de la ruta en edición, con confirmación | l. 11720–11747 | verified |
| Borrar todo | No elimina las claves v3/v2. Tras recargar, `loadAppStore` podría volver a migrar datos antiguos | l. 14676–14679 + l. 5693 | verified (código) / requires validation (efecto) |

---

## 8. Estados visibles

### 8.1 Carga

| Estado | Evidencia | Estado |
|---|---|---|
| "Cargando mapa…" con el logo animado (`#map-loader`) | l. 2958–2961, 6596 | verified |
| Búsqueda online: "Buscando "…" en el atlas mundial..." con spinner | l. 7494–7498 | verified |
| "Generando informe completo..." (toast) | l. 12147 | verified |

### 8.2 Vacío (textos literales del código)

| Mensaje | Línea |
|---|---|
| "No hay paradas en la ruta para calcular el presupuesto." | l. 7060 |
| "No has añadido ciudades todavía." | l. 7237 |
| "Aún no hay ajustes registrados." | l. 7714 |
| "Aún no has insertado viajeros…" | l. 8553 |
| "No hay integrantes registrados todavía." | l. 8948 |
| "Aún no tienes viajes creados." | l. 9164 |
| "Empieza tu primer viaje" / "Sin coincidencias" | l. 9211 |
| "Todavía no hay países pintados en tus viajes." | l. 9414 |
| "Sin tramos de transporte registrados todavía." | l. 9427 |
| "No hay reservas en esta sección todavía." | l. 9824 |
| "No hay destinos en la ruta todavía." | l. 10005 |
| "Registra integrantes en el viaje para calcular saldos…" | l. 10471 |
| "Aún no se han registrado pagos de liquidación." | l. 10614 |
| "No hay gastos que coincidan con el filtro." | l. 10699 |
| "Sin aportes al fondo todavía." | l. 10785 |
| "Aún no hay gastos pagados desde el fondo común." | l. 10816 |
| "No hay actividades programadas para este día…" y "Día libre" | l. 12834, 12552 |
| "Aún no hay calificaciones en esta categoría" | l. 12989 |
| "Todavía no hay orígenes." | l. 13957 |
| "Todavía no hay grupos." | l. 14295 |
| "Todo al día. No tienes nada pendiente." / "Cuando crees un viaje…" | l. 14605 |
| "Aún no hay actividad." | l. 14616 |

Todos están **verified**.

### 8.3 Error y aviso

| Estado | Evidencia | Estado |
|---|---|---|
| Error al cargar el mapa: "Error al cargar los datos del mapa. Verifica tu conexión a internet." Se escribe en `#country-list`, que está dentro de un contenedor `hidden`, así que probablemente el usuario **no lo ve**; el loader se retira igualmente | l. 6597–6604; l. 2488–2494 | verified (código) / requires validation (UI) |
| Búsqueda online fallida: "No se pudo conectar con el buscador online…" | l. 7522–7526 | verified |
| Avisos de recorrido incoherente: "X no está en esta ruta…" | l. 13750–13754, 13880 | verified |
| Toasts de validación de fechas, nombre, pago, fondo, grupo, importación y PNG | ver §6 | verified |
| Fallo de cuota de `localStorage`: no hay estado visible | l. 5728–5743 | verified |

---

## 9. Ambigüedades y hallazgos que hay que validar

1. **Acciones destructivas sin confirmación**: eliminar viaje, parada, integrante, reserva o gasto, pago, aporte, tarea, entrada de agenda, historial; "Restaurar ruta Eurotrip"; importar un solo viaje. Las demás acciones destructivas sí piden confirmación (§6). (**verified**)
2. **Aprobación sin validación**: el botón aprueba aunque la preparación esté en 0/3 (RN-38), y cambiar la ruta de agenda solo invalida `routeApproved`, no `approved` (RN-24). (**verified**; la intención **requires validation**)
3. **Personas efectivas**: el Dashboard y Reservas usan confirmados → registrados → mínimo; el Balance usa registrados; la meta de grupo usa el máximo (RN-36, RN-06; l. 10431). (**verified**)
4. **Comida por noche frente a por día** (RN-34). (**verified**)
5. **Gastos pendientes en el Balance** (RN-54) y **fondo común desacoplado de los saldos** (RN-56). (**verified**; si es correcto **requires validation**)
6. **Integridad referencial**: borrar un integrante deja pagadores y participantes huérfanos; los gastos pagados por esa persona dejan de repartirse (l. 10310). La sincronización no limpia reservas de paradas borradas (RN-40). Las claves de `agenda.meta` dependen de los ids de parada (`leg_<id>`, `hotel_<id>_<n>`). (**verified** / impacto **inferred**)
7. **Fuente de datos según la pantalla**: el Planificador, el Presupuesto y los Informes usan la ruta en edición; el Dashboard y el Perfil usan la ruta de agenda. (**verified**)
8. **Textos sin soporte en el código**: "Solo el Líder ve estos datos", "mientras el viaje sea un borrador" y "Invita a tu grupo" (portada, l. 4024) no tienen lógica asociada. (**verified** la ausencia)
9. **Cruce de reservas con la agenda por texto** (`location.includes(nombre de parada)`), que puede asociar mal ciudades repetidas o parecidas. (**inferred**)
10. **Visibilidad real** de `workspace-only` y `trip-context-only` y del error de carga del mapa. (**requires validation** en navegador)
11. **Estadísticas de países**: países pintados en el Dashboard frente a países de las paradas en el Perfil (RN-69). (**verified**)
12. **Moneda de pagos y aportes**: se toma la moneda de presupuesto vigente, no una elegida por el usuario. (**verified**)

---

## 10. Preguntas para el Product Owner

1. ¿Se mantiene la aprobación como un simple acto del organizador, o tiene que exigir la preparación 3/3? ¿Cambiar la ruta de agenda debe cerrar el organizador de reservas?
2. ¿Qué número de personas manda en cada cálculo (confirmados, registrados, mínimo o máximo)? ¿Se unifica?
3. ¿La comida se calcula por noche o por día de estancia?
4. ¿Las reservas en estado "pendiente" deben contar como gasto en el Balance?
5. ¿Cómo se integran el fondo común y los saldos individuales? ¿Los gastos pagados por el fondo se cargan a alguien? ¿Los aportes cuentan como pago?
6. Al borrar un integrante con gastos o pagos, ¿se bloquea, se reasigna o se archiva?
7. ¿Qué rol es "el Líder"? ¿Qué datos ve cada rol (Organizador, Viajero, Pareja, Invitado)?
8. ¿Hay un estado "borrador" del viaje que bloquee la moneda base?
9. ¿Qué acciones destructivas deben pedir confirmación o permitir deshacer?
10. Importación en V1: ¿fusionar, reemplazar con backup automático previo, o elegir viaje a viaje? ¿Cuál es la clave de identidad: `id` o título?
11. ¿Se conservan las claves v3/v2 tras migrarlas? ¿"Borrar todo" debe eliminarlas?
12. ¿Qué límites de tamaño, tipo y retención aplican a portadas, comprobantes y fotos? ¿Deben incluirse en el respaldo JSON?
13. ¿Los informes Word/PDF/HTML tienen que incluir reservas, agenda y balance, y usar la ruta de agenda?
14. ¿Las tasas de cambio fijas son aceptables en V1, o se necesita una fuente de tasas y la moneda por transacción?
15. ¿El "fin" del calendario lo marca la fecha de regreso o la suma de noches?
16. ¿La ruta de ejemplo y su botón de restaurar forman parte del producto o son material de demostración?

---

## 11. Recuento

| Elemento | Total |
|---|---|
| Pantallas / subvistas (P01–P28) | **28** |
| Modales y diálogos (M01–M12) | **12** |
| Recorridos / flujos (J01–J26) | **26** |
| Reglas de negocio y validaciones (RN-01–RN-70) | **70** |
| Claves de `localStorage` | **5** (4 entradas en §7.1; las claves v3 y v2 comparten fila) |
| Estados de carga / vacío / error | 3 / 22 / 6 |
| Ambigüedades | 12 |
| Preguntas para el PO | 16 |

Archivo analizado: `legacy/index.html` (sin modificar). Documento de referencia: `docs/analysis/00-repository-assessment.md`. Destino propuesto: `docs/analysis/01-functional-inventory.md`.

> Nota del coordinador de sesión: spot-check realizado sobre `legacy/index.html` — `MAX_TRIP_ROUTES = 3` (l. 5504), umbral `coverImage.length > 500000` en `persistAppStore` (l. 5732), recompresión `> 450000` al importar (l. 11788) y `appStore.trips = importedTrips` (l. 11807) coinciden con lo descrito. El resto de referencias de línea no se ha revisado una a una.
