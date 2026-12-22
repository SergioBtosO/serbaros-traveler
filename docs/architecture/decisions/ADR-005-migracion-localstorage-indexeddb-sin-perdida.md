# ADR-005: Migración LocalStorage → IndexedDB sin pérdida

- **Estado:** Aceptado por el PO el 25-nov-2026 (decisión D-19). Ver `docs/agent-work/S00-decisiones-po.md`.

## Contexto
Los usuarios tienen datos en las claves `serbaros_tracker_multitrip_v4`, `geotracker_saved_map_v3`/`_v2`, `serbaros_traveler_profile_v1` y `serbaros_traveler_theme_v1` (02 §3.2), y backups en el **formato unificado de exportación** (v4 + 5 campos del viaje activo, 01 §7.2). El legacy nunca borra v3/v2, y "Borrar todo" no las elimina (02 §3.5).

## Decisión
- Un único ACL, `LegacyFormatReader` (`data-portability/infrastructure/legacy-format`), lee el almacén v4, el v3/v2, el export unificado, el multi-viaje v4 y el de un solo viaje v3, y replica los defaults de `normalizeTripObject` y `migrateV30Origins`.
- La migración es una **copia**:
  1. lectura de solo lectura;
  2. checksum SHA-256;
  3. snapshot crudo en `backups` y opción de descarga;
  4. vista previa con recuentos y avisos;
  5. escritura en una sola transacción;
  6. `MigrationRecord` (idempotencia por checksum, `idMap`).
- v3/v2 solo se migran si v4 no tiene viajes, igual que el legacy. Se avisa de los posibles duplicados.
- Las claves legacy **no se modifican ni se borran**. Borrarlas exige una acción explícita, un backup descargado y la aprobación del PO.
- El tema permanece en LocalStorage con la misma clave (ADR-009).
- Cuando hay recompresión de imágenes, se informa. Nunca se descarta una imagen sin aviso.
- Pruebas: fixtures sintéticos (sin PII) para cada formato, migración repetida (idempotente), datos parciales y round-trip v4 → modelo → v4.

## Identificadores de los datos migrados (S03, D-24)

- Los ids legacy (`trip_…`, `trv_…`, `stop_…`, `vjr_…`) se convierten en **UUID v8 deterministas** (ADR-019): el mismo dato legacy produce siempre el mismo UUID. Esto refuerza la idempotencia por checksum. El id original se conserva en `legacyId` y en el `idMap`.
- Requisito de C7: las paradas que el legacy comparte entre una ruta y su copia deben recibir un UUID distinto en cada ruta (por ejemplo, derivándolo también del id de la ruta), porque `validateTripPlan` rechaza `StopId` repetidos (`STOP_ID_DUPLICATED`).
- **Efecto en V2.x:** dos dispositivos que migran el mismo almacén legacy obtienen los mismos `TripId`. El servidor los trata como el mismo agregado, y las diferencias se resuelven con la regla de conflictos por agregado de ADR-019, no duplicando el viaje.

## Alternativas
1. Mantener LocalStorage: límite de 5–10 MB y serialización completa en cada cambio (02 §7.4).
2. Migrar y borrar las claves: riesgo de pérdida irreversible.
3. Migración perezosa por viaje: complica la idempotencia.

## Consecuencias
- (+) Sin pérdida, reintentable y auditable.
- (−) Durante un tiempo los datos están duplicados en el dispositivo (afecta a la privacidad; ver ADR-007).

## Requiere aprobación del PO
**Sí**:
- ¿qué hacer con las claves v3/v2 y si "Borrar todo" las elimina? (F-Q11);
- ¿se migra el perfil o se rehace el Viajero? (T-Q3);
- formatos soportados y hasta qué versión (T-Q1);
- ¿se incluyen los adjuntos en la migración del respaldo? (F-Q12).

