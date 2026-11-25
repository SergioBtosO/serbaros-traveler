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

## Alternativas
1. UUIDv7 (ordenable): requiere una librería; se puede reconsiderar en V2.
2. Tombstones ya en V1: altera la semántica local sin beneficio inmediato.

## Consecuencias
- (+) Base estable para conflictos por agregado y sin colisiones.
- (−) Unos pocos campos de metadatos extra por registro.

## Requiere aprobación del PO
**No**.
