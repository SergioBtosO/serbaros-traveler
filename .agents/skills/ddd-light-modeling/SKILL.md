---
name: ddd-light-modeling
description: Aplicar modelado DDD ligero sin introducir patrones innecesarios.
---

# DDD Light Modeling
## Cuándo usar
Al diseñar conceptos, reglas, invariantes o límites de negocio.
## Reglas
- Descubrir lenguaje ubicuo con producto y documentar términos ambiguos.
- Bounded Contexts expresan límites de lenguaje/responsabilidad; no implican 1:1 con módulos.
- Crear entidad si hay identidad/ciclo de vida; Value Object si hay valor validado.
- Crear Aggregate solo si una invariante necesita consistencia transaccional.
- Domain Event/Service solo si resuelve un problema concreto.
- Evitar Event Sourcing, CQRS completo y agregados artificiales.
## Entrega
Glosario, reglas/invariantes, contexto dueño, modelo propuesto y justificación de complejidad.