## Ampliaciones (S03, segunda opinión aprobada por el PO, 26-nov-2026)
- **B1, opción A: payload pendiente por viaje.** El modelo V1 de S03 solo tiene `Trip` y `TripPlan`. Lo que aún no tiene dueño (reservas, pagos, aportes, subgrupos, checklist, agenda y experiencias, bitácora y portada) se guarda por viaje en la tabla `legacyPayloads`, en la misma transacción que `Trip`/`TripPlan` y el `MigrationRecord`. Tipo: `PendingTripPayload` (`data-portability/domain/pending-trip-payload.ts`). Puerto de lectura: `PendingTripPayloadStore`.
  - `verifyApplied` cuenta el núcleo más el payload, así que no hay pérdida.
  - S05 y S06 lo consumirán con su propio `MigrationRecord` (p. ej. `sourceKey: 'localStorage#booking-v1'`).
  - La portada queda en el payload hasta que exista `FileStorage` (ADR-017).
  - La tabla está en la versión 2 del esquema `TravelerDb` (dueño: `shared/infrastructure/db`), con borrado en cascada desde `DeleteTrip` (`TripScopedDataEraser`).
- **M2: v4 ilegible.** Si `serbaros_tracker_multitrip_v4` existe pero no se puede leer (JSON truncado o sin `trips[]`), la migración se bloquea con `LEGACY_V4_UNREADABLE` y **no** cae a v3/v2 en silencio. Solo se migra v3/v2 si el usuario lo elige explícitamente (`useOlderFormats`, con confirmación); esa elección forma parte del checksum. El valor crudo de v4 se conserva en el snapshot previo.
- **M3: restaurar un snapshot previo a migrar** revoca en la misma transacción los `MigrationRecord` aplicados desde ese snapshot, para que la fuente se pueda volver a migrar.
- **m1:** las claves `__proto__`, `constructor` y `prototype` se descartan con el aviso `UNSAFE_KEY_DROPPED`.
- **Transacción:** los viajes y el `MigrationRecord` se escriben juntos (`TripChanges.migration`), dentro de `TransactionRunner.run(...)`. Los checksums se calculan antes de abrirla.

## Cambio por D-30 (PO, 26-nov-2026): migración manual
- **No hay migración automática** desde `localStorage`. La versión actual tiene 2 o 3 usuarios reales y el PO gestiona su paso a V1. `MigrateLegacyStorage` sale del flujo (y con él la asignación determinista de UUID y la escritura de `MigrationRecord` ligada a `localStorage`).
- **Aviso al arrancar** si existen claves legacy (v4, v3/v2 o el perfil) y no se cerró: «Exportar mis datos» descarga el volcado `serbaros-traveler-legacy-dump` v1 (las claves **tal cual**, con PII, tras el aviso de ADR-007) y «Empezar de cero» lo cierra para siempre (estado en la tabla `meta` de IndexedDB, TravelerDb v3). Ninguna de las dos escribe ni borra claves legacy; `/respaldo` mantiene «Exportar datos de la versión anterior» mientras existan.
- **Carga**: el PO importa el volcado con TV1-024. El ACL lo lee con la prioridad del legacy (v4 > v3/v2); en un archivo, un v4 ilegible pasa a v3/v2 con el aviso `LEGACY_V4_UNREADABLE` (la vista previa lo muestra). Importar siempre es copia con IDs nuevos, vista previa y, si se reemplaza algo, snapshot previo.
- Se mantienen B1 (payload pendiente por viaje en `legacyPayloads`, en la misma transacción que `Trip`/`TripPlan`), los snapshots con retención (m8) y la revocación de `MigrationRecord` al restaurar (M3), que usarán S05/S06 al consumir el payload.

## Nota por D-37 (PO, 26-nov-2026): borrado opcional tras exportar
- Tras descargar el volcado `serbaros-traveler-legacy-dump` (D-30) y con confirmación explícita mediante `tr-confirm-dialog` (D-21), `EraseLegacyStorage` / `LegacyStorageEraser` permite borrar únicamente las claves legacy de viajes y mapas (`serbaros_tracker_multitrip_v4`, `geotracker_saved_map_v3` y `geotracker_saved_map_v2`).
- Nunca se borran automáticamente ni sin haber exportado antes el volcado. El tema (`serbaros_traveler_theme_v1`) y el perfil (`serbaros_traveler_profile_v1`) **no** se borran.


## Adenda S05 (29-nov-2026): exportar lo consumido del payload sin duplicarlo

**Problema.** Desde S05, bookings y agenda consumen su parte del payload pendiente (B1) sin borrarlo ni reescribirlo. `TripDataGateway.exportAll` solo unía `Trip` + `TripPlan` + payload, así que lo creado o editado en V1 en Reservas y Agenda no salía en el respaldo. Si se añadieran las tablas nuevas sin más, lo consumido saldría dos veces (payload + tablas) y al reimportar se volvería a consumir.

