# ADR-020: Integración entre contextos (ACL y eventos in-process) y estado de UI con Signals

- **Estado:** Aceptado por el PO el 25-nov-2026 (decisión D-19). Ver `docs/agent-work/S00-decisiones-po.md`.

## Contexto
Los contextos se leen entre sí (presencia, ruta de agenda, gastos) y hay reacciones cruzadas: cambiar la ruta de agenda invalida la aprobación (RN-24/25). Una llamada directa crearía un ciclo Planning↔Booking. AGENTS.md prohíbe NgRx por defecto.

## Decisión
- **Lecturas**: puerto ACL declarado por el consumidor e implementado en su `infrastructure` contra la `public-api.ts` del proveedor (DR-07). Nunca se importa el dominio ajeno.
- **Reacciones**: `DomainEventPublisher` síncrono e in-process, que entrega los eventos dentro de la transacción local. Solo existen `AgendaRouteChanged`/`AgendaRouteRemoved` en V1 (con **D-16**, la baja lógica de un integrante conserva historial dentro de `Trip` y no requiere `MemberRemoved` en V1). Añadir un evento exige justificación en `domain-model.md` §5.
- **Cascadas por viaje** con `TripSnapshotStore` y `DataEraser` (índice `tripId`), sin eventos.
- **Estado de UI**: un store por feature basado en Signals (`signal`, `computed`) en `presentation`. Se alimenta de consultas y se refresca tras cada comando. Las consultas reactivas a Dexie (`liveQuery`) solo se usan en adaptadores de lectura expuestos como `Observable`/Signal en presentación, si hace falta. RxJS solo para IO en presentación e infraestructura.
- Sin NgRx, sin bus global de comandos y sin CQRS completo. Comandos y consultas se separan como clases, pero sobre el mismo almacén.

## Alternativas
1. Llamadas directas entre casos de uso: ciclos y acoplamiento.
2. NgRx: no hay necesidad demostrada.
3. Eventos para todo: complejidad y depuración difícil.

## Consecuencias
- (+) Sin ciclos (DR-09), reacciones explícitas y testeables.
- (−) Los eventos síncronos deben ser rápidos y no hacer IO externo.

## Requiere aprobación del PO
**No**.

---
