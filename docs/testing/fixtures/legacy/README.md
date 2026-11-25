# Fixtures legacy anonimizados (TV1-003)

Fixtures **sintéticos** de los formatos de datos que produce y acepta la fuente legacy
(`legacy/index.html`, captura de producción v33 del 25-nov-2026,
SHA-256 `5279957d…b228001`, verificado al crear estos fixtures). La fuente es de solo lectura: estos
archivos se derivaron leyendo su código, sin modificarlo.

Fuentes: `docs/analysis/02-technical-inventory.md` §3 y §5 y `docs/analysis/01-functional-inventory.md` §5–§7.
Todas las líneas citadas (`l. NNNN`) son de `legacy/index.html`.

## Privacidad

Todo es inventado: nombres `Viajera/Viajero Ejemplo N`, documentos `X000000NT`, correos
`@example.com`, teléfonos `+00 000 000 000`, localizadores `TESTnn`, URL `https://example.com/…`.
No se ha reutilizado nada de `DEFAULT_USER_BACKUP` (l. 5261–5297) ni del preset Eurotrip (l. 5567),
que contienen historial real del propietario: se usan otras ciudades (Italia, Francia, Grecia, Japón,
México, Austria) y fechas de 2027. Las imágenes son siempre el mismo data URI PNG de 1×1 px
(114 caracteres); no hay fotos reales.

## Inventario

| Archivo | Clave / origen | Qué cubre |
|---|---|---|
| `localstorage-multitrip-v4.json` | Valor de `serbaros_tracker_multitrip_v4` (`persistAppStore`, l. 5722–5744) | 2 viajes. **Viaje A** completo: 3 rutas (máximo `MAX_TRIP_ROUTES`), ruta en edición (`activeRouteId` = «Ruta 2 (copia)») ≠ ruta de agenda (`agendaRouteId` = «Ruta 2»), paradas con nombre repetido (Roma ×2, Florencia ×2), la copia comparte IDs de parada con su original (l. 13413), 4 integrantes con PII sintética, 2 orígenes, `livesIn` a origen y a `__dest__`, `joinCity`/`leaveCity`, reservas `pending`/`reserved`/`paid` en 5 categorías, ítems generados desde la ruta (`lodging_`, `transport_`, `ownleg_arr_`), reparto manual (`participantsManual`), pagador `__fund__`, ítem sin pagador, gasto en USD, pagos parcial y total (uno con recibo), fondo con 2 aportes, subgrupo con 2 tipos, checklist por defecto + una tarea propia, agenda con 3 entradas y 5 claves de `agenda.meta` (`leg_`, `hotel_`, `bk_`, `ent_`) con valoraciones y una foto, bitácora con las 7 categorías. **Viaje B** mínimo: recién creado, sin paradas, con el Viajero como organizador. |
| `localstorage-saved-map-v3.json` | Valor de `geotracker_saved_map_v3` (solo lectura, l. 5693–5712) | Un viaje del formato antiguo con `tripMeta`, `routeConfig`, coste personalizado y un tramo cortado (`connectFromPrev:false`). |
| `localstorage-saved-map-v2.json` | Valor de `geotracker_saved_map_v2` (literal, l. 5693) | Ejemplo mínimo aceptado: solo `selectedCountries` + `pinnedCities`, con paradas **sin** `nights`/`transportFromPrev`/`connectFromPrev` (ejercita los valores por defecto). Ver «v2 vs v3». |
| `localstorage-theme-v1.json` | Valor de `serbaros_traveler_theme_v1` (l. 5952–5960) | El string `daylight`. Ver nota de formato. |
| `localstorage-profile-v1.json` | Valor de `serbaros_traveler_profile_v1` (l. 14327–14333, 14395) | Perfil con `id`, `name`, `createdAt`, `seenNotifications`. Su `id` es el `viajeroId` de la organizadora en los viajes A y B. |
| `export-unificado.json` | Archivo descargado por `#btn-export-json` (l. 11750–11776) | `version: 4` + `trips` (los mismos 2 viajes) + los 5 campos v3 del viaje activo. |
| `export-un-viaje-v3.json` | Archivo de respaldo de un viaje (rama de importación l. 11813–11846) | Mismo contenido que v3 con otro título (no coincide con ningún viaje de los fixtures, así que la importación legacy lo **insertaría** en vez de sobrescribir). |
| `edge-cases/viaje-sin-rutas.json` | `multitrip_v4` | Viaje v4 sin `routes`/`agendaRouteId`/`activeRouteId` (anterior a las rutas alternativas) y viaje con `routes: []`, `agendaRouteId` inexistente y `activeRouteId: null`. **No** es un punto fijo de `normalizeTripObject`: debe normalizarse. |
| `edge-cases/integrante-huerfano-pagador.json` | `multitrip_v4` | Integrante `trv_1803000900000_gone` borrado (RN-20, l. 9015–9027) que sigue como `payerId`, en `participantIds`, como `toId` de un pago, como `memberId` de un aporte y en un subgrupo. Fondo cerrado. |
| `edge-cases/portada-placeholder.json` | `multitrip_v4` | Viaje con `coverImage` data URI (placeholder del data URI real comprimido) y viaje con `coverImage: ""` (como queda tras el vaciado silencioso por cuota, l. 5728–5737). |
| `edge-cases/moneda-cop.json` | `multitrip_v4` | `baseCurrency`, `budgetCurrency` y `estimatedBudget` en COP, ítems y aportes en COP mezclados con un ítem en EUR. |
| `edge-cases/fechas-sin-regreso.json` | `multitrip_v4` | `startDate` sin `endDate`, y viaje sin ninguna fecha (la UI las exige, l. 4127/4134, pero `normalizeTripObject` acepta `""`, l. 5653–5654). |