**Cuándo una parte está consumida.** Lo decide la feature dueña, con la marca que ya escribe:
- reservas: existe la puerta del viaje en `bookingGates` (cualquier puerta, como `BookingsWorkspace.read`);
- agenda: existe su `MigrationRecord` (`localStorage#agenda-v1`, checksum con prefijo `<tripId>:`).

Pagos, fondo y aportes y subgrupos los consumirá S06 (finance); hasta entonces siguen siempre en el payload. Lo mismo ocurre con la bitácora y la portada legacy.

### Decisión
1. **Formato nativo v6** (`serbaros-traveler-backup`, `version: 6`). Cada viaje lleva, además del modelo v4 normalizado:
   - `v1.bookings` = `{ schema, gate, items }`;
   - `v1.agenda` = `{ schema, entries, experiences, legacyImport }`.

   Son los registros de cada feature sin `tripId` ni `version`, con `createdAt` y `updatedAt`. El contenido de `data` lo define y valida la propia feature, con sus mappers de registro y su `schema`. Sirven para exportar y restaurar los contratos nuevos de cada `public-api.ts`:
   - bookings: `ExportTripBookings` y `RestoreTripBookings`;
   - agenda: `ExportTripAgenda` y `RestoreTripAgenda`.

   `v1` **ausente** significa «la feature no tiene datos nativos». Es el caso de v5, del export unificado legacy y del multi-viaje v4, y entonces la feature consume el payload como hoy.
2. **El payload solo exporta lo no consumido.** En `trip.booking` y `trip.agenda` va únicamente la parte del payload que la feature aún no ha consumido:
   - con la puerta escrita, salen vacíos `items`, `checklist` y las cuatro aprobaciones, y se mantienen pagos, fondo y subgrupos;
   - con el registro de agenda, salen vacíos `entries` y `meta`.

   Así cada partida o entrada sale **una sola vez**.
3. **El original consumido solo va en los respaldos locales.** El export con `activity: 'complete'` (snapshots `pre-import` y `pre-restore`, verificación) añade `legacyConsumed` con la parte ya consumida, tal cual estaba en el payload. Es inerte: no se cuenta, no se consume y al importarlo vuelve al payload junto a su marca. Restaurar un snapshot devuelve el payload completo (sin pérdida, AGENTS.md). «Exportar respaldo» (`visible`) no lo lleva, igual que el historial borrado (M3).
4. **Importar escribe la marca y los datos en la misma transacción.** `DexieTripDataGateway.apply` hace, por viaje: `DeleteTrip` (si reemplaza) → `ImportTrip`/`ImportTripPlan` → payload (lo no consumido más `legacyConsumed`) → `RestoreTripBookings` → `RestoreTripAgenda`.
   - La puerta y el `MigrationRecord` restaurados hacen que ninguna feature vuelva a consumir.
   - Los registros se escriben con `version: 1`, como `ImportTrip`.
   - El checksum de agenda se recompone con el `tripId` de destino.
   - Si un registro no supera la validación de su feature, la importación entera se deshace (todo o nada). Antes, `conform` descarta los registros ilegibles con el aviso `INVALID_RECORD_SKIPPED`, para que la vista previa no prometa lo que no se escribirá.
5. **Ids.**
   - Restaurar conserva todos los ids.
   - «Importar como copia» y «reemplazar coincidentes» (ADR-014) dan ids nuevos a todo. La sección `v1` y `legacyConsumed` se remapean con el mismo mapa que el viaje (rutas, paradas, integrantes), y los ids que solo existen en ellas (partidas, entradas, archivos, registro) reciben UUID nuevos de `IdGenerator`.
   - El remapeo reescribe los UUID dentro de claves y textos, incluidas `sourceKey` (`lodging_<stopId>`) e `itemKey` (`booking:<id>`). Solo cambia los UUID que identifican algo del viaje: los ya remapeados del viaje, los ids propios de la sección y las claves de la traza `legacy`. Un UUID cualquiera dentro de una URL o una nota del usuario se queda tal cual.
   - Idempotencia:
     - reimportar el mismo archivo con «reemplazar» deja el mismo estado;
     - con «copia» crea otra copia completa (ADR-014), nunca partidas duplicadas dentro de un viaje;
     - las partidas salen de una sola fuente (la tabla, o el payload si no se consumió), así que cada `id` aparece una vez. `sourceKey` **sí puede repetirse** dentro del viaje: todas las actividades de una parada comparten `activity_<stopId>`. *(Corregido el 22-dic-2026: antes decía que no se repetía, y al importar se descartaban partidas válidas.)*
