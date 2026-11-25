---
name: hexagonal-architecture
description: Diseñar e implementar puertos y adaptadores, respetando dependencias hacia el núcleo.
---

# Hexagonal Architecture
## Cuándo usar
Al crear o modificar casos de uso, repositorios, integraciones, persistencia o adaptadores.
## Reglas
- Domain: TypeScript puro, invariantes y value objects.
- Application: casos de uso y puertos.
- Infrastructure: implementaciones de puertos.
- Presentation: UI que invoca casos de uso.
- Dependencias hacia el núcleo; composición explícita mediante DI.
- Domain no importa Angular, RxJS, DOM, Zard, Dexie, HTTP ni SDKs.
- No acceder a IndexedDB/LocalStorage desde componentes.
- Añadir/actualizar tests de boundaries y contratos.
## Entrega
Indicar puerto, adaptador, caso de uso, pruebas y dependencias comprobadas.