**No se creó `export-multiviaje-v4.json`**: la fuente solo tiene un exportador JSON (`btn-export-json`) y
siempre produce el export unificado. «Multi-viaje» es simplemente cualquier archivo con `trips[]` no
vacío (l. 11794), y `export-unificado.json` ya lo cubre.

## Verificación realizada

1. Validación JSON de todos los archivos con `python -I -c "import json,sys;json.load(open(sys.argv[1],encoding='utf-8'))"`.
2. **Punto fijo de `normalizeTripObject`**: se extrajo el código real de l. 5503–5545 y 5567–5679
   (con `DEFAULT_USER_BACKUP` sustituido por un objeto vacío, que solo afecta a campos que esa función
   no usa) y se ejecutó con Node sobre cada viaje. Todos los viajes de `localstorage-multitrip-v4.json`,
   `export-unificado.json` y de los casos límite (salvo `viaje-sin-rutas`) salen **idénticos, incluido
   el orden de claves**, de `normalizeTripObject`. Es decir: tienen exactamente la forma que el legacy
   persiste tras cargarlos. `viaje-sin-rutas`, v3, v2 y el export de un viaje se normalizan sin error
   (v2 recibe el título por defecto del preset, ver abajo).

## Esquemas

Notación: `?` = puede faltar; «def.» = valor que aplica `normalizeTripObject` (l. 5603–5679) si falta o es falsy.

### 1. `serbaros_tracker_multitrip_v4`

Escrito con `JSON.stringify({ activeTripId, trips })` (l. 5724–5727). La navegación de `appStore` **no** se persiste.
Lectura: `loadAppStore` (l. 5683–5690) solo lo usa si `trips` es un array no vacío; si `activeTripId` falta, usa el primero.

```
{ activeTripId: string | null,
  trips: Trip[] }
```

**Trip** (orden de claves de `normalizeTripObject` y de `syncStateToActiveTrip`, l. 5772–5797):