6. **Adjuntos (D-27).** Los blobs nunca van en el JSON.
   - `v1.agenda` lleva la **referencia** de la foto (`FileRef`). «Exportar respaldo» sin adjuntos la quita y la cuenta en `excluded.attachments`.
   - Al restaurar un snapshot local, el gateway lee antes de la transacción los blobs referenciados y los vuelve a guardar después del `DeleteTrip` (que borra `files` por `tripId`). Así restaurar no pierde fotos que siguen en el dispositivo.
   - **D-46 (PO, 30-nov-2026):** con «Incluir adjuntos», cada foto de V1 va además incrustada como data URL (`photoData`). Al importar se valida con `inspectDataUrl` (MIME por magic bytes, 15 MB, D-27) y se guarda con `FileStorage` en la transacción, con un `fileId` nuevo si es una copia. Una foto que no cumple se quita con `ATTACHMENT_DROPPED` y el resto se importa. Los respaldos locales llevan solo la referencia. /respaldo avisa del tamaño del archivo con la casilla marcada.
   - El resumen del export informa del tamaño del archivo. Si pasa de los 50 MB que admite la importación (D-27), /respaldo avisa de que no se podrá volver a importar y propone descargarlo sin adjuntos.
   - Una referencia sin data URL cuyo blob no está en el dispositivo (otro dispositivo, o una copia, que siempre recibe `fileId` nuevos) se quita con el aviso `ATTACHMENT_DROPPED`.
7. **Datos personales (D-07).** Sin «Incluir datos personales», también se vacía el localizador (`code`) de las partidas de `v1.bookings`, y se cuenta en `excluded.bookingCodes`.
8. **Compatibilidad.**
   - El lector acepta v6, v5, el export unificado v4, el multi-viaje v4, un viaje v3 y el volcado legacy.
   - Un v5 se importa como hasta ahora: todo va al payload y cada feature lo consume al abrirse.
   - `RestoreBackup` acepta snapshots v5 y v6.
   - Los v5 exportados entre la fusión de S05 y esta adenda no llevan lo creado en V1 en Reservas ni en Agenda: no hay forma de recuperarlo desde esos archivos.
9. **Recuentos.** `countTrip` suma las partidas, entradas, experiencias y fotos de `v1`. Así la vista previa y `verifyApplied` ven lo mismo antes y después del round-trip.
10. **DuplicateTrip y DeleteTrip.**
    - `DeleteTrip` ya borra todo en su transacción: agenda (con su `MigrationRecord`), reservas, plan, payload, bitácora y `files`. No cambia.
    - `DuplicateTrip` no cambia en esta adenda. Copia las tablas con ids nuevos, y las partidas legacy sin consumir se materializan en la copia. Pero **no copia el payload**: en la copia se pierden la agenda legacy sin consumir, los pagos, el fondo y los subgrupos legacy, la bitácora importada y la portada legacy. Queda como pendiente de trips (no es un archivo de data-portability): copiar el payload no consumido, remapeado, en la misma transacción. **Resuelto en S06** (ver «Adenda S06»).

### Alternativas descartadas
- **Volver a pasar lo consumido a la forma legacy (`booking`/`agenda`) y dejar que se consuma otra vez.** Pierde datos que el formato v4 no tiene (`source`, `manuallyEdited`, fechas de V1, valoraciones de claves V1) y cambia los ids en cada round-trip.
- **Exportar el payload entero más las tablas, sin marcas.** Duplica partidas y obliga a deduplicar al importar.
- **Borrar del payload lo consumido.** Contradice B1 y AGENTS.md (no reescribir datos legacy sin backup).

### Implementación
- Contratos (solo se añaden; nada existente cambia):
  - `bookings/public-api.ts`: `ExportTripBookings`, `RestoreTripBookings` (`application/trip-bookings-portability.ts`; adaptadores `RepositoryExportTripBookings`/`RepositoryRestoreTripBookings`, que validan con los mappers de registro);
  - `agenda/public-api.ts`: `ExportTripAgenda`, `RestoreTripAgenda` (`application/trip-agenda-portability.ts`; adaptadores `Repository*TripAgenda`).
