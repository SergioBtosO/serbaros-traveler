# 02 · Inventario técnico de la fuente legacy

> Agente: `technical-analyst (Prompt 03)`, en solo lectura, 25-nov-2026. Revisado y aprobado por el Product Owner para incorporarlo al repositorio. Comprobación del coordinador al publicarlo: se confirmaron en `legacy/index.html` el `escapeHtml` sin escape de `'` (l. 6981–6987), `${item.name}` sin escapar en las sugerencias de Nominatim (l. 7439) y `DEFAULT_USER_BACKUP` (l. 5264, países y ciudades visitados del propietario). El resto de referencias a líneas no se han comprobado una por una.

> Agente: `technical-analyst`, en solo lectura, 25-nov-2026. No se editó, creó ni instaló nada, y no se ejecutó ningún comando Git que cambie estado.
> Fuente auditada: `legacy/index.html`, captura de producción de https://traveler.serbaros.com (v33 TailAdmin + parches).
> Etiquetas usadas:
> - **Confirmado**: se ve en el código, con su línea, o se comprobó con un comando.
> - **Interpretación**: deducción razonada, sin ejecutar la app.
> - **Recomendación**: propuesta para V1.
>
> Todas las líneas citadas son de `legacy/index.html`.

## 0. Verificación de la fuente y evidencia de red

| Comprobación | Resultado |
|---|---|
| `sha256sum legacy/index.html` | `5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001`. **Coincide** con `legacy/SHA256SUMS` (**Confirmado**) |
| Tamaño y líneas | 1.175.237 B y 14.773 líneas (`wc`) (**Confirmado**) |
| `curl -sI https://traveler.serbaros.com/manifest.json` (25-nov-2026, 01:02:09 UTC) | `HTTP/1.1 404 Not Found`, `Server: Netlify`, `Content-Type: text/html` (**Confirmado**) |
| `curl -sI …/sw.js` (misma hora) | `HTTP/1.1 404 Not Found` (**Confirmado**) |
| `curl -sI …/service-worker.js` (misma hora) | `HTTP/1.1 404 Not Found` (**Confirmado**) |

No se hizo ninguna otra petición de red.

## 1. Runtime y dependencias

### 1.1 Runtime
- **Confirmado**: es un único HTML monolítico, sin build, sin módulos ES y sin `package.json`. Todo el JavaScript es clásico y vive en ámbito global:
  - un `<script>` para los Custom Elements (l. 4945–4977);
  - un `<script>` principal de unas 9.800 líneas (l. 4980–14770).
- **Confirmado**: hosting en Netlify. Las cabeceras de `legacy/PROVENANCE-headers.txt` traen `Cache-Control: public,max-age=0,must-revalidate` y no traen ninguna cabecera CSP.
- **Confirmado**: `<html lang="es" class="dark" data-theme="obsidian">` (l. 2).
- **Confirmado**: al final del archivo, después de `</html>` (l. 14772), hay un `<script async src="/.netlify/scripts/hud…">` (l. 14773). Lo inyecta el hosting, no es parte de la fuente y lleva identificadores del sitio de Netlify (no se copian aquí).

### 1.2 Dependencias externas

| Recurso | Origen y versión | Cómo se carga | Línea | Integridad (SRI) |
|---|---|---|---|---|
| D3 | `cdn.jsdelivr.net/npm/d3@7`: solo major, sin minor/patch | `<script>` síncrono en `<head>` (bloquea el render) | 32 | No |
| topojson-client | `cdn.jsdelivr.net/npm/topojson-client@3`: solo major | `<script>` síncrono en `<head>` | 33 | No |
| Respaldo de D3 | cdnjs `d3/7.9.0`, después `d3js.org/d3.v7.min.js`, después `unpkg d3@7` | Inyección dinámica secuencial, solo si `!window.d3` | 6074–6081 | No |
| Respaldo de TopoJSON | cdnjs `topojson/3.0.2` (es el paquete **`topojson`** completo, no `topojson-client`), después `unpkg topojson-client@3` | Inyección dinámica | 6082–6087 | No |
| world-atlas | `cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json`: solo major | `fetch` en `loadWorldMap()` | 6572 | No |
| Font Awesome | cdnjs `font-awesome/6.4.0/css/all.min.css` (versión fija) | `<link rel="stylesheet">` | 30 | No |
| Google Fonts | Inter 400–700 y Rubik 500–800, `display=swap` | `<link rel="stylesheet">` | 28 | No aplica |
| Nominatim (OSM) | `nominatim.openstreetmap.org/search` | `fetch` cuando el usuario lo pide | 7502 | No aplica |
| Tailwind CSS | **v3.4.19** precompilado e incrustado (`<style id="tailwind-compiled">`, una línea de 43 KB) | Inline | 1508–1509 | No aplica |

- **Confirmado**: no hay ningún atributo `integrity=` (0 coincidencias), ni `crossorigin`, ni `preconnect`.
- **Interpretación**: con `@7`, `@3` y `@2` el CDN puede servir una minor o patch nueva sin aviso. El respaldo de topojson carga otro paquete con la misma API (`topojson.feature`). Funciona, pero añade una variante.
- **Interpretación**: Google Fonts y los tres CDN reciben la IP y el Referer de cada visitante antes de que haya interacción. Puede ser un problema RGPD, sobre todo con Google Fonts.
- **Interpretación** (licencias, conocimiento externo, no verificado en el archivo): D3, topojson-client y world-atlas tienen licencia ISC. Natural Earth es dominio público. Font Awesome Free usa CC BY 4.0, OFL y MIT. Inter y Rubik usan OFL. Los datos de OSM/Nominatim son ODbL y exigen atribución.

