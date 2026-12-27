# AGENTS.md — Traveler by Serbaros

## Producto y alcance

- Traveler by Serbaros es el único producto. Las capacidades históricas de Tracker forman parte de Planner; no crear un producto Tracker separado.
- Fuente funcional legacy: `legacy/index.html`, captura de producción de https://traveler.serbaros.com del 25-nov-2026 (v33 TailAdmin + parches de producción). SHA-256 `5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001`. Es inmutable: no se edita. Procedencia y verificación en `legacy/README.md` y `legacy/SHA256SUMS`. `legacy/reference/index-diseno.html` es solo referencia de diseño.
- Stack Beta 0.x: Angular + TypeScript strict + Zard UI real + Tailwind CSS v4 + Signals/RxJS + Dexie/IndexedDB + D3/TopoJSON + Playwright.
- V1 (`1.0.0`): Java 25 LTS + Spring Boot 4.2 (monolito modular, Maven) + REST/OpenAPI + PostgreSQL 18 + jOOQ + Flyway + OIDC/OAuth 2.0 (ADR-027, `D-117`). Sin Hibernate/JPA.
- 1.1: Sync Engine incremental con outbox/inbox, idempotencia y conflictos por agregado.
- Mobile: Angular + Capacitor para Android/iOS. La web/PWA sigue siendo cliente de primera clase.
- **Fases y equivalencias (ADR-025, `D-78`/`D-80`/`D-81`):** los nombres definitivos son **Beta `0.x`** (`v0.1.0` publicada), **V1 `1.0.0`** (backend con cuentas, sin sync), **`1.1`** (Sync Engine) y **Mobile**. Los documentos anteriores al 22-dic-2026 (docx/xlsx del 17-nov, guía consolidada, informes e ADR históricos, backlog `TV1-…`/`TV2-…`/`TV3-…`) usan los nombres antiguos: «V1» = Beta `0.x`, «V2» = V1 `1.0.0`, «V2.x» = `1.1`, «V3» = Mobile. Esos documentos no se reescriben; los IDs del backlog no cambian.

## Estructura del repositorio (ADR-022)

- `app/`: proyecto Angular (Beta 0.x, y base de Mobile). Los comandos se ejecutan dentro (`cd app && npm ci`), y las rutas de código de la documentación (`src/app/...`, `tools/...`, `e2e/...`) son relativas a `app/`. Los viajes pueden vivir en el dispositivo o en la cuenta (`TV2-011`, `TV2-020`): ver `docs/architecture/backend/09-convenciones-api-y-transicion.md`, §5. Entrar con cuenta se ofrece solo si el despliegue lo activa (`accountEnabled`).
- `api/`: backend Spring Boot de la V1 (`1.0.0`), con Maven (`./mvnw`). Tiene la base (`TV2-004`), el esquema de PostgreSQL (`TV2-005`), la imagen, el Compose local y su CI (`TV2-006`), el acceso, las sesiones y el perfil (`TV2-007`), las membresías, las invitaciones y los permisos por viaje (`TV2-008`), los viajes, integrantes, grupos y rutas (`TV2-009`), las reservas, la agenda y las finanzas (`TV2-010`), la subida única de viajes (`TV2-023`), la lectura en bloque (`TV2-024`), los archivos y duplicar un viaje (`TV2-016`; la app los usa desde `TV2-027`), las copias, la restauración, la purga de lo caducado y los avisos (`backup/`, `TV2-018`; qué hacer con cada aviso, en `docs/runbooks/incidents.md`) y el contrato `openapi/traveler-v1.yaml`. Faltan 3 operaciones: el borrado de cuenta (`TV2-026`) y `searchPlaces` (`TV2-025`). Compilar exige Docker.
- En la raíz: documentación, `legacy/`, reglas de agentes y configuración común (`.githooks/`, `.github/`, `.editorconfig`, `.gitattributes`).

## Arquitectura obligatoria

**Hexagonal (Ports & Adapters) desde la Beta + DDD ligero selectivo + feature-first + local-first.**

