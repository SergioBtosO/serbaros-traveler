---
name: offline-sync-engine
description: V2.x: sincronización local-first con outbox/inbox, operaciones idempotentes, versiones, tombstones y conflictos por agregado.
---
# Skill: Offline Synchronization
Diseña sincronización local-first con outbox/inbox, change journal, operationId idempotente, aggregateId, baseVersion, tombstones y cursores. Define política de conflicto por agregado. Nunca aplicar last-write-wins a gastos/liquidaciones sin aprobación. Prueba duplicados, reintentos, pérdida de red, concurrencia, relojes desfasados y restauración.