- data-portability:
  - `domain/native-sections.ts` (tipos `v1`, `stripNative`, `countNative`, `remapUuids`);
  - `domain/consumed-legacy.ts` (`consumedParts`, `splitConsumed`, `joinConsumed`);
  - `infrastructure/legacy-format/parse-native-sections.ts` (lectura estructural de `v1`);
  - `DexieTripDataGateway` (`exportAll` con `attachments: 'reference' | 'embedded'`, `conform`, `apply`);
  - `prepareTrips` remapea `v1` y `legacyConsumed` en las copias y compone la traza `legacy`.
- Aviso nuevo `INVALID_RECORD_SKIPPED`: registros nativos que su feature no acepta.

### Pruebas
- Contrato de cada `Export*/Restore*` sobre Dexie (fake-indexeddb).
- Round-trip export → borrar → import → export, idéntico y sin duplicados.
- Payload a medio consumir: reservas sí y agenda no, y al revés.
- Reimportar el mismo archivo dos veces, con reemplazo y como copia.
- Restaurar un snapshot con foto.
- Foto incrustada (D-46): round-trip con los mismos bytes, y una foto por encima del tope que se omite sin abortar.
- Lectura de un v5 previo.
- Todo o nada: un fallo de `RestoreTripAgenda` dentro de `apply` no deja escrito nada (ni payload, ni partidas, ni fotos, ni marcas).
- M3 con el `DexieMigrationLog` real: el `MigrationRecord` restaurado no se revoca.
- «Reemplazar coincidentes» dos veces da el mismo viaje.
- E2E: exportar y reimportar como copia la agenda creada en V1 (escritorio y móvil). Las reservas y las fotos se cubren en integración.

### Riesgos conocidos
- Un error de cuota o de `FileStorage` al guardar una foto **dentro** de la transacción aborta toda la importación, sin escribir nada. Solo son recuperables (se omite la foto y sigue el resto) los fallos que `conform` detecta antes: tope, MIME y blob ausente. Desde S06 (m8), la falta de cuota da `IMPORT_QUOTA_EXCEEDED` y /respaldo ofrece «Importar sin adjuntos».
- El respaldo con fotos incrustadas se monta entero en memoria (`JSON.stringify`), y el base64 ocupa un 33 % más.
- Los snapshots locales pueden pesar el doble con fotos legacy: la data URL en `legacyConsumed` más el blob en `files`.
- Una copia sin «Incluir adjuntos» pierde siempre las fotos de V1 (se avisa con `ATTACHMENT_DROPPED`).
- La validación de `v1` es la de los mappers de registro de cada feature (tipos, enumerados, UUID, fechas, URL segura), más ids únicos (no `sourceKey`, corregido el 22-dic-2026). No comprueba que `routeStopRef`, `payer` o `participants` apunten a paradas o integrantes del propio viaje: un archivo manipulado puede dejar referencias colgantes, que las vistas ya toleran como huérfanas.
- Si `v1.bookings` trae partidas pero no puerta, no hay marca: la parte de reservas que quede en el payload se consumiría también. Un export de la app no lo produce, porque la puerta se escribe al consumir o editar.
- La portada de V1 (`Trip.cover`) sigue sin salir en el respaldo. Restaurar o reemplazar la pierde, porque `DeleteTrip` borra `files` del viaje. Es previo a esta adenda. **Resuelto en S06 (M2)**, ver «Adenda S06».

## Adenda S06 (30-nov-2026): deudas de datos de S05 (M2, `DuplicateTrip`, m8)
Cierra lo que la segunda opinión de cierre de S05 difirió a S06 (`docs/second-reviews/S05/s05-cierre-resolucion.md`). Rama `feature/S06-deudas-datos`. No cambia la versión del respaldo (sigue en v6) ni el esquema de Dexie: los campos nuevos son opcionales y un v6 anterior se lee igual.