### 1.3 APIs del navegador que usa
Todo lo siguiente está **Confirmado**:
- Almacenamiento: `localStorage`. No hay `sessionStorage`, `indexedDB` ni Cache API.
- Componentes y DOM: `customElements`, `<template>` y `cloneNode`.
- Archivos: `FileReader` (`readAsDataURL` y `readAsText`), `Blob`, `URL.createObjectURL` y descargas con `<a download>`.
- Imágenes: `canvas.toDataURL` (JPEG y PNG), `Image` y `XMLSerializer`.
- Red: `fetch`.
- Ventanas: `window.open` + `document.write` para imprimir.
- Observadores: `ResizeObserver` (l. 12266–12269) y `MutationObserver` (l. 14721, 14768).
- Animación: `requestAnimationFrame`.
- Accesibilidad: el atributo `inert` (l. 14369–14375).
- Otros: `matchMedia`/media queries y `toLocaleDateString` en `es-ES`/`es-CO`.

## 2. Estructura del código

### 2.1 Distribución del archivo
Todas las cifras son **Confirmado** y se midieron con `sed`/`wc`.

| Bloque | Líneas | Tamaño aprox. |
|---|---|---|
| `<head>`: meta, OG, favicon e iconos en data URI | 1–34 | El apple-touch-icon es un PNG en base64 (l. 14) |
| CSS propio principal | 35–1313 | ~64 KB |
| `<style id="airbnb-wide-layout">` | 1315–1416 | |
| `<style id="v32-viajero">` | 1419–1507 | |
| Tailwind 3.4.19 compilado | 1509 | 43 KB |
| CSS de hosts de los Custom Elements (`display: contents`) | 1510–1600 | |
| Marcado: `<app-root>` y 12 `<template>` | 1601–4944 | ~433 KB |
| Script de registro de los Custom Elements | 4945–4977 | |
| Script principal | 4980–14770 | ~612 KB |

- **Confirmado**: el logo SVG se repite inline en al menos 7 líneas de unos 30 KB cada una (l. 1636, 1637, 1845, 3776, 3892, 4062 y 12054). Las líneas de más de 25.000 caracteres suman ~223 KB.

### 2.2 Custom Elements nativos (no son Angular ni Zard)
Todo lo siguiente es **Confirmado**:
- Los hosts de `<app-root>` son 12: `app-header`, `app-dashboard-view`, `app-notifications-view`, `app-profile-view`, `app-planner-view`, `app-booking-view`, `app-agenda-view`, `app-balance-view`, `app-footer`, `app-mobile-nav`, `app-onboarding-view` y `app-modals` (l. 1609–1622).
- Hay una plantilla por host, del tipo `tpl-app-header`, … `tpl-app-modals` (l. 1625, 1856, 2187, 2207, 2256, 2992, 3301, 3491, 3773, 3788, 3887 y 4069). Todos los modales están juntos en `tpl-app-modals` (l. 4069–4944).
- `registerTravelerTailAdminV33Components` (l. 4946–4976) recorre `COMPONENT_MAP` y llama a `customElements.define(tag, class extends HTMLElement { connectedCallback() { … appendChild(tpl.content.cloneNode(true)); this.dataset.mounted = 'true'; } })`.
- No usa Shadow DOM, `observedAttributes`, `disconnectedCallback`, propiedades ni eventos propios. Cada elemento solo «estampa» su plantilla una vez.
- El comentario CSS de la l. 1511 dice «TAILADMIN ANGULAR v33-v2 · STANDALONE COMPONENT HOSTS». **Es engañoso**: no hay Angular.
- **Interpretación**: el orden de carga es imprescindible. El script de registro va detrás de `<app-root>`, y `define()` actualiza de forma síncrona los elementos que ya existen. Por eso el DOM completo está disponible cuando el script principal hace `getElementById` en su nivel superior. Los elementos no tienen encapsulación ni ciclo de vida reales: son «includes» de HTML.
- **Confirmado**: no hay tokens `--z-*` (0 coincidencias). El tema usa 12 variables `--tr-*` (`--tr-bg`, `--tr-surface`, `--tr-surface-2`, `--tr-ink`, `--tr-muted`, `--tr-line`, `--tr-primary`, `--tr-primary-hover`, `--tr-acc`, `--tr-on-acc`, `--tr-gold`, `--tr-icon`) y 218 selectores ligados a `data-theme="daylight"`.

### 2.3 Organización del script principal
**Confirmado**, según los comentarios de sección:
- Datos estáticos:
  - `countryTranslations` (l. 4984);
  - `POPULAR_CITIES` (l. 5167);
  - `DEFAULT_USER_BACKUP` (l. 5264);
  - `CITY_NIGHTLY_RATES_EUR` y tarifas de tramos codificadas (l. 5304–5431);
  - `CURRENCY_RATES` (l. 5434);
  - `CATEGORIES` (l. 5442);
  - `TRANSPORT_MODES` (l. 5454).
- Estado: `state` (l. 5465) y `appStore` (l. 5547).
- Persistencia y migración (l. 5500–5809).
- Estimación de presupuesto (l. 5824–5947).
- Tema (l. 5949).
- Mapa D3 (l. 6042–6970).
- Planner: barra lateral, ciudades e historial (l. 6971–7939).
- Navegación móvil e iPad (l. 7940).
- Modal de viaje y portada (l. 8154).
- Integrantes (l. 8529 y 8801).
- Dashboard (l. 8644 y 9030).
- Booking (l. 9469).
- Balance (l. 10203 y 10891).
- Exportación (l. 11875).
- Agenda (l. 12277).
- Parches versionados: V29 rutas (l. 13359), V31 orígenes y grupos (l. 13557), V32 viajero, perfil y notificaciones (l. 14326) y V28 accesibilidad de modales (l. 14695).
- Arranque: `window.onload` (l. 13346–13355). Antes llama a `loadAppStore()` en el nivel superior (l. 5806–5808).