| Campo | Tipo | def. / notas |
|---|---|---|
| `id` | `"trip_<epoch>_<rand4>"` (l. 8501) | def. nuevo id. Migrado: `trip_migrated_1`. Importado de un viaje: `trip_<epoch>_imp`. |
| `createdAt`, `updatedAt` | ISO 8601 | def. ahora. `updatedAt` se reescribe en cada `saveState`. |
| `tripMeta` | objeto, ver abajo | |
| `selectedCountries` | `{ [countryId]: { color, category, nameEs, nameEn } }` (l. 6697–6714) | def. `{}`. La clave es el id ISO numérico del TopoJSON como string con ceros (`"040"`) o, si falta, el nombre con `_` (l. 6581). `category` ∈ `visited`, `wishlist`, `favorite`, `lived`, `custom` (l. 5442–5448). |
| `pinnedCities` | `Stop[]` | Copia desnormalizada de la **ruta de agenda** (l. 5667, 5786). Se mantiene por compatibilidad v3. |
| `routes` | `Route[]`, 1–3 | def. si falta o está vacío: `[{ id:"route_1", name:"Ruta 1", createdAt: ahora, pinnedCities: normCities(t.pinnedCities) }]` (l. 5634–5641). Se recorta a 3. |
| `agendaRouteId` | id de ruta | def. `routes[0].id` si no existe (l. 5642). |
| `activeRouteId` | id de ruta (ruta en edición) | def. `agendaRouteId` si no existe (l. 5643). |
| `showRoutes` | boolean | def. `true`. |
| `routeConfig` | `{ curveStyle: arc\|geodesic\|straight, dashStyle: animated\|dashed\|dotted\|solid, width: number, curvature: 0–85, colorMode: custom\|transport\|target, color, opacity, showArrows: bool }` (l. 5479–5488) | Se mezcla sobre el valor por defecto (`arc`, `animated`, 2.2, 35, `custom`, `#38bdf8`, 0.9, `true`). |
| `budgetTier` | `budget` \| `mid` \| `comfort` | def. `mid`. |
| `budgetCurrency` | `EUR` \| `USD` \| `COP` (l. 5435–5439) | def. `tripMeta.baseCurrency` o `EUR`. |
| `booking` | objeto, ver abajo | def. `getDefaultBookingObject()` (l. 5526–5544). |
| `agenda` | `{ entries: AgendaEntry[], meta: { [clave]: Meta } }` | def. `{ entries: [], meta: {} }`. |
| `history` | `HistoryEntry[]`, máx. 50 (l. 7689) | def. `[]`. |

**tripMeta**

| Campo | Tipo | def. / notas |
|---|---|---|
| `title` | string | def. `"Viaje sin título"`. |
| `startDate`, `endDate` | `"YYYY-MM-DD"` o `""` | def. `""`. |
| `membersMin`, `membersMax` | entero ≥ 1 | def. 2 y 8 (`parseInt`, l. 5655–5656). |
| `baseCurrency` | `EUR`\|`USD`\|`COP` | def. `t.budgetCurrency` o `EUR`. |
| `coverImage` | data URL (JPEG ≤1280×800, calidad 0,8; l. 8190–8215) o `""` | def. `""`. En producción puede pasar de 500 000 caracteres. |
| `estimatedBudget` | `{ scope: person\|group, amount: number, currency }` | def. `person`, 0, `baseCurrency`. |
| `travelers` | `Traveler[]` | def. `[]`. |
| `origins` | `Origin[]` | def. `[]` (se conserva tal cual si es array). |
| `memberFieldsConfig` | `{ birthDate, document, city, country, phone, email: "optional"\|"required" }` (l. 8752–8782) | Se mezcla sobre todo `optional`. |

**Traveler** (l. 5606–5626; cada campo string def. `""` salvo los indicados)

`id` (def. `trv_<epoch>_<i>`; normal `trv_<epoch>_<rand4>`, l. 8911; el del Viajero `trv_<epoch>_me`, l. 14341),
`name` (def. `Integrante N`), `birthDate` (`YYYY-MM-DD`), `document`, `city`, `country` (nombre en español de
`countryTranslations`, l. 8808–8817), `phone`, `email`, `role` (`Organizador`\|`Viajero`\|`Pareja`\|`Invitado`,
def. `Viajero`), `status` (`confirmed`\|`pending`; cualquier otro valor → `confirmed`), `color` (def. `TRAVELER_PALETTE[i % 8]`),
`viajeroId` (id del perfil `vjr_…`), `livesIn` (id de `Origin`, `"__dest__"` = vive en el destino, o `""`),
`originCity` (campo V30; `migrateV30Origins` lo convierte en origen y lo **borra**, l. 13604–13624, pero
`normalizeTripObject` lo vuelve a poner como `""`), `joinCity`, `leaveCity` (**nombres** de parada, no ids;
se resuelven por nombre normalizado, l. 13734–13759), `returnTo` (texto libre), `arrivalMode`, `departureMode`
(modo de `TRANSPORT_MODES` o `""` = heredar del origen / `plane`).
Datos personales: `birthDate`, `document`, `city`, `country`, `phone`, `email`.

