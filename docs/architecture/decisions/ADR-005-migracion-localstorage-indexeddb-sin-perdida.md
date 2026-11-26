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