### 1. Portada de V1 en el respaldo (M2, patrón de D-46)
- `v1.cover` (`NativeFileRef`: `fileId`, `mimeType`, `sizeBytes`) es la referencia de `Trip.definition.cover`. `v1.coverData` es la imagen como data URL y **solo** va con «Incluir portadas, fotos y recibos» (`exportAll({ attachments: 'embedded' })`). Sin la casilla, `stripNative` deja `cover: null`, quita `coverData` y la cuenta en `excluded.attachments`.
- `countNative` cuenta la portada como un adjunto. `nativeIds` incluye su `fileId`, así que una copia lo renueva.
- Al importar, `conform` aplica los topes de D-27 a `coverData` (`inspectDataUrl(…, 'image')`: MIME por magic bytes y 15 MB). Si no los cumple, o si es una referencia cuyo blob no está en el dispositivo, la portada se omite con `ATTACHMENT_DROPPED` (`v1.cover:<motivo>`) y el resto del viaje se importa. Un `fileId` que no es UUID recibe uno nuevo, para que `ImportTrip` no rechace el viaje.
- `apply` lee el blob antes de abrir la transacción (el incrustado o el del dispositivo). Dentro, lo guarda con `FileStorage.put` **después** de los borrados de `DeleteTrip` y antes de `ImportTrip`, que guarda el `FileRef` resultante. Así, restaurar un snapshot o reemplazar un viaje ya no pierde la portada **mientras su blob siga en el dispositivo** o venga incrustada en el archivo.
- Los snapshots locales llevan solo la referencia, como las fotos (D-46). Límites, con test en `s06-deudas-datos.integration.spec.ts`:
  - Si después del snapshot se cambia o se quita la portada, `SetTripCover` borra el blob anterior.
  - Si un reemplazo o una restauración borra el viaje, `DeleteTrip` borra sus `files`, y el viaje importado o restaurado recibe un `fileId` nuevo. Pasa con «reemplazar todo», «reemplazar coincidentes» y los viajes que una restauración quita.
  - En los dos casos, restaurar el snapshot previo (`pre-import`, `pre-restore` o cualquier otro) deja el viaje sin portada. Las fotos de V1 tienen el mismo límite desde S05.
  - `RestoreSummary.warnings` (nuevo en S06) devuelve el `ATTACHMENT_DROPPED` y /respaldo lo enseña tras restaurar.
  - Evitarlo exige que esos snapshots incrusten los adjuntos o que `DeleteTrip` no borre los blobs que referencia un snapshot retenido. Las dos opciones cambiaban D-46, y el PO decidió dejarlo como está y aceptar la pérdida con aviso (**D-52**, 30-nov-2026, `S06-decisiones-po.md`).
  - Los snapshots anteriores a S06 no llevan `v1.cover`: restaurarlos deja el viaje sin portada, y sin aviso, porque el archivo no la menciona.
- M02 ya no dice que la portada «no entra en el respaldo»: ahora dice que va si se marca la casilla. /respaldo menciona las portadas en el aviso de tamaño.
- La portada legacy (`tripMeta.coverImage`, data URL en el payload) no cambia: sigue en el payload y sigue la misma casilla.

### 2. `DuplicateTrip` copia el payload pendiente
- Puerto de trips `LegacyPayloadCopier` (`trips/application/legacy-payload-copier.ts`), con el adaptador ACL `DataPortabilityPayloadCopier` sobre `CopyPendingTripPayload` (nuevo en `data-portability/public-api.ts`). `DuplicateTrip` lo llama dentro de su transacción, después de copiar el plan, las reservas y la agenda. Le pasa el mapa id original → id de la copia: viaje, paradas (`stopIdMap`), integrantes, orígenes y grupos.
- `copyPendingPayload` (`data-portability/domain/pending-trip-payload.ts`) decide qué se copia:
  - **Reservas** (aprobaciones, partidas y checklist): no, si la copia ya tiene puerta. `CopyTripBookings` la crea al materializar las partidas legacy, así que la copia nunca las vuelve a consumir.
  - **Agenda**: no, si el original tiene su `MigrationRecord` (`localStorage#agenda-v1`), porque `CopyTripAgenda` ya copió sus tablas. Si no, va entera y la copia la consume una vez, con **su propio** `MigrationRecord`, al abrir la Agenda.
  - **Pagos, fondo y aportes, subgrupos**: siempre y en bruto, para que finance los consuma en S06.
  - **Portada legacy** (`coverImage`): tal cual.
  - **Bitácora**: no. La copia empieza la suya, igual que su `ActivityLog`.