1. `domain`: lenguaje puro (TypeScript en `app/`, Java en `api/`); entidades, value objects, invariantes y servicios de dominio justificados. Sin Angular, RxJS, DOM, Zard, Dexie, HTTP, SDKs nativos ni infraestructura. En `api/`, ni `domain` ni `application` importan Spring, `java.sql`, jOOQ, el SDK de AWS ni `jakarta.*`.
2. `application`: casos de uso, puertos de entrada y contratos de salida requeridos por los casos de uso. Coordina transacciones/servicios.
3. `infrastructure`: adaptadores concretos (Dexie, HTTP, Nominatim, archivos, reloj, IDs, Capacitor, jOOQ, S3).
4. `presentation`: Angular components/routes/forms/view models; en `api/`, controladores y DTO. Invoca casos de uso; no implementa reglas ni persiste directamente.
5. La composición DI conecta puertos y adaptadores. Las dependencias de código apuntan hacia el núcleo.
6. Organizar por feature/contexto con capas internas; shared-kernel pequeño y explícito. Bounded Contexts no son obligatoriamente 1:1 con módulos de Angular o de `api/`.
7. Usar DDD táctico solo si hay lenguaje, identidad, invariantes o consistencia que lo justifique. No crear agregados/eventos/servicios artificiales.
8. No Event Sourcing, CQRS completo, CRDT, microservicios ni NgRx por defecto. Requieren necesidad y ADR.
9. Añadir tests de arquitectura/import boundaries a CI para detectar dependencias prohibidas y ciclos.

## Regla crítica: legacy ≠ Angular ni Zard

La fuente legacy registra hosts con `customElements.define` (`registerTravelerTailAdminV33Components`) y clona `<template>`: son Custom Elements nativos, no componentes Angular ni componentes oficiales `zard/ui`. Esta fuente (diseño TailAdmin) ni siquiera lleva tokens `--z-*`. Reconstruir con componentes standalone Angular y componentes Zard instalados selectivamente mediante CLI.

## Comportamientos de producción que NO se replican

Están observados en `legacy/index.html` y son contrarios a "no borrar ni reescribir datos sin backup":

- Al llenarse LocalStorage, borra sin aviso las portadas de más de 500 KB.
- Importar varios viajes reemplaza todos los existentes sin pedir un backup previo.
- Importar un viaje sobrescribe el que tenga el mismo título.

Sí es un formato de datos real que hay que leer: el export unificado (`trips` v4 + `selectedCountries/pinnedCities/budgetTier/budgetCurrency/tripMeta` del viaje activo) y las portadas comprimidas a JPEG 1280×800. El script `/.netlify/scripts/hud` lo inyecta el hosting y no forma parte de la fuente.

## Puertos y adaptadores

- Puertos de entrada: casos de uso como CreateTrip, AddRouteStop, ApproveBooking, RegisterExpense, SettleTrip.
- Puertos de salida: repositorios por necesidad, Clock, IdGenerator, Geocoder, FileStorage. En la Beta no hay `NotificationGateway`: las notificaciones son un módulo de consulta interno, y el gateway llega con push en Mobile (C6).
- Reserva y gasto son la misma partida (`BookingItem`, cuyo dueño es Booking). Finance la consume como `Expense` a través de un ACL. En la Beta no existe `ExpenseRepository` (C3).
- Beta 0.x: IndexedDB/Dexie detrás de repositorios. Ningún componente accede a LocalStorage/IndexedDB.
- V1 (`1.0.0`): añadir adaptadores HTTP/API con control optimista de versión por agregado (`version`/`If-Match`), lectura offline respaldada en IndexedDB (no reemplazarlo por un caché descartable) y subida única e idempotente de viajes locales al crear cuenta (`D-82`).
- 1.1: `SyncCoordinator` (outbox/inbox), `operationId`/`idempotencyKey`, `aggregateId`, `payloadVersion`, `actor`/`device`, `createdAt`, `baseVersion`, `cursor` y `tombstones` cuando aplique. Reintentos idempotentes (`D-80`, `D-82`).
- Conflictos por agregado y regla de negocio. Nunca aplicar last-write-wins a gastos, aportes o liquidaciones sin aprobación.
- Mobile: plugins Capacitor detrás de puertos/adaptadores; secretos en almacenamiento seguro nativo.

## DDD ligero: guía de modelado

- Validar lenguaje ubicuo y bounded contexts con producto.
- Entidades para identidad/ciclo de vida; value objects para conceptos validados (Money, Currency, DateRange, IDs).
- Agregados solo para invariantes/transacciones que requieran consistencia.
- Domain Events y Domain Services solo si desacoplan reacciones o reglas que no caben naturalmente en una entidad.
- Reporting puede ser proyección/consulta; Notifications puede ser política + gateway. No forzar contextos separados sin razón.