### 2.4 Manejo de eventos y renderizado
Todo lo siguiente es **Confirmado**:
- Hay 299 `addEventListener` y ningún manejador inline (`onclick=` etc.: 0).
- Hay listeners globales en `document` (`click` y `keydown`, por ejemplo l. 14424–14425 y 14724).
- Se renderiza con plantillas literales asignadas a `innerHTML` (94 usos), y los listeners se vuelven a enlazar después de cada render (por ejemplo l. 9218).
- Hay 159 llamadas a `escapeHtml`, que escapa `& < > "` pero **no `'`** (l. 6981–6987).
- **Parches sobre funciones globales** (monkey-patching):
  - `setAppView` (l. 13526–13527 y otra vez en l. 14466);
  - `renderPinnedCitiesList` (l. 13532–13533 y 14233);
  - `renderAgendaView` (l. 13535);
  - `renderBookingView` (l. 13545);
  - `addCityPin` (l. 13712);
  - `renderCitiesAndRoutes` (l. 14121);
  - `renderAgendaDayPanel` (l. 14277);
  - `renderSubgroupsSubpanel` (l. 14284);
  - `setDashboardTab` (l. 14473);
  - `renderDashboard` (l. 14479);
  - `isMapNeededForCurrentTab` (l. 14507).
- Hay 5 comprobaciones defensivas del tipo `typeof renderX === 'function'`, por ejemplo en la importación (l. 11853–11860).
- `askConfirm` es un diálogo propio, sin `confirm()` nativo, publicado en `window` (l. 14741).
- **Interpretación**: el comportamiento final de una función depende del orden de los parches de versión (V29, V31, V32). Para conocer el flujo efectivo de `setAppView` o `renderPinnedCitiesList` hay que leer hasta tres definiciones encadenadas.

## 3. Estado y persistencia

### 3.1 Modelo en memoria
Todo **Confirmado**:
- `appStore` (l. 5547–5565) guarda la vista y las pestañas de la UI (`view`, `dashTab`, `bookingTab`, `agendaTab`, `balanceTab`, filtros, etc.), además de `activeTripId` y `trips[]`. **Solo se persisten `activeTripId` y `trips`** (l. 5724–5727). La navegación no se persiste.
- `state` (l. 5465–5498) es la copia de trabajo del viaje activo:
  - `selectedCountries`, `routes`, `activeRouteId`, `agendaRouteId`, `pinnedCities`, `routeConfig`, `budgetTier`, `budgetCurrency`, `tripMeta`, `booking`, `agenda` e `history`;
  - más estado de UI y del mapa (`countriesGeo`, `currentProjection`, `rotation`, etc.).
- El ciclo es: `loadTripIntoState` (l. 5746) copia en profundidad del viaje a `state`; `syncStateToActiveTrip` (l. 5772) copia de vuelta; `saveState()` = sincronizar + `persistAppStore()` (l. 5800–5803).
- Se llama 71 veces a `saveState()` y se hacen 28 clonados con `JSON.parse(JSON.stringify(...))`.

### 3.2 Claves de LocalStorage

| Clave | Constante / línea | Lectura | Escritura | Borrado |
|---|---|---|---|---|
| `serbaros_tracker_multitrip_v4` | `MULTITRIP_STORAGE_KEY` (l. 5503) | `loadAppStore` (l. 5683) | `persistAppStore` (l. 5724 y 5736) | «Borrar todos los datos» (l. 14677) |
| `geotracker_saved_map_v3` | `LEGACY_STORAGE_KEY` (l. 5505) | Solo si no hay v4 con viajes (l. 5693) | Nunca | Nunca |
| `geotracker_saved_map_v2` | Literal (l. 5693) | Como respaldo de v3 | Nunca | Nunca |
| `serbaros_traveler_theme_v1` | `THEME_STORAGE_KEY` (l. 5952) | `initSavedTheme` (l. 13341) | `applyAppTheme` (l. 5959) | Nunca |
| `serbaros_traveler_profile_v1` | `VIAJERO_STORAGE_KEY` (l. 14327) | `getViajero` (l. 14329) | `saveViajero` (l. 14332) | Cerrar sesión (l. 14434) y borrar todo (l. 14676) |

Todo lo de la tabla es **Confirmado**.

### 3.3 Forma de los datos
Los campos se describen por tipo; no se copian valores reales.

**`serbaros_tracker_multitrip_v4`** (**Confirmado** por `normalizeTripObject`, l. 5603–5679, y `persistAppStore`):

```
{ activeTripId: string|null,
  trips: [ {
    id: "trip_<epoch>_<rand4>", createdAt: ISO, updatedAt: ISO,
    tripMeta: { title, startDate: "YYYY-MM-DD"|"" , endDate, membersMin:int>=1, membersMax:int>=1,
                baseCurrency: "EUR"|"USD"|"COP", coverImage: dataURL|"" ,
                estimatedBudget: { scope:"person"|"group", amount:number, currency },
                travelers: [ { id, name, birthDate, document, city, country, phone, email, role,
                               status:"confirmed"|"pending", color, viajeroId, livesIn, originCity,
                               joinCity, leaveCity, returnTo, arrivalMode, departureMode } ],
                origins: [ { id:"org_…", name, countryEs, lat|null, lon|null, joinCity, leaveCity,
                             arrivalMode, departureMode } ],
                memberFieldsConfig: { birthDate|document|city|country|phone|email: "optional"|… } },
    selectedCountries: { "<id ISO numérico o nombre>": { color, category, nameEs, nameEn } },
    pinnedCities: [ stop ]   // copia de la ruta de agenda (desnormalizado)
    routes: [ { id, name(<=40), createdAt, pinnedCities:[ stop ] } ]   // máx. 3 (MAX_TRIP_ROUTES)
    agendaRouteId, activeRouteId,
    showRoutes: bool, routeConfig: { curveStyle, dashStyle, width, curvature, colorMode, color, opacity, showArrows },
    budgetTier: "budget"|"mid"|"comfort", budgetCurrency,
    booking: { approved, routeApproved, budgetApproved, membersConfirmed: bool,
               items: [ { id:"bki_…", sourceId?, routeStopId?, category, title, location, code, startDate,
                          endDate, status:"pending"|"reserved"|"paid", cost:number, currency, payerId,
                          participantIds:[], autoParticipants?, participantsManual?, url, notes } ],
               payments: [ { id:"pay_…", fromId, toId, amount, currency, type:"full"|"partial", date,
                             method, notes, receiptName, receiptDataUrl } ],
               fund: { closed: bool, contributions: [ { id:"fc_…", memberId, amount, currency, date, method, notes } ] },
               subgroups: [ { id:"sg_…", name, types:[…], memberIds:[] } ],
               checklist: [ { id, text, done } ] },
    agenda: { entries: [ { id:"ag_…", date, time, type, location, title, notes } ],
              meta: { "<stop_|leg_|bk_ clave derivada>": { done, rating:0-5, review, photo: dataURL } } },
    history: [ { id:"hist_…", ts: ISO, category, message } ]   // máx. 50 (l. 7689)
  } ] }
```

