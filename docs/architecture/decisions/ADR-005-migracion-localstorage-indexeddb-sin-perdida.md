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