## Datos, migraciones y privacidad

- Claves legacy: `serbaros_tracker_multitrip_v4`, `geotracker_saved_map_v3`, `geotracker_saved_map_v2`, `serbaros_traveler_theme_v1`, `serbaros_traveler_profile_v1`.
- No borrar ni reescribir datos legacy sin fixtures, backup, migrador idempotente, round-trip y restauración probada.
- No usar PII real en fixtures/logs. La PII está en los integrantes del viaje (`tripMeta.travelers[]`: documento, fecha de nacimiento, teléfono, correo). El perfil (`serbaros_traveler_profile_v1`) solo guarda id, nombre, fecha de alta y notificaciones vistas (C1).
- Recibos/fotos: controlar tipo, tamaño, permisos, retención y backup.
- Máximo tres rutas alternativas por viaje. La **ruta de agenda** (`agendaRouteId`) gobierna Reservas, Agenda y Balance y debe ser consistente en las tres. La **ruta en edición** (`activeRouteId`) es la que se modifica en el Planner. Se evita el término ambiguo "ruta activa" (C2).

## Calidad

- Domain/application: unit tests puros.
- Adaptadores: tests de contrato e integración.
- Angular: TestBed/component tests; E2E Playwright.
- Componentes Angular propios: si la plantilla pasa de 30 líneas o los estilos de 20, van en `.html`/`.css` junto al `.ts` (`templateUrl`/`styleUrl`). ESLint lo exige (DR-16). El código de Zard queda fuera.
- Textos de la interfaz: en `*.texts.ts`, en español y en inglés, con `defineTexts` (ADR-028). ESLint lo exige (DR-18), salvo en las pantallas de `TEXT_PENDING`, aún sin traducir (`TV2-028`). Lo que la app guarda no depende del idioma.
- Spring Boot (`api/`): unit/integration/API con JUnit 6 y Testcontainers (`postgres:18`), límites con ArchUnit y autorización horizontal/vertical.
- Mobile: pruebas físicas Android/iOS, permisos, WebView, rendimiento, batería y ciclo de vida.
- CI: build, lint, typecheck, unit, architecture boundaries y E2E smoke.
- No afirmar que una prueba/build pasó sin ejecutar y registrar evidencia.

## Trabajo con agentes

- Coordinador/Tech Lead asigna IDs, define archivos permitidos y resuelve dependencias.
- Un agente dueño por archivo o conjunto claramente delimitado; no editar simultáneamente.
- Leer la skill asignada (`.claude/skills/<nombre>/SKILL.md`) y los ADR antes de cambiar arquitectura. Los subagentes están en `.claude/agents/`. Para `api/`, la skill es `spring-boot-backend-architecture`.
- Entregar estado por ID, archivos, comandos, pruebas reales, riesgos y pendientes.
- No hacer push, merge, release, publicar ni cambios destructivos sin aprobación humana.
- `main` está protegida (hooks en `.githooks/`; activarlos con `git config core.hooksPath .githooks`). Se trabaja en una rama por tarea (`feature/<ID>-…`, `chore/…`) y se integra mediante Pull Request. No usar `--no-verify`.

## Sprints y fuentes de verdad

- Índice y orden de lectura: `docs/README.md`.
- Roadmap: `docs/roadmap/Traveler_Roadmap_Arquitectura_Hexagonal_DDD_Ligero_V1_V3.docx`
- Inventario: `docs/migration/Traveler_Inventario_y_Plan_Migracion_Hexagonal_V1_V3.docx`
- Backlog: `docs/backlog/Traveler_Backlog_V1_V3_Hexagonal_DDD_Ligero.xlsx`
- Guías: `docs/sprints/guias_sprint/` y el manual `docs/sprints/Traveler_Manual_Paso_a_Paso_Todos_los_Sprints_V1_V3.docx`.
- Guía consolidada (resumen unificado y discrepancias resueltas): `docs/Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md`.
- Prompts para agentes: `docs/prompts/Traveler_Prompts_Agentes.md`.
- Marca: `docs/brand/manual-de-marca.md` y `docs/brand/assets/`.
- Los docx/xlsx son la línea base del 17-nov y citan la fuente legacy antigua. Prevalece la fuente de este archivo (`legacy/index.html`).
- En caso de conflicto, ADR aprobado y backlog actualizado prevalecen; registrar toda modificación.