- Forma de `stop` (comentario de la l. 5469 y l. 5625–5630): `{ id:"stop_<epoch>_<rand5>", name, countryEs, countryEn, lat, lon, color, category, connectFromPrev: bool, transportFromPrev: plane|train|bus|car|moto|walk|ship, nights:int, customLodgingCostEur?, customFoodCostEur?, customLegCostEur?, customNightCostEur? }` (**Confirmado**).
- La moneda se guarda como número de coma flotante, en la moneda elegida, con su código. Se convierte a EUR con tasas fijas de «noviembre 2026 aprox.» (EUR 1, USD 1,08, COP 4650; l. 5434–5438). El redondeo es a entero (l. 5985–6002). En la liquidación, cualquier diferencia menor que 0,5 cuenta como cero (l. 10344–10363) (**Confirmado**).
- Los IDs se generan con `Date.now()` + `Math.random().toString(36)` (por ejemplo l. 5646, 6829, 9501 y 13410) (**Confirmado**). **Interpretación**: no son UUID y pueden colisionar en importaciones o en el futuro sync.
- Las claves de `agenda.meta` se derivan de IDs de paradas, tramos e ítems (por ejemplo `leg_${stop.id}` en l. 12390 y `bk_${it.id}` en l. 12436). Al duplicar una ruta, las paradas se copian **con los mismos IDs** (l. 13413) (**Confirmado**). **Interpretación**: las calificaciones y los ítems generados desde la ruta (`sourceId: lodging_<stopId>`) pueden quedar compartidos entre rutas o huérfanos.

**`geotracker_saved_map_v3` / `v2`** (**Confirmado** solo como lectura, l. 5693–5712): `{ selectedCountries, pinnedCities, showRoutes?, routeConfig?, budgetTier?, budgetCurrency?, tripMeta? }`.
- Se migra a un viaje con `id: 'trip_migrated_1'`. Si no hay `tripMeta`, el título por defecto es el del preset personal (l. 5700).
- La clave antigua **no se borra** después de migrar.

**`serbaros_traveler_theme_v1`**: el string `"obsidian"` o `"daylight"` (l. 5955) (**Confirmado**).

**`serbaros_traveler_profile_v1`** (**Confirmado**, l. 14395): `{ id: "vjr_<epoch>_<rand4>", name, createdAt: ISO, seenNotifications: [string] }`.
- **Corrección importante**: la clave del perfil **no** contiene documento, fecha de nacimiento, teléfono ni correo.
- Esos datos personales están en `tripMeta.travelers[]`, dentro de `serbaros_tracker_multitrip_v4` (l. 5508–5515, 5608–5627 y 8884–8895). Cada integrante puede tenerlos, y además el localizador de reserva (`booking.items[].code`, «Localizador / Código reserva / PNR», l. 4505) y recibos de pago (`receiptDataUrl`).

### 3.4 Datos precargados y valores por defecto
- **Confirmado**: `DEFAULT_USER_BACKUP` (l. 5261–5297) es un respaldo personal incrustado en el código («geotracker-backup-2026-11-13.json»). Contiene 9 países marcados como visitados y 19 paradas con coordenadas.
- **Confirmado**: el preset tiene una inconsistencia de datos: `countryEn` lleva nombres en español en varias paradas.
- **Confirmado**: el botón «Restaurar ruta Eurotrip» (`btn-load-preset`, l. 1738 y 11532–11545) **sustituye sin confirmación** los países y las paradas de la ruta que se está editando por las del preset.
- **Interpretación**: el preset es historial de viajes real de una persona, así que es dato personal. No debe usarse como fixture.
- **Confirmado**: `createDefaultEurotripObject()` (l. 5567) se vuelve a ejecutar en cada `normalizeTripObject` solo para obtener el `routeConfig` por defecto (l. 5604).
- **Confirmado**: en el arranque sin datos no se carga el preset (l. 5717–5719).
- **Confirmado**: en `index.html` no hay correos, teléfonos, documentos ni secretos reales. Solo placeholders genéricos, ya inventariados en el informe 00.

### 3.5 Comportamientos destructivos en la persistencia
Todo lo siguiente es **Confirmado**:
1. **Cuota llena**: si `setItem` falla, se vacía `coverImage` en **todos** los viajes cuya portada pase de 500.000 caracteres y se reintenta. No se avisa al usuario: solo hay un `console.warn` (l. 5728–5742). Si el segundo intento también falla, el cambio se pierde en silencio (l. 5741).
2. Cada `saveState` vuelve a serializar todo el almacén, imágenes incluidas (l. 5724).
3. **Borrar todos los datos** (l. 14670–14680) elimina el perfil y `multitrip_v4`, pero **no** `geotracker_saved_map_v3/v2`.
   - **Interpretación**: si quedan claves antiguas, al recargar `loadAppStore` las vuelve a migrar (l. 5693). El borrado no es completo y los datos «resucitan».
