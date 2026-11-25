# AGENTS.md — Traveler by Serbaros

## Producto y alcance
- Traveler by Serbaros es el único producto. Las capacidades históricas de Tracker forman parte de Planner; no crear un producto Tracker separado.
- Fuente funcional legacy: `traveler-zardui-v33.html`, SHA-256 `8fd7003c7232012d2a4301e20bad32c30200d9c453594026be7ef59e58e87618`. Mantenerla inmutable bajo `legacy/`.
- Stack V1: Angular + TypeScript strict + Zard UI real + Tailwind CSS v4 + Signals/RxJS + Dexie/IndexedDB + D3/TopoJSON + Playwright.
- V2: NestJS modular + REST/OpenAPI + PostgreSQL + Prisma + OIDC/OAuth 2.0.
- V2.x: Sync Engine incremental con outbox/inbox, idempotencia y conflictos por agregado.
- V3: Angular + Capacitor para Android/iOS. La web/PWA sigue siendo cliente de primera clase.

## Arquitectura obligatoria
**Hexagonal (Ports & Adapters) desde V1 + DDD ligero selectivo + feature-first + local-first.**
1. `domain`: TypeScript puro; entidades, value objects, invariantes y servicios de dominio justificados. Sin Angular, RxJS, DOM, Zard, Dexie, HTTP, SDKs nativos ni infraestructura.
2. `application`: casos de uso, puertos de entrada y contratos de salida requeridos por los casos de uso. Coordina transacciones/servicios.
3. `infrastructure`: adaptadores concretos (Dexie, HTTP, Nominatim, archivos, reloj, IDs, Capacitor, Prisma, S3).
4. `presentation`: Angular components/routes/forms/view models. Invoca casos de uso; no implementa reglas ni persiste directamente.
5. La composición DI conecta puertos y adaptadores. Las dependencias de código apuntan hacia el núcleo.
6. Organizar por feature/contexto con capas internas; shared-kernel pequeño y explícito. Bounded Contexts no son obligatoriamente 1:1 con módulos Angular/NestJS.
7. Usar DDD táctico solo si hay lenguaje, identidad, invariantes o consistencia que lo justifique. No crear agregados/eventos/servicios artificiales.
8. No Event Sourcing, CQRS completo, CRDT, microservicios ni NgRx por defecto. Requieren necesidad y ADR.
9. Añadir tests de arquitectura/import boundaries a CI para detectar dependencias prohibidas y ciclos.

## Regla crítica v33 / Zard
La v33 registra hosts con `customElements.define` y clona `<template>`: son Custom Elements nativos, no componentes Angular ni componentes oficiales `zard/ui`. Los tokens `--z-*` no prueban integración real. Reconstruir con componentes standalone Angular y componentes Zard instalados selectivamente mediante CLI.

## Puertos y adaptadores
- Puertos de entrada: casos de uso como CreateTrip, AddRouteStop, ApproveBooking, RegisterExpense, SettleTrip.
- Puertos de salida: repositorios por necesidad, Clock, IdGenerator, Geocoder, FileStorage, NotificationGateway.
- V1: IndexedDB/Dexie detrás de repositorios. Ningún componente accede a LocalStorage/IndexedDB.
- V2: añadir adaptadores HTTP/API y SyncCoordinator; no reemplazar IndexedDB por un caché descartable.
- V2.x: operationId/idempotencyKey, aggregateId, payloadVersion, actor/device, createdAt, baseVersion, cursor y tombstones cuando aplique. Reintentos idempotentes.
- Conflictos por agregado y regla de negocio. Nunca aplicar last-write-wins a gastos, aportes o liquidaciones sin aprobación.
- V3: plugins Capacitor detrás de puertos/adaptadores; secretos en almacenamiento seguro nativo.

## DDD ligero: guía de modelado
- Validar lenguaje ubicuo y bounded contexts con producto.
- Entidades para identidad/ciclo de vida; value objects para conceptos validados (Money, Currency, DateRange, IDs).
- Agregados solo para invariantes/transacciones que requieran consistencia.
- Domain Events y Domain Services solo si desacoplan reacciones o reglas que no caben naturalmente en una entidad.
- Reporting puede ser proyección/consulta; Notifications puede ser política + gateway. No forzar contextos separados sin razón.

## Datos, migraciones y privacidad
- Claves legacy: `serbaros_tracker_multitrip_v4`, `geotracker_saved_map_v3`, `geotracker_saved_map_v2`, `serbaros_traveler_theme_v1`, `serbaros_traveler_profile_v1`.
- No borrar ni reescribir datos legacy sin fixtures, backup, migrador idempotente, round-trip y restauración probada.
- No usar PII real en fixtures/logs. Perfil puede contener documento, fecha de nacimiento, teléfono y correo.
- Recibos/fotos: controlar tipo, tamaño, permisos, retención y backup.
- Máximo tres rutas alternativas por viaje; ruta activa consistente en Reservas/Agenda/Balance.

## Calidad
- Domain/application: unit tests puros.
- Adaptadores: tests de contrato e integración.
- Angular: TestBed/component tests; E2E Playwright.
- NestJS: unit/integration/API y autorización horizontal/vertical.
- Mobile: pruebas físicas Android/iOS, permisos, WebView, rendimiento, batería y ciclo de vida.
- CI: build, lint, typecheck, unit, architecture boundaries y E2E smoke.
- No afirmar que una prueba/build pasó sin ejecutar y registrar evidencia.

## Trabajo con agentes
- Coordinador/Tech Lead asigna IDs, define archivos permitidos y resuelve dependencias.
- Un agente dueño por archivo o conjunto claramente delimitado; no editar simultáneamente.
- Leer la skill asignada y ADR antes de cambiar arquitectura.
- Entregar estado por ID, archivos, comandos, pruebas reales, riesgos y pendientes.
- No hacer push, merge, release, publicar ni cambios destructivos sin aprobación humana.

## Sprints y fuentes de verdad
- Roadmap: `Traveler_Roadmap_Arquitectura_Hexagonal_DDD_Ligero_V1_V3.docx`
- Inventario: `Traveler_Inventario_y_Plan_Migracion_Hexagonal_V1_V3.docx`
- Backlog: `Traveler_Backlog_V1_V3_Hexagonal_DDD_Ligero.xlsx`
- Guías: `guias_sprint/` y manual consolidado.
- En caso de conflicto, ADR aprobado y backlog actualizado prevalecen; registrar toda modificación.
