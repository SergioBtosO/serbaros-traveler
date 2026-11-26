# ADR-019: Identificadores, tiempo y versionado preparados para sync

- **Estado:** Aceptado por el PO el 25-nov-2026 (decisión D-19). Ver `docs/agent-work/S00-decisiones-po.md`.

## Contexto
Los IDs legacy (`Date.now()` + `Math.random`) pueden colisionar. Al duplicar una ruta se repiten los IDs de parada, y las claves de agenda dependen de ellos (02 §3.3, §7.1). V2.x necesitará `aggregateId`, `baseVersion`, `payloadVersion` y `actor/device` (AGENTS.md). TVA-006 pide convenciones sin implementar sync.

## Decisión
- Todos los IDs son UUID (`crypto.randomUUID()` detrás de `IdGenerator`) y se generan en el cliente. El ID original se guarda en `legacyId`, y en la migración hay un `idMap`.
- Las fechas de negocio son `LocalDate`/`LocalTime`, y las auditorías `Instant` UTC desde `Clock`. Nunca se usa `Date.now()` en domain ni en application.
- Cada raíz persistida lleva `tripId` (salvo el perfil), `createdAt`, `updatedAt`, `version` (+1 por escritura), `schemaVersion` y `createdBy?` (id del perfil).
- `meta.deviceId` se genera una vez.
- Claves de experiencia por `routeId + itemId`. Las claves de origen de las partidas (`sourceKey`) incluyen `routeId`.
- **No** se implementan en V1: outbox, change journal, tombstones, cursor ni `operationId`. Los borrados son físicos; los tombstones llegan en V2.x.
- Los casos de uso se mantienen con forma de comando (una intención, IDs decididos antes de escribir) para poder envolverlos más adelante en operaciones idempotentes.

## Aplicación en S03 (TVA-006, 26-nov-2026)

La segunda opinión de S03 (M5) detectó dos campos de esta decisión que TVA-006 no implementa. El PO los registra aquí como **aplazados, no excluidos**:

- **`meta.deviceId` (aplazado a V2.x).** No es un dato del dominio: es una propiedad del dispositivo, que se guardaría una sola vez en la tabla `meta` de `TravelerDb` (dueño: `shared/infrastructure`, TV1-021) y se generaría con `IdGenerator`. En V1 no lo consume ninguna regla ni ninguna consulta, porque no hay sync ni registro de operaciones. Se implementa cuando llegue el outbox (`actor/device`), en V2.x o antes si TV1-021 lo necesita. Al implementarlo, debe generarse en la primera apertura de la base de datos y no cambiar nunca, ni siquiera al restaurar un respaldo.
- **`createdBy?` (aplazado a V2).** En V1 hay un único perfil local por dispositivo (C1), así que siempre valdría lo mismo. Además, los viajes migrados no tienen autor fiable: el `viajeroId` legacy enlaza integrantes, no autoría. Llega con OIDC en V2, cuando haya identidades de servidor.
- **Implementado:** IDs UUID con marca y `legacyId` aparte (`shared/kernel/domain/ids.ts`), y `createdAt`, `updatedAt` y `version` en `EntityMetadata` (`entity-metadata.ts`). `schemaVersion` lo pone el adaptador (`RootRecordMeta` de TV1-021). Hay más detalle en `hexagonal-architecture.md` §7.1.
- **UUID v8 deterministas en la migración (D-24).** El migrador legacy (TV1-022, PR #21) deriva los UUID de los ids legacy de forma determinista, con la versión 8 de RFC 9562. Así, migrar dos veces el mismo dato da los mismos ids (idempotencia). Los IDs nuevos que se crean en la app siguen siendo aleatorios (`crypto.randomUUID()`, v4). `isUuid` acepta las versiones 1 a 8.
- **Efecto en V2.x.** Dos dispositivos que migran los mismos datos legacy producen el mismo `TripId` (y los mismos ids internos). Es lo deseable: el servidor los reconoce como el mismo agregado y no los duplica. Las diferencias entre ambas copias se resuelven con la regla de conflictos por agregado, nunca con last-write-wins sobre gastos, aportes o liquidaciones (AGENTS.md). Ver también ADR-005.

## Alternativas
1. UUIDv7 (ordenable): requiere una librería; se puede reconsiderar en V2.
2. Tombstones ya en V1: altera la semántica local sin beneficio inmediato.

## Consecuencias
- (+) Base estable para conflictos por agregado y sin colisiones.
- (−) Unos pocos campos de metadatos extra por registro.

## Requiere aprobación del PO
**No**.