4. «Cerrar sesión» solo borra el perfil. Los viajes con datos personales de terceros siguen en el dispositivo (l. 14431–14439).

## 4. Integraciones

### 4.1 Mapa (D3 + TopoJSON + world-atlas)
Todo **Confirmado**:
- Las librerías se cargan con `ensureMapLibraries()` (l. 6074), y desde `window.onload` se llama a `loadWorldMap()` (l. 13352).
- Usa `countries-110m.json`. Los IDs de país son `d.id` (ISO numérico como string, por ejemplo con cero inicial) o, si falta, el nombre con `_` (l. 6582).
- Si hay error, muestra el mensaje «Verifica tu conexión» (l. 6596–6603).
- Proyecciones: Natural Earth, Mercator y ortográfica, esta última con rotación por arrastre (l. 2943–2950 y 6100–6113). El zoom va de 1 a 18.
- La distancia usa `d3.geoDistance`, con Haversine propio de respaldo (l. 5811–5822).
- Los países del mapa solo responden a ratón o toque (`mouseenter`, `click`; l. 6670–6677). La lista lateral es la alternativa.

### 4.2 Nominatim (geocodificación)
Todo **Confirmado** (l. 7489–7530):
- La petición es `GET https://nominatim.openstreetmap.org/search?format=json&q=<encodeURIComponent>&addressdetails=1&limit=6&accept-language=es`, con `fetch` sin cabeceras propias.
- Solo se dispara al pulsar «Buscar» o Enter (l. 7476–7481). Al escribir, solo se filtra `POPULAR_CITIES` en local (l. 7463–7474).
- No hay throttling, debounce, caché, cancelación ni comprobación de `res.ok`.
- Del resultado se toma `address.city|town|village|municipality|state`. Al campo `countryEs` y al campo `country` se les asigna el mismo valor de `address.country`.
- **Atribución**: no aparece «© OpenStreetMap contributors» ni ninguna mención a ODbL en la UI. «OpenStreetMap» solo sale en un `title` (l. 2688) y en un mensaje de «sin resultados» (l. 7421).
- **Interpretación** (política externa, verificar con la versión vigente):
  - la política de uso de Nominatim exige máximo 1 petición/s, identificación de la aplicación, atribución visible y prohíbe el autocompletado;
  - hoy cumple «sin autocompletado», pero no garantiza el límite de 1/s y no muestra la atribución;
  - las búsquedas, que pueden revelar destinos y orígenes, se envían a un tercero junto con el Referer.

### 4.3 Otros
- **Confirmado**: no hay backend, autenticación, analítica propia ni otras API. El «Viajero» es un nombre local, sin credenciales (l. 14388–14400).
- **Confirmado**: los presupuestos se estiman con tablas fijas en el código (l. 5299–5431), no con servicios en tiempo real, aunque los comentarios citen portales de viaje.

## 5. Import / export

### 5.1 Respaldo JSON: exportación
**Confirmado** (l. 11750–11776). El payload es:

```
{ version: 4, exportedAt: ISO, activeTripId, trips: <appStore.trips completo>,
  selectedCountries, pinnedCities, budgetTier, budgetCurrency, tripMeta }   // estos 5 del viaje activo
```

- El archivo se llama `serbaros-tracker-<slug>-YYYY-MM-DD.json`. El slug elimina todo lo que no sea `[a-z0-9]`, y con ello los acentos (l. 11768–11772).
- El export incluye todos los datos personales de los integrantes, los localizadores, los recibos (data URL) y las fotos. Se descarga en claro.

### 5.2 Respaldo JSON: importación
Todo **Confirmado** (l. 11778–11872):
- No se valida el tamaño, el tipo MIME, el esquema ni el campo `version`. Lo único que filtra la entrada es `accept=".json"` (l. 1665).
- **Formato multi-viaje** (`data.trips` no vacío):
  - pide confirmación con `askConfirm`, pero no ofrece hacer antes un respaldo;
  - **reemplaza todo** `appStore.trips` (l. 11795–11811).
- **Formato de un viaje** (v3/v4 parcial):
  - si ya hay un viaje con el mismo título (comparación sin mayúsculas ni espacios), **lo sobrescribe sin confirmación** conservando su id;
  - si no, lo añade al principio (l. 11812–11846).
- Cada viaje pasa por `normalizeTripObject`. Si la portada pasa de 450.000 caracteres, se recomprime (l. 11786–11792).
- Estos son los comportamientos que AGENTS.md manda **no replicar**.

### 5.3 Compresión de imágenes
Todo **Confirmado**:

| Uso | Función | Parámetros | Línea |
|---|---|---|---|
| Portada del viaje | `compressImageDataUrl` | Máximo 1280×800 sin ampliar, JPEG con calidad 0,8. Si no empieza por `data:image` o falla la carga, devuelve el valor original sin tocarlo | 8190–8215, 8448–8456 |
| Portada importada | La misma, solo si pasa de 450.000 caracteres | | 11788–11790 |
| Foto de calificación en la agenda | `compressAgendaPhoto` | Máximo 960 px de lado, JPEG con calidad 0,72 | 13056–13081 |
| Recibo de pago | Ninguna | `accept="image/*,.pdf"`, sin límite de tamaño, se guarda el data URL tal cual | 4659, 10948–10956, 10980–10981 |

