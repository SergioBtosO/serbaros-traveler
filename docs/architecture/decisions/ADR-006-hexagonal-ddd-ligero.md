# ADR-006: Hexagonal obligatoria + DDD ligero selectivo + feature-first

- **Estado:** Aceptado por el PO el 25-nov-2026 (decisión D-19). Ver `docs/agent-work/S00-decisiones-po.md`.

## Contexto
El legacy mezcla dominio, DOM y persistencia en ámbito global, con monkey-patching por versiones (02 §2.4, §7.5). AGENTS.md exige Hexagonal desde V1, DDD ligero y tests de boundaries en CI.

## Decisión
- Cuatro capas por feature: `domain` y `application` en TS puro, sin Angular ni RxJS; `infrastructure`; `presentation` (`hexagonal-architecture.md` §1).
- Los puertos son `abstract class` en `application`. La composición se hace en `<feature>.providers.ts` y `app.config.ts`.
- Seis bounded contexts: Trip Management, Planning, Booking, Agenda & Experiences, Finance y Profile. Reporting, Notifications y Data Portability son módulos. Context map en el overview §4.
- Agregados con invariante: Trip, TripPlan y CommonFund (candidato). El resto son raíces simples (domain-model §1).
- La integración entre contextos se hace con puertos ACL declarados por el consumidor y con eventos in-process mínimos (ADR-020).
- Reglas DR-01…DR-14 verificadas con **dependency-cruiser** y **ESLint** en CI (TVA-004). La herramienta se confirma en S01.

## Alternativas
1. Capas horizontales (`services/`, `data-access/`): la guía D2 las descarta.
2. Nx con module boundaries: es válida, pero añade tooling. Se puede reconsiderar si crece el repositorio.
3. Un único contexto: mezcla lenguajes distintos (reserva frente a gasto, ruta en edición frente a ruta de agenda).
4. DDD táctico completo (agregados por entidad, eventos por cambio): sobreingeniería.

## Consecuencias
- (+) El dominio se puede probar sin TestBed y los adaptadores se pueden sustituir (V2/V3).
- (−) Más archivos y ceremonia de DI. La plantilla de feature (TVA-005) lo reduce.

## Requiere aprobación del PO
**Sí**: validar los contextos, el glosario (términos ambiguos Viajero/Integrante, ruta de agenda, Líder) y las fusiones. El resto es técnico.