- Los ids del mapa se reescriben con `remapUuids` en todo el payload, también en las claves de `agenda.meta` y en `legacy.idMap`. Un UUID que no identifica nada del viaje (en una nota o una URL) no se toca. La traza de la copia lleva como id el de la copia: al importar no casa con el viaje legacy original, pero sí consigo misma, como cualquier viaje de V1 sin traza.
- Los ids propios del payload (partidas, pagos, aportes, subgrupos, checklist y entradas) reciben UUID nuevos (`IdGenerator`), siempre el mismo para el mismo id, también en `agenda.meta` y en `legacy.idMap`. Así, original y copia no comparten ninguno, y finance puede usarlos como clave sin chocar.
- Los ids de **ruta** no se remapean: `CopyTripPlan` no devuelve su mapa de rutas. Las claves de ruta de `legacy.idMap` de la copia siguen siendo las del original. Ningún consumidor las usa hoy (agenda y reservas resuelven paradas e integrantes).
- `MigrationRecord`: la copia no hereda el del original. Si el original ya consumió la agenda, la copia no tiene nada que consumir (`ConsumeLegacyAgendaPayload` devuelve `none`). Si no, la copia crea el suyo al consumirla.
- `PendingTripPayloadStore` gana `put`. Solo lo usa `CopyPendingTripPayload` y nunca pisa el payload de un viaje que ya lo tiene. Las marcas de consumo se leen con el puerto `PayloadConsumptionMarks`, cuyo adaptador `FeaturePayloadConsumptionMarks` usa `ExportTripBookings` y `ExportTripAgenda`.

### 3. Falta de cuota al importar con adjuntos (m8)
- `ApplyImport` traduce la falta de cuota a `IMPORT_QUOTA_EXCEEDED`, venga de `FileStorage.put` o sea el `QuotaExceededError` del navegador al confirmar, aunque Dexie lo envuelva en `inner`. Antes era `IMPORT_NOT_PERSISTED`. Como siempre, no queda nada escrito.
- Si no hay adjuntos que quitar (el archivo no los trae o ya se intentó sin ellos), /respaldo da un texto propio y no ofrece el botón.
- Solo `ApplyImport` usa `IMPORT_QUOTA_EXCEEDED`. La falta de cuota en `RestoreBackup` sigue dando `IMPORT_NOT_PERSISTED`, y en `DuplicateTrip`, `TRIP_NOT_PERSISTED`.
- Con una estrategia de reemplazo, cada intento guarda antes su snapshot, que también ocupa cuota. Si lo que se queda sin cuota es el snapshot, el error es `BACKUP_NOT_SAVED` y no se ofrece «Importar sin adjuntos».
- `ApplyImport.execute(plan, strategy, { attachments: 'omit' })` quita portadas, fotos y recibos de los viajes (`stripTrip`, conservando los datos personales) antes de prepararlos, y devuelve cuántos omitió (`ImportSummary.attachmentsOmitted`).
- /respaldo enseña el error y, si el archivo trae adjuntos, el botón «Importar sin adjuntos», que repite la estrategia elegida sin ellos. Al terminar dice cuántos adjuntos no se importaron.

### 4. Mensajes de `FileStorageError` en el kernel
`shared/kernel/application/file-storage-errors.ts` reúne los códigos, la detección de cuota (en la cadena `inner`/`cause`) y el texto por tipo de adjunto (`cover`, `photo` y `receipt`, con los topes de D-27). Lo usan `SetTripCover`, la agenda (`photo-errors.ts`, `agenda-labels.ts`) y `ApplyImport`. Finance lo usa para los recibos.

### 5. Respaldo de finanzas (B2 de S06)
Completa el respaldo nativo v6 con `v1.finance` (`NativeFinance`: pagos con referencia `FileRef` del recibo, tasas propias del viaje `tripExchangeRates` según D-48, fondo común `CommonFund` con aportes, cierre y `legacyImport` D-55, y marca de consumo de pagos `paymentsMigration`).
- **Contratos** en `features/finance/public-api.ts` (`application/trip-finance-portability.ts`): `ExportTripFinance` y `RestoreTripFinance` (`conform` + `execute` con `version: 1` y validación con los mappers de registro).
- **Marcas de consumo (`consumedParts`)**:
  - **Pagos**: existe `MigrationRecord` `localStorage#finance-payments-v1` en `migrations` (`paymentsMigration`). Cuando está presente, `splitConsumed` separa `booking.payments` a `legacyConsumed.payments`.
  - **Fondo común**: existe el agregado `CommonFund` en `commonFunds` (`v1.finance.commonFund`). Tras el #56, la traza `legacyImport` (`localStorage#finance-fund-v1`) vive dentro del propio `CommonFund` (DR-13c), no en `migrations`; cuando `commonFund` está presente, `splitConsumed` separa `booking.fund` a `legacyConsumed.fund`.