- **Confirmado**: `receiptDataUrl` solo se escribe; no se muestra en ningún punto del código (2 coincidencias, l. 5535 y 10981).
- **Interpretación**: un único PDF grande puede llenar la cuota de LocalStorage (normalmente de 5 a 10 MB). Eso dispararía el borrado de portadas del §3.5.

### 5.4 Exportadores de informe y del mapa
Todo **Confirmado**:
- **PNG del mapa** (`captureMapAsDataUrl`, l. 11878–11931, y botón, l. 11934–11946):
  - serializa `#world-map` con `XMLSerializer`, lo pasa a `Image` y lo dibuja en un canvas al doble de tamaño (mínimo 800×450);
  - el fondo es siempre `#020617`, sea cual sea el tema (l. 11906);
  - añade una marca de agua con países, ciudades y km;
  - el archivo se llama `serbaros-tracker-mapa-YYYY-MM-DD.png`.
  - **Interpretación**: los iconos de transporte se dibujan como `<text>` con la fuente «Font Awesome 6 Free» (l. 6425). Una imagen SVG rasterizada no carga fuentes externas, así que en el PNG probablemente salen como recuadros vacíos.
- **Informe** (`buildCompleteReportHtml`, l. 11950–12142): HTML A4 con KPIs, la portada, el mapa en PNG, el itinerario con presupuesto estimado, los viajeros (solo nombre, rol y estado; l. 12128) y los países pintados.
  - Solo usa el viaje activo y el presupuesto **estimado**, no las reservas ni los pagos.
- **Word**: es el mismo HTML con BOM, `application/msword` y extensión **`.doc`** (l. 12176–12180). No es DOCX real.
- **PDF**: `window.open('', '_blank')` + `document.write` con un script que llama a `window.print()` a los 350 ms (l. 12140 y 12152–12158). Si el navegador bloquea la ventana, se descarga `serbaros-tracker-pdf-YYYY-MM-DD.html` (l. 12159–12168). No genera un PDF real.
- **HTML**: `serbaros-tracker-informe-YYYY-MM-DD.html` (l. 12184–12190).

## 6. Verificación PWA

| Capacidad | Estado | Evidencia |
|---|---|---|
| `<link rel="manifest" href="manifest.json">` | Presente | l. 16 (**Confirmado**) |
| `manifest.json` en producción | **404** | curl del 25-nov-2026, 01:02:09 UTC (**Confirmado**) |
| Service worker | **No existe** | 0 coincidencias de `serviceWorker`; `/sw.js` y `/service-worker.js` devuelven 404 (**Confirmado**) |
| Cache API / precaché | **No existe** | 0 coincidencias de `caches.` (**Confirmado**) |
| `beforeinstallprompt` / instalación | No existe | 0 coincidencias (**Confirmado**) |
| Detección de conectividad (`navigator.onLine`) | No existe | 0 coincidencias (**Confirmado**) |
| `theme-color` y `apple-mobile-web-app-title` | Presentes | l. 9–12 (**Confirmado**) |
| `og:image` | Ruta relativa `og-image-inicio-light.png`. El comentario de la l. 15 pide cambiarla por una URL absoluta | l. 15 y 22 (**Confirmado**); su código HTTP **no se verificó** |

- **Conclusión (Confirmado)**: la app **no es una PWA instalable y no funciona offline**.
  - Sin red no se sirve el HTML: no hay service worker y la caché HTTP usa `max-age=0`.
  - Aunque estuviera en caché, D3 y TopoJSON se cargan de forma síncrona desde un CDN y el mapa depende de un `fetch` a jsDelivr.
  - Lo único «offline» es que los datos ya guardados persisten en LocalStorage.
- **Confirmado**: el repositorio tiene `docs/brand/assets/web/manifest.json` (`display: standalone`, iconos 192, 512 y maskable). No está desplegado, y su `theme_color` (`#16233F`) no coincide con los `theme-color` del HTML.

## 7. Riesgos

### 7.1 Seguridad
Todas las rutas de código de esta sección son **Confirmado**. Ninguna vulnerabilidad se ha explotado.
1. **XSS almacenado a través de un respaldo importado o de datos de terceros.** Hay campos que entran en `innerHTML` sin escapar:
   - `city.name` y `city.countryEs` en el panel de presupuesto (l. 7119);
   - `item.name` de Nominatim en las sugerencias (l. 7439);
   - `coverImage` dentro de `style="${coverStyle}"` en las tarjetas del dashboard (l. 9224 y 9235); se valida si empieza por `data:image` solo cuando pasa de 450.000 caracteres;
   - `coverImage` en el `src` del informe (l. 12062);
   - `r.photo` en el `src` de la agenda (l. 13005).
   - **Interpretación**: un JSON preparado puede romper el atributo y ejecutar script en el origen de la app, con acceso a todo LocalStorage.
   - **Interpretación**: el informe PDF se escribe en una ventana `about:blank` abierta por la app, que hereda su origen.
2. **XSS reflejado propio**: el texto buscado se pinta sin escapar en «Buscando "…"» (l. 7497).
3. **Esquema de URL**: el enlace de reserva se escapa con `escapeHtml`, pero no se comprueba el esquema (l. 9873 y 9988). `input type="url"` (l. 4564) no impide `javascript:`, y un import no pasa por el formulario.
4. `escapeHtml` no escapa `'` (l. 6981–6987).
5. No hay CSP, ni SRI en los recursos de CDN, y hay respaldos que cargan scripts de tres CDN distintos (l. 6074–6087).
6. Los IDs y claves dependen de `Math.random` (sin impacto criptográfico hoy, sí en integridad).

