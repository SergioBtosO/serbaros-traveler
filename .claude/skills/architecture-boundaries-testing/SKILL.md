---
name: architecture-boundaries-testing
description: Verificar límites de dependencias y contratos hexagonales en CI.
---

# Architecture Boundaries Testing
## Cuándo usar
Al crear features, mover código o modificar imports/DI.
## Reglas
- Definir reglas explícitas de importación por capa.
- Domain no importa application infrastructure presentation ni framework.
- Application no importa infrastructure ni presentation.
- Presentation no importa adaptadores de persistencia.
- Detectar ciclos y dependencias transitivas prohibidas.
- Testear contratos de repositorios/adaptadores y mantener CI fail-fast.
## Entrega
Pruebas ejecutadas, dependencias prohibidas detectadas y excepciones justificadas.