- **Recibos (D-27, D-46, D-52)**: con «Incluir portadas, fotos y recibos», cada recibo cuyo blob está en `FileStorage` se incrusta en `receiptData` y al importar se valida con `inspectDataUrl(..., 'receipt')` (tope 5 MB, imagen o PDF). Sin la casilla, `stripNative` y `stripConsumed` quitan la referencia y el contenido. Si falta o no es válido, se descarta con `ATTACHMENT_DROPPED` (`v1.finance.receipt:…`) sin abortar. Los snapshots locales (`pre-import`, `pre-restore`) llevan solo la referencia y, si el viaje se sustituyó, `RestoreBackup` avisa de los recibos perdidos (D-52).
- **Borrado (`DexieTripScopedDataEraser`)**: borra `payments`, `commonFunds` (con su `legacyImport` del fondo), `tripExchangeRates` y la marca `localStorage#finance-payments-v1` en `migrations` por rango `[sourceKey+checksum]` con prefijo `${tripId}:`.
- **Resolución de integrantes legacy**: `importLegacyPayments`, `importLegacyFund` y `GetTripGroupsQuery` resuelven tanto ids legacy (`trv_…`) como UUID ya remapeados que sean clave en `payload.legacy.idMap` (los que deja `prepareTrips` al importar un respaldo/volcado).
- **Pruebas**: `src/app/s06-b2-respaldo-finanzas.integration.spec.ts`, `dexie-trip-finance-portability.spec.ts`, `native-sections.spec.ts`, `parse-native-sections.spec.ts`, `dexie-trip-scoped-data-eraser.spec.ts` y `e2e/s06-finance-backup.spec.ts`.

### Pruebas
- `src/app/s06-deudas-datos.integration.spec.ts`, sobre fake-indexeddb con los adaptadores reales:
  - M2: incrustada solo con la casilla; round-trip con los mismos bytes; snapshot con solo la referencia que conserva la portada al restaurarse; reemplazar todo con el archivo; tope de D-27; referencia sin blob; snapshot cuya portada cambió después.
  - `DuplicateTrip`: payload sin consumir (ids de la copia, pagos con integrantes de la copia); agenda que la copia consume una sola vez; payload a medio consumir que no se duplica; borrar el original; traza sin id legacy.
  - m8: cuota en `put` y al confirmar (`inner`) → `IMPORT_QUOTA_EXCEEDED` sin escribir nada; reintento sin adjuntos; cualquier otro fallo sigue siendo `IMPORT_NOT_PERSISTED`.
- Unitarios: `file-storage-errors.spec.ts`, `copy-pending-trip-payload.use-case.spec.ts`, `parse-native-sections.spec.ts`, portada en `native-sections.spec.ts`, `put` en `dexie-portability-stores.spec.ts`, `DuplicateTrip` con el mapa de ids y `backup.page.spec.ts` (botón «Importar sin adjuntos»).
- E2E `e2e/s06-cover-backup.spec.ts` (escritorio y móvil): portada elegida en M02, respaldo sin y con la casilla, importar como copia y portada en la cabecera de la copia.

### Riesgos conocidos
- En la copia, las experiencias legacy de la agenda ligadas a una partida (`bk_<id legacy>`) no se resuelven, porque `CopyTripBookings` no hereda el `legacyId` de las partidas. Quedan como `unresolved`. Como la copia ya tiene su `MigrationRecord`, no se reintentan: esas valoraciones, reseñas y fotos legacy no se ven en la Agenda de la copia. Solo quedan en el payload, que va en los respaldos completos como `legacyConsumed`. **Es pérdida funcional en la copia**, no en el original. Arreglarlo toca bookings o agenda: heredar el `legacyId` en `CopyTripBookings`, o pasar el mapa de partidas a `DuplicateTrip` y que `ConsumeLegacyAgendaPayload` lo use. Queda como deuda para registrar en el backlog.
- La copia del payload duplica en `legacyPayloads` las data URL legacy del original (portada y fotos sin consumir). Ocupa cuota; si no cabe, el duplicado falla entero con `TRIP_NOT_PERSISTED`.
- «Importar sin adjuntos» quita **todos** los adjuntos del archivo, no solo los que no caben.