### 7.2 Privacidad
1. Hay datos personales de terceros (integrantes: documento, fecha de nacimiento, teléfono, correo, ciudad y país), localizadores de reserva, recibos y fotos **en claro en LocalStorage** (**Confirmado**). Los expone cualquier XSS, una extensión del navegador o un equipo compartido.
2. El respaldo JSON exporta todo eso sin minimizar ni cifrar (l. 11753–11762) (**Confirmado**).
3. Cerrar sesión no borra los viajes, y «Borrar todo» no borra las claves antiguas (§3.5) (**Confirmado**).
4. El código lleva incrustado historial de viajes real (`DEFAULT_USER_BACKUP`) (**Confirmado**).
5. El `history` guarda nombres de integrantes en sus mensajes (por ejemplo l. 8907) y se muestra en notificaciones (l. 14560) (**Confirmado**).
6. Terceros que reciben IP y Referer: Google Fonts, cdnjs, jsDelivr y Nominatim. A Nominatim se le envían además los destinos buscados (**Confirmado** el flujo; el impacto legal es **Interpretación**).

### 7.3 Accesibilidad
- **Confirmado (aspectos positivos)**:
  - 14 `role="dialog"` y 12 `aria-modal`;
  - foco atrapado, Escape universal y foco devuelto al cerrar (l. 14695–14737);
  - `askConfirm` con `role="alertdialog"`;
  - toast con `role="status" aria-live="polite"` (l. 4307);
  - `inert` durante el onboarding;
  - `prefers-reduced-motion` (l. 465);
  - 80 `<label>` y 78 `aria-label`.
- **Confirmado (carencias)**:
  - el mapa SVG no tiene nombre accesible ni manejo por teclado (l. 2956 y 6670–6677);
  - solo hay 6 `alt=`;
  - los estados se comunican sobre todo por color (categorías y paleta);
  - el foco atrapado de `askConfirm` solo alterna entre dos botones (l. 14760).
- **Interpretación**: falta una auditoría con lector de pantalla y contraste en los dos temas; no se ejecutó.

### 7.4 Rendimiento
- **Confirmado**:
  - el HTML pesa 1,17 MB sin minificar, con unos 223 KB de logos SVG repetidos;
  - los dos scripts del `<head>` son síncronos;
  - `saveState` serializa y clona todo el almacén, imágenes incluidas, en cada cambio (71 llamadas);
  - el mapa se vuelve a renderizar completo al cambiar el tamaño, aunque con `requestAnimationFrame` (l. 12258–12269).
- **Interpretación**: con varias portadas y recibos, cada pulsación implica serializar varios MB de forma síncrona en el hilo principal.

### 7.5 Mantenibilidad
**Confirmado**:
- todo es global, en un solo archivo;
- monkey-patching por versiones (§2.4);
- se mezclan lógica de dominio (reparto, liquidación, presencia), DOM y persistencia;
- `pinnedCities` está desnormalizado (copia en el viaje y en cada ruta);
- las tasas de cambio y las tarifas están fijas en el código;
- no hay tests, lint ni tipos;
- conviven cuatro bloques CSS más Tailwind 3 compilado, con 341 `!important` en el CSS propio;
- comentarios engañosos («TAILADMIN ANGULAR», l. 1511).

## 8. Deuda técnica priorizada
| # | Deuda | Severidad (Interpretación) | Evidencia |
|---|---|---|---|
| 1 | XSS en `innerHTML` y atributos con datos importados o de terceros | Alta | l. 7119, 7439, 7497, 9224, 12062, 13005 |
| 2 | Borrado silencioso de portadas al llenarse la cuota; pérdida silenciosa si falla el reintento | Alta | l. 5728–5742 |
| 3 | La importación reemplaza o sobrescribe sin respaldo previo | Alta | l. 11795–11846 |
| 4 | Datos personales en claro en LocalStorage y en el export | Alta | §3.3 y §5.1 |
| 5 | Recibos sin límite ni compresión | Media | l. 10948–10956 |
| 6 | Sin PWA ni offline; recursos de CDN sin SRI ni versión exacta | Media | §1.2 y §6 |
| 7 | «Borrar todo» incompleto (las claves v3/v2 resucitan) | Media | l. 14670–14680 y 5693 |
| 8 | «Restaurar ruta Eurotrip» sobrescribe sin confirmación y usa datos personales | Media | l. 11532–11545 |
| 9 | Dinero en coma flotante, tasas fijas, redondeo a entero y umbral de 0,5 | Media | l. 5434–5438, 5985–6002 |
| 10 | Falta atribución de OSM y límite de peticiones a Nominatim | Media | l. 7489–7530 |
| 11 | IDs no únicos de forma robusta; IDs de parada compartidos al duplicar una ruta | Media | l. 6829 y 13413 |
| 12 | El «Word» es HTML `.doc`; el «PDF» depende de `print()`; los glyphs no salen en el PNG | Baja | l. 12176, 12152 y 6425 |
| 13 | Monkey-patching y estado global | Baja (para la migración) | §2.4 |

## 9. Notas de migración a V1

En todos los puntos se indica **Recomendación** salvo donde dice otra cosa.

1. **Custom Elements, no Angular**: cada `tpl-app-*` es una referencia de marcado y estilo, no un componente que se pueda portar. Se reconstruye con componentes standalone y Zard instalado por CLI. Los tokens `--tr-*` se pasan a tokens de tema de Tailwind v4 (la fuente es Tailwind 3.4.19).
2. **Lector legacy (adaptador de importación)**, idempotente y con fixtures sintéticos sin datos personales. Debe leer:
   - `serbaros_tracker_multitrip_v4` (`{activeTripId, trips[]}`);
   - `geotracker_saved_map_v3/v2`;
   - el JSON de export `version: 4`, con los cinco campos del viaje activo duplicados;
   - el JSON de un solo viaje v3.
   Hay que reproducir los valores por defecto de `normalizeTripObject` (l. 5603–5679): `nights`, con 0 en la primera parada y 2 en las demás; `transportFromPrev='plane'`; `connectFromPrev!==false`; máximo 3 rutas; nombre de ruta de hasta 40 caracteres; `agendaRouteId` y `activeRouteId` válidos.
