---
name: hexagonal-architecture
description: Diseñar e implementar puertos y adaptadores, respetando dependencias hacia el núcleo.
---

# Hexagonal Architecture
## Cuándo usar
Al crear o modificar casos de uso, repositorios, integraciones, persistencia o adaptadores.
## Reglas
- Domain: lenguaje puro (TypeScript en `app/`, Java en `api/`), invariantes y value objects.
- Application: casos de uso y puertos.
- Infrastructure: implementaciones de puertos.
- Presentation: UI que invoca casos de uso.
- Dependencias hacia el núcleo; composición explícita mediante DI.
- Domain no importa Angular, RxJS, DOM, Zard, Dexie, HTTP ni SDKs.
- En `api/`, ni domain ni application importan Spring, `java.sql`, jOOQ, el SDK de AWS ni `jakarta.*` (ADR-027).
- No acceder a IndexedDB/LocalStorage desde componentes.
- Añadir/actualizar tests de boundaries y contratos.
## Entrega
Indicar puerto, adaptador, caso de uso, pruebas y dependencias comprobadas.