**Origin** (`makeOrigin`, l. 13583–13593): `{ id:"org_<epoch>_<rand4>", name, countryEs, lat: number|null, lon: number|null, joinCity, leaveCity, arrivalMode, departureMode }`.

**Route** (l. 13409–13414): `{ id: "route_1" | "route_<epoch>_<rand4>", name (≤40), createdAt: ISO, pinnedCities: Stop[] }`.

**Stop** (`addCityPin`, l. 6828–6840; `normCities`, l. 5628–5633):

| Campo | Tipo | def. |
|---|---|---|
| `id` | `"stop_<epoch>_<rand5>"` | — (no se genera si falta) |
| `name`, `countryEs`, `countryEn` | string | — `countryEn` suele venir **en español** (Nominatim con `accept-language=es`, l. 6832) o en inglés si la ciudad viene de `POPULAR_CITIES`; los fixtures tienen ambos casos. |
| `lat`, `lon` | number | — |
| `color`, `category` | string (categorías de país) | — |
| `connectFromPrev` | boolean | `true` salvo `false` explícito |
| `transportFromPrev` | `plane`\|`train`\|`bus`\|`car`\|`moto`\|`walk`\|`ship` (l. 5455–5463) | `plane` |
| `nights` | entero ≥ 0 | 0 en la primera parada, 2 en el resto |
| `customLodgingCostEur?`, `customFoodCostEur?`, `customLegCostEur?` | number en EUR (l. 7193–7221) | ausente |

`customNightCostEur` solo aparece en un `delete` (l. 11520); no lo escribe ningún código actual y no se incluye.

**booking** (`{ ...getDefaultBookingObject(), ...t.booking, items, checklist }`, l. 5670)

| Campo | Tipo / notas |
|---|---|
| `approved`, `routeApproved`, `budgetApproved`, `membersConfirmed` | boolean (l. 11320–11333) |
| `items` | `BookingItem[]` (def. `[]` si no es array) |
| `payments` | `{ id:"pay_…", fromId, toId, amount, currency, type: full\|partial, date: YYYY-MM-DD, method, notes, receiptName, receiptDataUrl }` (l. 10970–10982). `receiptDataUrl` es data URL de imagen o PDF sin comprimir, o `""`. `method` ∈ `Transferencia`, `Bizum / Nequi`, `Efectivo`, `Tarjeta`, `Otro` (l. 4636–4642). |
| `fund` | `{ closed: bool, contributions: [{ id:"fc_…", memberId, amount, currency, date, method, notes }] }` (l. 11025–11033). Métodos sin `Otro` (l. 4703–4708). Si `t.booking` trae `fund` parcial, **no** se completa (mezcla superficial). |
| `subgroups` | `{ id:"sg_…", name, types: ("Pareja"\|"Familia"\|"Habitación"\|"Amigos"\|"Grupo")[], memberIds }` (l. 11163–11167). El comentario de l. 5537 dice `type` (singular): es el formato V30, que `migrateV30Origins` convierte a `types` (l. 13626); `type: "Origen"` se convierte en `origins`. |
| `checklist` | `{ id: "chk_1".."chk_4" \| "chk_<epoch>", text, done }` (l. 5538–5543, 11361). def. las 4 tareas por defecto si no es array. |

**BookingItem**