3. **Nunca** borrar ni reescribir las claves legacy sin respaldo descargado, round-trip probado y restauración. La migración a Dexie debe ser de copia y dejar LocalStorage intacto hasta confirmar.
4. **Modelo**:
   - `Money` con decimales enteros (minor units) y moneda;
   - `ExchangeRate` versionada con fecha, en lugar de tasas fijas;
   - IDs `crypto.randomUUID()` conservando los IDs legacy como identificador de origen;
   - `pinnedCities` derivado de la ruta de agenda, no persistido dos veces;
   - claves de agenda por ID de ruta + parada.
5. **Archivos**: guardar portadas, fotos y recibos como `Blob` en IndexedDB detrás de un puerto `FileStorage`. Aplicar límites de tipo y tamaño, compresión configurable (mantener 1280×800 a 0,8 y 960 a 0,72 como valores de partida) y una política de retención. No borrar nunca una imagen por cuota sin avisar.
6. **Import seguro**: validar con esquema (por ejemplo zod), con límite de tamaño y saneando URLs (`http(s):` y `data:image/(jpeg|png|webp)`). Previsualizar lo que se va a importar, hacer un respaldo automático antes y ofrecer fusionar en lugar de sobrescribir por título.
7. **Plantillas**: plantillas de Angular (escape por defecto), sin `innerHTML` y con `[href]` saneado. Añadir CSP, auto-hospedar D3, topojson-client, world-atlas, las fuentes e iconos con versiones exactas en el lockfile, y quitar Google Fonts del CDN.
8. **Geocoder**: puerto `Geocoder` con un adaptador de Nominatim que limite a 1 petición/s, cachee resultados, use `AbortController` y muestre «© OpenStreetMap contributors». Valorar un proxy propio en V2.
9. **Exportadores**: puerto de export.
   - El PNG se genera con los iconos incrustados como `<path>` y fondo según el tema.
   - El «Word» se decide con el Product Owner: DOCX real o mantener HTML.
   - El PDF puede seguir siendo la impresión del navegador si se documenta.
10. **PWA real** en V1: manifest desplegado (alinear `theme_color`), Angular service worker con precaché del shell, del mapa y de las librerías, y pruebas Playwright en modo offline.
11. **Privacidad**: los campos sensibles de los integrantes deben ser opt-in según `memberFieldsConfig`. Minimizar el export (dar opción de excluir datos personales y recibos), hacer que «Borrar todo» cubra todas las claves y bases, y decidir qué hace cerrar sesión.
12. **Tests de caracterización** antes de reescribir: liquidación, reparto por presencia, estimación de presupuesto y normalización de datos legacy. Usar fixtures sintéticos derivados de las formas del §3.3.

## Decisiones que necesitan al Product Owner
1. ¿Se conserva la importación del formato de un solo viaje v3 («geotracker») y del JSON multi-viaje v4 con el bloque duplicado del viaje activo? ¿Hasta qué versión?
2. Política de importación: ¿fusionar, reemplazar con respaldo previo obligatorio o importar como copia? ¿Qué hacer si coinciden el título o el id?
3. ¿Se migra la clave del perfil (solo nombre y notificaciones vistas) al nuevo modelo, o el «Viajero» se rehace?
4. Datos sensibles de los integrantes (documento, fecha de nacimiento, teléfono, correo) y localizadores (PNR): ¿se mantienen en V1? ¿Cifrados en local? ¿Se incluyen en el export por defecto?
5. Recibos: tipos permitidos (imagen o PDF), tamaño máximo, retención y si van en el respaldo.
6. ¿Se elimina `DEFAULT_USER_BACKUP` y el botón «Restaurar ruta Eurotrip»? Contienen historial personal real.
7. Tasas de cambio: ¿fijas y editables por viaje, o de una fuente externa (lo que implica una dependencia de red y otra integración)?
8. Exportación «Word»: ¿DOCX real o HTML `.doc` como ahora? ¿El informe debe incluir reservas y pagos reales o solo la estimación?
9. ¿El alcance de V1 incluye PWA instalable y offline, con service worker y precaché del mapa?
10. Geocodificación: ¿Nominatim público directo desde el cliente es aceptable en V1, con atribución y límite, o se pasa por proxy o proveedor?
11. «Cerrar sesión»: ¿debe borrar los viajes con datos personales de terceros del dispositivo, o solo el perfil?

## Pendientes / no verificado
- No se ejecutó la app en un navegador. Todo el comportamiento en tiempo de ejecución (XSS, glyphs en el PNG, resurrección de claves v3/v2 tras «Borrar todo», límites reales de cuota) es **Interpretación** a partir del código.
- No se comprobó el código HTTP de `og-image-inicio-light.png` ni de los iconos. Solo se hicieron las peticiones autorizadas (`manifest.json`, `sw.js`, `service-worker.js`).
- No se verificó qué versión exacta sirven hoy los CDN para `d3@7`, `topojson-client@3` y `world-atlas@2`.
- Las condiciones de la política de Nominatim y las licencias de terceros se citan de memoria. Hay que confirmarlas con las fuentes oficiales vigentes.
- No se hizo una auditoría de accesibilidad con herramientas (axe, lector de pantalla, contraste) ni una medición de rendimiento (Lighthouse, tamaño real de LocalStorage con datos).
- No se trazaron por completo los algoritmos de reparto por presencia (l. 13557–14325) ni de liquidación (l. 10264–10411). Le corresponden al inventario funcional y a los tests de caracterización.
- No se comparó con `legacy/reference/index-diseno.html`.
- No se verificó si existen en producción claves `geotracker_saved_map_v3/v2` reales, porque no se accedió a ningún navegador de usuario.