| Campo | Tipo / notas |
|---|---|
| `id` | `"bki_<epoch>_<rand4>"` |
| `sourceId?` | Solo en ítems generados o editados desde la ruta: `lodging_<stopId>`, `transport_<prevStopId>_<stopId>`, `ownleg_arr_<slugOrigen>_<slugParada>_<modo>`, `ownleg_dep_<slugParada>_<slugDestino>_<modo>` (l. 9508, 9533, 13788–13791; slug = `trSlug`, l. 13558) |
| `routeStopId?` | id de parada (no en `ownleg_`, l. 9566) |
| `category` | `lodging`\|`transport`\|`activities`\|`food`\|`other` (l. 4471–4475) |
| `title`, `location`, `code` (localizador), `url`, `notes` | string |
| `startDate`, `endDate` | `YYYY-MM-DD` o `""` |
| `status` | `pending`\|`reserved`\|`paid` (l. 4482–4484) |
| `cost` | number en `currency` (float; `parseFloat`, l. 11258) |
| `currency` | `EUR`\|`USD`\|`COP` |
| `payerId` | id de integrante, `"__fund__"` (fondo común, l. 10306) o `""` (sin asignar, l. 11212) |
| `participantIds` | ids de integrante |
| `autoParticipants?`, `participantsManual?` | boolean (l. 9521, 11270–11274) |

El orden de claves difiere según el origen del ítem: generado desde la ruta (l. 9513–9523) frente a alta manual (`payload`, l. 11250–11263); los fixtures conservan ambos órdenes.

**AgendaEntry** (l. 13268–13276): `{ id:"ag_…", date: YYYY-MM-DD, time: "HH:MM"|"" , type: activity|food|lodging|transport|note (l. 4826–4830), location, title, notes }`.

**agenda.meta**: claves derivadas (`leg_<stopId>`, `hotel_<stopId>_<n>`, `bk_<bookingItemId>`, `ent_<agendaEntryId>`;
l. 12390, 12417, 12436, 12453) → `{ done: bool, rating: 0–5, review: string, photo: dataURL|"" }` (l. 12331–12341).
Las fotos se comprimen a 960 px, calidad 0,72 (l. 13056–13081).

**HistoryEntry** (l. 7683–7688): `{ id:"hist_<epoch>_<rand3>", ts: ISO, category: route|budget|member|trip|booking|agenda|balance, message }`; se inserta al principio (más reciente primero).

### 2. `geotracker_saved_map_v3` y `geotracker_saved_map_v2`

Nunca se escriben; solo se leen si no hay v4 con viajes (l. 5693–5712): primero v3 y, si no existe, v2.

```
{ selectedCountries?, pinnedCities?: Stop[], showRoutes?, routeConfig?, budgetTier?, budgetCurrency?, tripMeta? }
```

- Solo se migra si hay al menos una parada o un país (l. 5696).
- Se convierte en un único viaje `trip_migrated_1` con `normalizeTripObject`; `tripMeta` por defecto
  `{ title: "Eurotrip desde Medellín", baseCurrency }` (l. 5700). Se ignora cualquier otro campo (no se leen `routes`, `booking`, `agenda` ni `history`).
- La clave antigua **no se borra** tras migrar, y «Borrar todos los datos» tampoco la borra (l. 14676–14679).

**v2 vs v3**: el código **no distingue** los dos formatos; los lee con la misma rama (literal
`'geotracker_saved_map_v2'`, l. 5693). No hay en la fuente ningún escritor ni muestra de v2, por lo que
`localstorage-saved-map-v2.json` es un ejemplo mínimo coherente con lo que el código acepta (sin `tripMeta`
ni `routeConfig`, paradas sin `nights`/`transportFromPrev`/`connectFromPrev`). Su forma histórica real
es **desconocida**.

**tripMeta de la era v3**: tampoco hay escritor en la fuente actual. El fixture usa un subconjunto de los
campos v4 y los integrantes con la forma de `addTravelerToForm` (`{ id, name, role, status, email, color }`, l. 8616–8623).

### 3. `serbaros_traveler_theme_v1`

String sin JSON: `localStorage.setItem(KEY, theme)` y `getItem(KEY) || 'obsidian'` sin `JSON.parse`
(l. 5959, 13340–13342). Valores: `obsidian` (def.) o `daylight`; cualquier otro valor se trata como `obsidian` (l. 5955).
`localstorage-theme-v1.json` contiene el **literal JSON** `"daylight"`; el valor crudo en LocalStorage es `daylight`
sin comillas. Los tests deben hacer `JSON.parse` del fixture y escribir el string resultante.

### 4. `serbaros_traveler_profile_v1`

`JSON.stringify` de `{ id: "vjr_<epoch>_<rand4>", name: string (≤60), createdAt: ISO, seenNotifications: string[] }`
(l. 14332, 14395). Sin documento, nacimiento, teléfono ni correo (C1). `getViajero` lo descarta si no tiene `name` (l. 14329).
Las claves de `seenNotifications` son `start_<tripId>_<startDate>`, `pend_<tripId>_<n>`, `nohome_<tripId>_<n>`,
`trvpend_<tripId>_<n>` (l. 14549–14559) y se sustituyen enteras al abrir Notificaciones (l. 14618).

### 5. Export unificado (`serbaros-tracker-<slug>-YYYY-MM-DD.json`)

`JSON.stringify(payload, null, 2)` (l. 11764):

```
{ version: 4, exportedAt: ISO, activeTripId,
  trips: Trip[],                                   // appStore.trips completo, tras saveState()
  selectedCountries, pinnedCities, budgetTier, budgetCurrency, tripMeta }   // del viaje activo
```

`pinnedCities` es la de la ruta de agenda del viaje activo. Al importar, si `trips` no está vacío **solo**
se usa `trips` + `activeTripId`; los 5 campos v3 se ignoran (l. 11794–11811). `version` no se valida.

### 6. Respaldo de un viaje (importación, l. 11813–11846)

Se acepta cualquier objeto sin `trips` no vacío que tenga `selectedCountries`, `pinnedCities` o `tripMeta`.
Campos leídos: `id?`, `tripMeta?` (def. `{ title: "Viaje importado", baseCurrency }`), `selectedCountries?`,
`pinnedCities?`, `routes?`, `agendaRouteId?`, `activeRouteId?`, `showRoutes?`, `routeConfig?`, `budgetTier?`,
`budgetCurrency?`, `booking?`, `agenda?`, `history?`. Es un superconjunto del formato v3, así que un valor v3
es un respaldo válido. Si el título coincide (`trim().toLowerCase()`) con un viaje existente, lo sobrescribe
conservando su id (comportamiento que **no** se replica, AGENTS.md).

## Uso previsto

- **Tests de caracterización del migrador (S03, TV1-022/TV1-024)**: cargar cada fixture como valor de su
  clave en un LocalStorage simulado, ejecutar el migrador hacia IndexedDB/Dexie y comprobar:
  idempotencia (dos ejecuciones = mismo resultado), round-trip (exportar desde V1 y volver a leer sin pérdida),
  que el origen no se borra hasta validar, y la restauración.
- Asertos mínimos sugeridos por fixture: número de viajes y rutas; `agendaRouteId ≠ activeRouteId` en el viaje A;
  `pinnedCities` = ruta de agenda; paradas repetidas e IDs compartidos entre rutas sin colisión;
  `livesIn: "__dest__"`; `payerId: "__fund__"` y `""`; moneda por ítem; referencias huérfanas conservadas
  (y señaladas) en vez de borradas; `coverImage` vacío o placeholder sin romper; `endDate` vacío;
  normalización de viajes sin rutas; migración v3/v2 a un único viaje; tema `daylight`; perfil sin PII.
- Los importes de los fixtures son ilustrativos; los resultados esperados del Balance se definen en los casos
  financieros (`docs/testing/casos-financieros*`), no aquí.

## Pendientes y no confirmado

- Forma histórica real de `geotracker_saved_map_v2` y del `tripMeta` de la era v3 (no hay escritor en la fuente).
- No hay fixture del formato **V30** (subgrupo `type: "Origen"` + `originCity` con `livesIn` vacío) que
  `migrateV30Origins` convierte al vuelo; conviene añadirlo si el migrador debe cubrirlo.
- Los IDs (`<epoch>`) son plausibles pero no se derivaron de `createdAt`; el migrador no debe suponer relación entre ambos.
- No se incluye una portada grande real (cientos de KB); los umbrales a probar son > 450 000 caracteres
  (recompresión al importar, l. 11788) y > 500 000 (vaciado por cuota, l. 5731). Generarla en el test si hace falta.
