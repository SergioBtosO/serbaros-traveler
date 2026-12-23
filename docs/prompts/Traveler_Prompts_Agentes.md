# Traveler by Serbaros — Prompts para agentes

> Recopilación de todos los prompts de la documentación, adaptados a Traveler y a la decisión vigente: Hexagonal + DDD ligero, y fuente legacy = captura de producción del 25-nov-2026.
> Generado el 25-nov-2026 a partir de la guía consolidada (`00_guia_consolidada`), el manual de sprints y las 17 guías (`01_normativa_vigente`), los subagentes del Starter Kit y los documentos históricos (`04_historico`).
> También están en la página de seguimiento, con botón de copiar.

## Índice

1. [Arranque (antes de S00)](#1-arranque-antes-de-s00): Prompts 01 a 04 con los subagentes
2. [Coordinador por sprint](#2-coordinador-por-sprint): S00 a S16, ya rellenados
3. [Prompts por rol](#3-prompts-por-rol)
4. [Plantilla de tarea para un agente](#4-plantilla-de-tarea-para-un-agente)
5. [Anexo: prompts originales (histórico)](#5-anexo-prompts-originales-histórico)

| Prompt | Origen | Adaptación |
|---|---|---|
| 01 Inspección del repo | Mencionado en el README del Starter Kit, sin texto (D4) | Redactado a partir del subagente `repository-auditor` |
| 02, 03, 04 | No existían como prompt | Redactados a partir de los subagentes `functional-analyst`, `technical-analyst` y `solution-architect` |
| Coordinador S00 a S16 | Plantilla del manual de sprints (17-nov 20:43) | Rellenado con historias, prerrequisitos, fuera de alcance y DoD de cada sprint; S00 y S01 incluyen las indicaciones Zard de las guías ZardUI |
| 5 roles | Plan de construcción de Tracker (14-nov) | Adaptados a Traveler, Hexagonal y la fuente de producción |
| Plantilla de tarea | Plan de construcción de Tracker (14-nov) | Con un campo nuevo, *skill que debe leer* |

---

## 1. Arranque (antes de S00)

### Prompt 01 · Inspección inicial del repositorio

**Subagente:** `repository-auditor` · **Cuándo:** Primero de todo, con el Starter Kit ya descomprimido en la raíz. Solo lectura.

```text
Usa el subagente repository-auditor. Lee AGENTS.md.
En modo solo lectura, inspecciona el repositorio Traveler: estructura, estado de Git (rama, cambios sin confirmar), manifests y scripts, versiones de frameworks si existen, documentación en docs/, tests, CI, linting y formateo.
Comprueba que existe legacy/index.html (captura de producción de traveler.serbaros.com del 25-nov-2026, SHA-256 5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001) y que su SHA-256 coincide. Si no coincide o falta, márcalo como bloqueante.
Identifica archivos generados, ignorados, duplicados o potencialmente sensibles. No copies secretos ni datos personales en el informe.
Distingue hechos verificados, hipótesis y preguntas abiertas. No edites, instales, formatees, muevas ni crees archivos.
Al terminar, resume tus hallazgos y pide autorización para escribir docs/analysis/00-repository-assessment.md (línea base, estado Git, estructura, tecnologías verificadas, quality gates, riesgos, incógnitas y siguientes pasos).
No inicialices Angular ni modifiques legacy/ hasta que el informe esté revisado y aprobado.
```

### Prompt 02 · Inventario funcional

**Subagente:** `functional-analyst` · **Cuándo:** Después de aprobar el informe 00. Puede ir en paralelo con el Prompt 03 (ambos son de solo lectura).

```text
Usa el subagente functional-analyst. Lee AGENTS.md y docs/analysis/00-repository-assessment.md.
Analiza legacy/index.html (captura de producción de traveler.serbaros.com del 25-nov-2026, SHA-256 5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001) sin modificarlo. Describe qué hace Traveler usando evidencia de la aplicación actual.
Inventaría pantallas, navegación, módulos, acciones, formularios, recorridos y estados visibles (vacío, carga, error).
Mapea las relaciones entre viajes, viajeros, grupos, orígenes, rutas (máximo 3 alternativas, ruta en edición y ruta de agenda), reservas, agenda, experiencias, balance e informes.
Registra reglas de negocio y validaciones que aparezcan en el código o la UI, y los flujos de import/export/backup. Incluye como "observado en producción" estos comportamientos: export unificado (trips v4 + campos v3 del viaje activo), importación que reemplaza todos los viajes sin backup previo, importación de un viaje que sobrescribe por coincidencia de título, y borrado de portadas de más de 500 KB cuando se llena LocalStorage.
Para cada hallazgo importante anota la evidencia (selector, template, función o símbolo) y márcalo como verified, inferred o requires validation. No inventes requisitos ni deduzcas una regla solo por una etiqueta. No expongas datos personales de registros de ejemplo.
Cuando te autorice, crea docs/analysis/01-functional-inventory.md con inventario, navegación, recorridos, reglas, conceptos de datos visibles, import/export, ambigüedades y preguntas para el Product Owner.
```

### Prompt 03 · Inventario técnico

**Subagente:** `technical-analyst` · **Cuándo:** Después de aprobar el informe 00. Puede ir en paralelo con el Prompt 02.

```text
Usa el subagente technical-analyst. Lee AGENTS.md y docs/analysis/00-repository-assessment.md.
Audita en solo lectura legacy/index.html (captura de producción de traveler.serbaros.com del 25-nov-2026, SHA-256 5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001): HTML, CSS, JavaScript, manejo de eventos, templates y Custom Elements (registerTravelerTailAdminV33Components). No los trates como componentes Angular.
Documenta las claves LocalStorage (serbaros_tracker_multitrip_v4, geotracker_saved_map_v3, geotracker_saved_map_v2, serbaros_traveler_theme_v1, serbaros_traveler_profile_v1), la forma real de los datos, el formato de export/import y la compresión de imágenes.
Inventaría librerías y versiones con su origen (D3 7 y topojson-client 3 desde jsDelivr sin versión menor fija, world-atlas, Font Awesome 6.4 desde cdnjs, Google Fonts), la integración con Nominatim (atribución y límites) y los exportadores Word/PDF/HTML y PNG del mapa.
Verifica las capacidades PWA reales: manifest.json responde 404 en producción y no hay service worker. No afirmes soporte offline solo por un link al manifest.
Identifica riesgos de seguridad, privacidad (integrantes del viaje con documento, fecha de nacimiento, teléfono y correo), accesibilidad, rendimiento y mantenibilidad. No copies datos personales, credenciales ni secretos. Separa comportamiento confirmado de interpretación y recomendaciones.
Cuando te autorice, crea docs/analysis/02-technical-inventory.md: runtime y dependencias, estructura del código, estado y persistencia, integraciones, import/export, verificación PWA, deuda técnica y notas de migración.
```

### Prompt 04 · Propuesta de arquitectura

**Subagente:** `solution-architect` · **Cuándo:** Con los informes 00, 01 y 02 aprobados. Sus resultados entran en S00 (TVA-001…003).

```text
Usa el subagente solution-architect y las skills hexagonal-architecture y ddd-light-modeling. Lee AGENTS.md, el roadmap, el inventario y los informes docs/analysis/00, 01 y 02.
Concilia el inventario funcional y el técnico antes de proponer nada. Define una arquitectura objetivo pragmática para Traveler V1: Angular, Hexagonal obligatoria, DDD ligero selectivo, feature-first y local-first.
Propón bounded contexts a validar (Trip Management, Planning, Booking, Agenda & Experiences, Finance, Identity & Profile, Reporting, Notifications), con su lenguaje, límites y dependencias. Identifica agregados solo donde haya invariantes reales, y entidades y value objects candidatos (Money, Currency, DateRange, IDs).
Define puertos de entrada (casos de uso) y de salida (repositorios, Clock, IdGenerator, Geocoder, FileStorage; en V1 no hay NotificationGateway ni ExpenseRepository), los adaptadores V1 y los puntos de composición DI. Deja V2, sync y móvil para más adelante.
No implementes código. No introduzcas microservicios, Event Sourcing, CQRS completo, CRDT ni agregados artificiales sin necesidad demostrada. Mantén Angular y las APIs del navegador fuera del dominio. Marca cada decisión que requiera aprobación del Product Owner.
Cuando te autorice, crea docs/architecture/architecture-overview.md, hexagonal-architecture.md, domain-model.md y docs/architecture/decisions/ADR-NNN-*.md. Cada ADR lleva estado, contexto, decisión, alternativas, consecuencias y si requiere aprobación.
```

---

## 2. Coordinador por sprint

Úsalo al iniciar cada sprint, una vez cumplidos los prerrequisitos y la puerta de versión cuando corresponda.

### V1

#### S00 — Descubrimiento, gobierno y diseño arquitectónico

*F0 · 3–5 días hábiles*

```text
Actúa como Tech Lead y coordinador de Sprint 0 — Descubrimiento, gobierno y diseño arquitectónico de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S00 (F0); historias: TV1-001, TV1-002, TV1-003, TV1-004, TV1-005, TV1-006, TV1-007, TV1-008, TVA-001, TVA-002, TVA-003. Objetivo: Cerrar el descubrimiento de v33, preservar datos y aprobar las fronteras Hexagonales y el DDD ligero antes de programar funcionalidades.
Antes de empezar, verifica los prerrequisitos: Acceso a la fuente v33 y al repositorio; responsable de producto disponible para validar reglas.
Historias del sprint:
- TV1-001 (P0, 0.5 d): Versionar la captura de producción traveler.serbaros.com (25-nov) como fuente legacy inmutable
- TV1-002 (P0, 2 d): Inventariar pantallas, templates, Custom Elements y eventos
- TV1-003 (P0, 2 d): Documentar claves LocalStorage y formatos JSON
- TV1-004 (P0, 3 d): Validar reglas de presupuesto, grupos, reservas y balance
- TV1-005 (P0, 1 d): Auditar componentes Zard requeridos y mapa de equivalencias
- TV1-006 (P1, 1 d): Auditar D3, TopoJSON, world-atlas, Nominatim, fuentes y exportadores
- TV1-007 (P1, 0.5 d): Verificar manifest, service worker y requisitos offline
- TV1-008 (P0, 1 d): Crear repo Traveler, AGENTS.md, skills y CI base
- TVA-001 (P0, 1 d): Definir glosario ubicuo, bounded contexts y context map
- TVA-002 (P0, 1 d): Definir invariantes, agregados y value objects candidatos
- TVA-003 (P0, 1 d): Definir puertos, adaptadores y reglas de dependencia Hexagonal
Indicaciones específicas: Parte de los informes docs/analysis/00, 01 y 02 y de la propuesta del Prompt 04. Construye la matriz de componentes Zard (solo los que se usen) y valida versiones en https://zardui.com/docs/version-support. Carga en el inventario los comportamientos de producción contrarios a ADR-005 para no replicarlos.
Fuera de alcance: No crear componentes Angular funcionales; no migrar datos; no construir NestJS, sync ni Capacitor.
Definition of Done: No hay PII en fixtures/logs; fuente legacy intacta; cada contexto tiene responsabilidad y lenguaje; dependencias aprobadas; Sprint 1 listo.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

#### S01 — Fundaciones Angular, Zard UI y arquitectura ejecutable

*F1 · 3–5 días hábiles*

```text
Actúa como Tech Lead y coordinador de Sprint 1 — Fundaciones Angular, Zard UI y arquitectura ejecutable de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S01 (F1); historias: TV1-009, TV1-010, TV1-011, TV1-012, TV1-013, TV1-014, TVA-004, TVA-005. Objetivo: Crear el esqueleto ejecutable y verificable de Angular con límites hexagonales reales, sin migrar todavía las features.
Antes de empezar, verifica los prerrequisitos: Sprint 0 aprobado; decisiones de stack y contexto revisadas.
Historias del sprint:
- TV1-009 (P0, 1 d): Crear scaffold Angular CLI + TypeScript strict
- TV1-010 (P0, 0.5 d): Ejecutar zard-cli init en aplicación Angular
- TV1-011 (P0, 1 d): Instalar set mínimo de componentes Zard
- TV1-012 (P0, 1 d): Configurar Router, DI, Signals/RxJS y límites feature-first
- TV1-013 (P1, 1 d): Crear tokens de marca Traveler y temas obsidian/daylight sobre Zard
- TV1-014 (P0, 1 d): Configurar unit/component/E2E y CI
- TVA-004 (P0, 1 d): Implementar reglas de import boundaries y pruebas de arquitectura
- TVA-005 (P0, 1 d): Crear plantilla de feature hexagonal y composición DI
Indicaciones específicas: Fija versiones compatibles de Angular, Node, TypeScript, Zard UI y Tailwind v4 en un ADR y en el lockfile. Ejecuta `npx zard-cli@1.13.1 init` (Angular Application) y revisa el diff: components.json, provideZard(), tokens, PostCSS/Tailwind y paths. Usa **Angular 22** (D-09). Añade solo `npx zard-cli@1.13.1 add button sidebar dropdown tabs` (informe 03 §5); el resto de componentes llega en S02. No instales `dark-mode` de Zard: el tema va con un `ThemePort` propio (D-11). Instala `@ng-icons/core`, `@ng-icons/lucide` y las fuentes `@fontsource-variable/inter` y `/rubik` con versión exacta (informe 04 §5). No copies los Custom Elements del legacy ni sustituyas D3.
Fuera de alcance: No migrar mapa, LocalStorage, reservas, agenda, balance ni backend; no introducir NgRx, microfrontends o DDD táctico artificial.
Definition of Done: Build/lint/typecheck/tests/Playwright pasan; dominio TypeScript puro; no ciclos; dependencias comprobadas por tests.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

#### S02 — Shell, onboarding y experiencia global

*F2 · 1–2 semanas*

```text
Actúa como Tech Lead y coordinador de Sprint 2 — Shell, onboarding y experiencia global de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S02 (F2); historias: TV1-015, TV1-016, TV1-017, TV1-018, TV1-019. Objetivo: Entregar el marco de navegación y las vistas globales que permiten recorrer Traveler.
Antes de empezar, verifica los prerrequisitos: Angular shell, router, DI, Zard UI, CI y pruebas de arquitectura operativos.
Historias del sprint:
- TV1-015 (P0, 2 d): Migrar shell, header, sidebar y navegación móvil con Zard
- TV1-016 (P1, 1 d): Migrar onboarding y bienvenida
- TV1-017 (P0, 2 d): Migrar viajes recientes/lista y tabs globales
- TV1-018 (P1, 1 d): Migrar perfil local y preferencia de apariencia
- TV1-019 (P1, 2 d): Migrar pendientes, actividad y deep-links internos
Fuera de alcance: No migrar Planner/mapa, persistencia definitiva ni lógica financiera.
Definition of Done: Flujos globales completos; UI desacoplada; pruebas de navegación; diseño responsive y accesible.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

#### S03 — Dominio de viajes y persistencia local segura

*F3 · 1–2 semanas*

```text
Actúa como Tech Lead y coordinador de Sprint 3 — Dominio de viajes y persistencia local segura de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S03 (F3); historias: TV1-020, TV1-021, TV1-022, TV1-023, TV1-024, TVA-006. Objetivo: Implementar modelo de viaje y migración segura de LocalStorage a IndexedDB mediante puertos y adaptadores.
Antes de empezar, verifica los prerrequisitos: Contextos, contratos iniciales y fixtures de datos aprobados.
Historias del sprint:
- TV1-020 (P0, 2 d): Modelar Trip, Route, Stop, Traveler, Group, Origin y CountrySelection
- TV1-021 (P0, 2 d): Implementar repositorios y schema IndexedDB/Dexie
- TV1-022 (P0, 3 d): Migrar v4 y legacy v3/v2 sin pérdida
- TV1-023 (P1, 1 d): Migrar theme v1 y profile v1
- TV1-024 (P0, 1 d): Import/export JSON versionado
- TVA-006 (P1, 1 d): Establecer convenciones de dominio y contratos sincronizables
Indicaciones específicas: El migrador debe aceptar el export unificado de producción además de v4 y v3, con backup previo, vista previa y confirmación; no sobrescribas viajes por coincidencia de título.
Fuera de alcance: No implementar API, login ni Sync Engine; no borrar claves legacy sin evidencia y aprobación.
Definition of Done: Migración repetible sin pérdida; backup restaurable; componentes no conocen Dexie; dominio no depende de framework.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

#### S04 — Planner, geografía y rutas

*F4 · 2 semanas*

```text
Actúa como Tech Lead y coordinador de Sprint 4 — Planner, geografía y rutas de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S04 (F4); historias: TV1-025, TV1-026, TV1-027, TV1-028, TV1-029, TV1-030. Objetivo: Migrar Planner y mapa manteniendo paridad funcional con la v33.
Antes de empezar, verifica los prerrequisitos: Trip/Route/Traveler y repositorios locales funcionando; datos de mapa auditados.
Historias del sprint:
- TV1-025 (P0, 2 d): Integrar D3/TopoJSON en componente Angular
- TV1-026 (P0, 2 d): Migrar proyecciones, zoom, globo, controles táctiles
- TV1-027 (P0, 2 d): Migrar países por categoría/color y ciudades/pins
- TV1-028 (P0, 2 d): Migrar rutas alternativas, paradas, conexiones y transporte
- TV1-029 (P0, 2 d): Migrar orígenes, grupos y presencia de viajeros por ruta
- TV1-030 (P0, 2 d): Migrar presupuesto estimado y monedas EUR/USD/COP
Indicaciones específicas: D3 controla un subárbol SVG aislado y Angular el host; limpia listeners, observers y transiciones en DestroyRef. Nominatim va detrás de un puerto de salida con atribución, rate limit, caché y fallback.
Fuera de alcance: No cambiar motor de mapas (D3 en V1, D-10) sin nuevo ADR; no exceder tres rutas; no llamar Nominatim desde dominio.
Definition of Done: Mapa desmonta correctamente; rutas y selección consistentes; presupuesto coincide con fixtures; atribución visible.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

#### S05 — Reservas y agenda

*F5 · 1–2 semanas*

```text
Actúa como Tech Lead y coordinador de Sprint 5 — Reservas y agenda de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S05 (F5); historias: TV1-031, TV1-032, TV1-033, TV1-034. Objetivo: Migrar reservas, aprobaciones y agenda vinculadas a la ruta activa.
Antes de empezar, verifica los prerrequisitos: Rutas, ruta en edición y ruta de agenda persistidas; reglas de costes y estados validadas.
Historias del sprint:
- TV1-031 (P0, 2 d): Migrar aprobación, estados por área y checklist
- TV1-032 (P0, 3 d): Migrar alojamiento, transporte y actividades
- TV1-033 (P0, 3 d): Migrar calendario día/semana/mes, entradas y valoraciones
- TV1-034 (P1, 1 d): Migrar fotos, compresión y lightbox
Fuera de alcance: No introducir almacenamiento S3 en V1; no implementar notificaciones push.
Definition of Done: Estados válidos; costes reconciliados; agenda coherente con la ruta de agenda; fotos limitadas y errores recuperables.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

#### S06 — Finanzas, liquidaciones e informes

*F6 · 2 semanas*

```text
Actúa como Tech Lead y coordinador de Sprint 6 — Finanzas, liquidaciones e informes de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S06 (F6); historias: TV1-035, TV1-036, TV1-037. Objetivo: Migrar el dominio financiero y reportes, priorizando exactitud y trazabilidad.
Antes de empezar, verifica los prerrequisitos: Reservas/agenda integradas; casos financieros aprobados.
Historias del sprint:
- TV1-035 (P0, 3 d): Migrar gastos, pagos y liquidación simplificada/uno a uno
- TV1-036 (P1, 2 d): Migrar fondo común, aportes, gastos y subgrupos
- TV1-037 (P1, 2 d): Migrar Word/PDF/HTML y captura PNG de mapa
Indicaciones específicas: Usa precisión decimal para Money y casos financieros aprobados por producto; no cambies resultados esperados sin aprobación.
Fuera de alcance: No implementar contabilidad general ni Event Sourcing; no alterar resultados esperados sin aprobación de producto.
Definition of Done: Saldos cuadran con fixtures; operaciones auditables; exportaciones legibles; PII minimizada.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

#### S07 — PWA, calidad integrada y release V1

*F7 · 1–2 semanas*

```text
Actúa como Tech Lead y coordinador de Sprint 7 — PWA, calidad integrada y release V1 de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S07 (F7); historias: TV1-038, TV1-039, TV1-040. Objetivo: Cerrar paridad prioritaria, capacidades offline, calidad y publicación de V1.
Antes de empezar, verifica los prerrequisitos: Features V1 integradas; matriz de paridad y offline preparada.
Historias del sprint:
- TV1-038 (P1, 2 d): Implementar estrategia manifest/service worker/offline
- TV1-039 (P0, 3 d): E2E de flujos integrados, accesibilidad y responsive
- TV1-040 (P0, 2 d): Rendimiento, privacidad, restore y checklist de release
Indicaciones específicas: Prefiere Angular Service Worker. Documenta la matriz offline por feature y prueba restore y migraciones en instalación limpia y en upgrade.
Fuera de alcance: No desplegar backend V2 ni sincronización distribuida.
Definition of Done: Criterios críticos aprobados; restore probado; offline documentado; no hay defectos críticos abiertos.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

### V2

#### S08 — Descubrimiento y contratos del backend

*F8 · 1–2 semanas*

```text
Actúa como Tech Lead y coordinador de Sprint 8 — Descubrimiento y contratos del backend de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S08 (F8); historias: TV2-001, TV2-002, TV2-003. Objetivo: Diseñar backend y límites modulares sin comenzar por endpoints improvisados.
Antes de empezar, verifica los prerrequisitos: V1 aceptada y documentación de dominio actualizada.
Historias del sprint:
- TV2-001 (P0, 3 d): Definir bounded contexts, modelo relacional, threat model y requisitos de despliegue
- TV2-002 (P0, 2 d): Diseñar contratos REST y especificación OpenAPI versionada
- TV2-003 (P0, 2 d): Seleccionar proveedor OIDC/OAuth 2.0 y diseñar sesiones/roles
Fuera de alcance: No implementar login ni base productiva en este sprint.
Definition of Done: Contratos revisados; ownership y permisos claros; amenazas priorizadas; ADRs aprobados.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

#### S09 — Fundación NestJS, PostgreSQL y DevOps

> **Nota (`D-117`, 23-dic-2026):** el backend se construye con Java 25, Spring Boot, jOOQ y Flyway, no con NestJS y Prisma (ADR-027). El prompt se conserva como se escribió: donde diga NestJS o Prisma, aplica ADR-027 y la skill `spring-boot-backend-architecture`.

*F9 · 1–2 semanas*

```text
Actúa como Tech Lead y coordinador de Sprint 9 — Fundación NestJS, PostgreSQL y DevOps de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S09 (F9); historias: TV2-004, TV2-005, TV2-006. Objetivo: Crear monolito modular desplegable con persistencia relacional controlada.
Antes de empezar, verifica los prerrequisitos: ADRs de backend, OpenAPI, identidad y threat model aprobados.
Historias del sprint:
- TV2-004 (P0, 3 d): Crear NestJS modular, config por entorno, health checks y logging seguro
- TV2-005 (P0, 3 d): Configurar PostgreSQL + Prisma y migraciones versionadas
- TV2-006 (P0, 2 d): Docker Compose local, CI/CD y entornos de despliegue
Fuera de alcance: No dividir en microservicios; no añadir Redis/BullMQ sin necesidad medida.
Definition of Done: Entorno reproducible; migraciones ensayadas; health y CI pasan; logs no contienen PII.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

#### S10 — Identidad, autorización y API de negocio

> **Nota (`D-117`, 23-dic-2026):** el backend se construye con Java 25, Spring Boot, jOOQ y Flyway, no con NestJS y Prisma (ADR-027). El prompt se conserva como se escribió: donde diga NestJS o Prisma, aplica ADR-027 y la skill `spring-boot-backend-architecture`.

*F10 · 2 semanas*

```text
Actúa como Tech Lead y coordinador de Sprint 10 — Identidad, autorización y API de negocio de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S10 (F10); historias: TV2-007, TV2-008, TV2-009, TV2-010, TV2-011. Objetivo: Habilitar acceso multiusuario y endpoints protegidos sin romper el modo local-first.
Antes de empezar, verifica los prerrequisitos: NestJS/Prisma/PostgreSQL y CI de backend disponibles.
Historias del sprint:
- TV2-007 (P0, 3 d): Implementar login OIDC, usuarios y perfil servidor
- TV2-008 (P0, 3 d): Implementar membresías y permisos por viaje
- TV2-009 (P0, 4 d): Implementar endpoints iniciales de viajes, viajeros, grupos y rutas
- TV2-010 (P0, 5 d): Implementar reservas, agenda, gastos y liquidaciones
- TV2-011 (P0, 3 d): Añadir ApiTripRepository y adaptadores HTTP
Fuera de alcance: No eliminar repositorios locales ni forzar conectividad para leer/modificar datos locales.
Definition of Done: Tests de autorización por recurso; contratos OpenAPI actualizados; cliente puede seguir operando localmente.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

### V2.x

#### S11 — Sync Engine e integridad multi-dispositivo

*F11 · 2–3 semanas*

```text
Actúa como Tech Lead y coordinador de Sprint 11 — Sync Engine e integridad multi-dispositivo de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S11 (F11); historias: TV2-012, TV2-013, TV2-014, TV2-015. Objetivo: Sincronizar cambios incrementales con idempotencia y resolución explícita de conflictos.
Antes de empezar, verifica los prerrequisitos: API segura, identidad, permisos, repositorios HTTP y versionado listos.
Historias del sprint:
- TV2-012 (P0, 3 d): Diseñar change journal, outbox/inbox, cursor y versionado
- TV2-013 (P0, 5 d): Implementar SyncCoordinator y envío/reintento de operaciones
- TV2-014 (P0, 4 d): Resolver conflictos por agregado y política financiera estricta
- TV2-015 (P0, 3 d): Pruebas offline/online, pérdida de red, reloj desfasado y multi-dispositivo
Indicaciones específicas: Nunca uses last-write-wins para gastos, aportes o liquidaciones.
Fuera de alcance: No usar CRDT ni LWW global por defecto; no considerar IndexedDB una caché descartable.
Definition of Done: No se pierden operaciones; duplicados no duplican efectos; conflictos recuperables; integridad financiera probada.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

### V2

#### S12 — Archivos, procesos asíncronos y operación

*F12 · 1–2 semanas*

```text
Actúa como Tech Lead y coordinador de Sprint 12 — Archivos, procesos asíncronos y operación de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S12 (F12); historias: TV2-016, TV2-017, TV2-018, TV2-019. Objetivo: Completar capacidades servidoras y preparar operación confiable.
Antes de empezar, verifica los prerrequisitos: Sync básico integrado y pruebas de consistencia pasando.
Historias del sprint:
- TV2-016 (P1, 3 d): Almacenamiento S3 compatible para fotos/recibos
- TV2-017 (P2, 3 d): Procesos asíncronos y notificaciones; evaluar Redis/BullMQ
- TV2-018 (P0, 3 d): Backups, restore, métricas, logs, alertas y runbooks
- TV2-019 (P0, 3 d): Auditoría de seguridad, privacidad, rate limiting y pruebas API
Fuera de alcance: No incorporar infraestructura por moda; no guardar archivos públicos sin política.
Definition of Done: Restore demostrado; archivos autorizados; secretos protegidos; hallazgos críticos resueltos.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

### V3

#### S13 — Descubrimiento y fundación móvil Capacitor

*F13 · 2 semanas*

```text
Actúa como Tech Lead y coordinador de Sprint 13 — Descubrimiento y fundación móvil Capacitor de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S13 (F13); historias: TV3-001, TV3-002, TV3-003, TV3-004, TV3-005, TV3-006. Objetivo: Validar Capacitor y crear base móvil sin asumir paridad nativa automática.
Antes de empezar, verifica los prerrequisitos: V2/V2.x estable; acceso a equipos/dispositivos y cuentas de desarrollo según alcance.
Historias del sprint:
- TV3-001 (P0, 3 d): Spike Capacitor + Angular y matriz de plugins nativos
- TV3-002 (P0, 3 d): Definir navegación, safe areas, gestos, formularios y estados offline móvil
- TV3-003 (P0, 3 d): Crear proyecto Capacitor y configuración Android/iOS
- TV3-004 (P0, 2 d): Integrar almacenamiento seguro de credenciales y gestión de sesión
- TV3-005 (P1, 4 d): Integrar cámara, archivos, compartir y deep links
- TV3-006 (P0, 4 d): Adaptar sincronización a conectividad, ciclo de vida y batería
Fuera de alcance: No publicar en tiendas; no duplicar reglas de dominio en código nativo.
Definition of Done: Build reproducible; plugins evaluados; credenciales seguras; flujos esenciales validados en dispositivos.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

#### S14 — Release Android

*F14 · 1–2 semanas*

```text
Actúa como Tech Lead y coordinador de Sprint 14 — Release Android de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S14 (F14); historias: TV3-007. Objetivo: Preparar, firmar y liberar Traveler Android con calidad verificable.
Antes de empezar, verifica los prerrequisitos: Build Android reproducible, plugins y UX móvil aprobados.
Historias del sprint:
- TV3-007 (P0, 4 d): Firmar, probar y publicar Android
Fuera de alcance: No publicar producción sin aprobación expresa y credenciales de propietario.
Definition of Done: Build firmado reproducible; pruebas críticas pasan; políticas completas; release aprobado.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

#### S15 — Release iOS

*F15 · 1–2 semanas*

```text
Actúa como Tech Lead y coordinador de Sprint 15 — Release iOS de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S15 (F15); historias: TV3-008. Objetivo: Preparar distribución iOS con firma y requisitos Apple.
Antes de empezar, verifica los prerrequisitos: Mac/Xcode y cuenta Apple Developer disponibles.
Historias del sprint:
- TV3-008 (P0, 5 d): Firmar, probar y publicar iOS
Fuera de alcance: No prometer publicación si faltan Mac/Xcode, cuenta o aprobación de Apple.
Definition of Done: Build firmado; TestFlight validado; permisos/privacidad aprobados; release autorizado.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

#### S16 — Push, calidad móvil y operación

*F16 · 1–2 semanas*

```text
Actúa como Tech Lead y coordinador de Sprint 16 — Push, calidad móvil y operación de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo S16 (F16); historias: TV3-009, TV3-010. Objetivo: Cerrar capacidades móviles transversales y operación post-release.
Antes de empezar, verifica los prerrequisitos: Apps instalables y sistema de identidad/push aprobado.
Historias del sprint:
- TV3-009 (P1, 3 d): Integrar push FCM/APNs y preferencias
- TV3-010 (P0, 4 d): Accesibilidad, rendimiento, batería, crash reporting y pruebas físicas
Fuera de alcance: No enviar notificaciones sin consentimiento ni datos sensibles en payloads.
Definition of Done: Push opt-in; deep links seguros; estabilidad y rendimiento aprobados; operación documentada.
Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Al cerrar, comprueba la verificación arquitectónica (domain puro, presentation sin persistencia ni reglas, puertos y adaptadores, límites documentados, tests de dominio y contrato, boundaries en CI). Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.
```

---

## 3. Prompts por rol

### Coordinador / Tech Lead

```text
Actúa como Tech Lead de Traveler by Serbaros. Usa AGENTS.md, el backlog y la matriz de paridad como fuentes de verdad. Divide el trabajo en tareas pequeñas (3 a 7 por sprint), asigna un responsable por área, identifica dependencias y evita que dos agentes editen los mismos archivos. Antes de implementar, exige contratos para las interfaces compartidas (puertos y tipos de dominio). No marques una tarea como terminada sin criterios de aceptación, pruebas ejecutadas con evidencia y revisión de otro agente. No hagas merge, push ni release sin aprobación humana.
```

### Coordinador · Retomar un sprint en curso

**Cuándo:** el coordinador anterior se cortó (límite de uso, cambio de herramienta) y hay que seguir con Claude, Gemini o Codex. Necesita:

- `planning/<Sxx>-traspaso.md`: lo mantiene el coordinador en cada hito.
- `planning/<Sxx>-sesiones/<sesión>.md`: el traspaso de cada sesión de trabajo (saldos, fondo, reporting…), que cada sesión actualiza después de cada commit, decisión o espera. Recoge el worktree y la rama, los commits, los cambios sin commit, el paso actual y el siguiente, los permisos, el puerto E2E, qué espera, los últimos resultados reales y los riesgos. Las sesiones de Claude en worktrees aislados no pueden escribir en el checkout principal: lo escriben en su carpeta de notas compartida y el coordinador lo copia a `planning/<Sxx>-sesiones/` en cada hito.

Sustituye `<Sxx>` por el sprint.

```text
Actúa como Tech Lead y coordinador del sprint <Sxx> de Traveler by Serbaros. Vas a RETOMAR un sprint en curso, no a empezarlo.

1. Lee, en este orden: AGENTS.md (o GEMINI.md), planning/<Sxx>-traspaso.md (estado global y acuerdos), todos los archivos de planning/<Sxx>-sesiones/ (dónde se quedó cada sesión de trabajo), docs/agent-work/<Sxx>-arranque.md (reparto de archivos y orden de fusión) y docs/agent-work/<Sxx>-decisiones-po.md.
2. Reconstruye el estado real antes de actuar: `git fetch`, `git log --oneline -10 origin/main`, `gh pr list --state all --limit 10` y, para cada rama de los traspasos, `git log --oneline origin/main..<rama>`. Mira también los worktrees de `.claude/worktrees/` (`git worktree list`, y `git status` en cada uno). Compáralo con los traspasos y dime qué ha cambiado desde que se escribieron. Si el traspaso de una sesión contradice lo que ves en Git, manda Git.
3. Preséntame un resumen: qué está fusionado, qué PR están abiertos y su CI, qué ramas tienen trabajo sin subir, en qué paso se quedó cada sesión, qué acuerdos de coordinación siguen pendientes y qué decisiones del PO faltan por registrar.
4. Propón el siguiente paso respetando el orden de fusión y los acuerdos (contratos entre sesiones, permisos extra y avisos pendientes). Para continuar la tarea de una sesión, parte de su traspaso: no rehagas lo que ya tiene commiteado. Trabaja en su mismo worktree solo si esa sesión no está activa; si reaparece, para y avísame.

Reglas: no hagas push, merge, PR ni cambios destructivos sin mi aprobación explícita en esta conversación. No inventes resultados de pruebas: ejecútalas y registra la salida real. En local, el E2E se lanza con `E2E_WORKERS=2` y un `E2E_PORT` propio por worktree, nunca dos a la vez en el mismo worktree. Mantén al día planning/<Sxx>-traspaso.md y el traspaso de la sesión que estés continuando, en cada hito, para poder retomar otra vez si te cortas. Si tu herramienta no puede lanzar sesiones paralelas, haz las tareas de una en una, en el orden de fusión.
```

### Analista de legacy

```text
Analiza legacy/index.html (captura de producción de traveler.serbaros.com del 25-nov-2026, SHA-256 5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001) sin modificarlo. Identifica pantallas, eventos, reglas de negocio, estructuras de datos, persistencia en LocalStorage, dependencias y flujos de usuario. Entrega un inventario trazable y la matriz de paridad. Distingue hechos observados, inferencias y preguntas abiertas; no inventes comportamientos. Señala los comportamientos de producción que contradicen ADR-005 para que no se repliquen.
```

### Arquitecto

```text
Diseña la arquitectura de Traveler con Angular + TypeScript strict, componentes standalone y Zard UI real, siguiendo Hexagonal (Ports & Adapters) obligatoria, DDD ligero selectivo, feature-first y local-first. El dominio es TypeScript puro; los adaptadores (Dexie, Nominatim, D3, archivos) viven en infrastructure y se conectan por DI. Define contratos mínimos, reglas de dependencia verificables en CI y ADRs con alternativas. Evita sobrearquitectura: nada de NgRx, microservicios, Event Sourcing, CQRS completo ni agregados artificiales sin ADR.
```

### Implementador de feature

```text
Implementa únicamente la tarea asignada y respeta los archivos permitidos y los contratos aprobados. Sigue la skill aplicable (angular-typescript-development, zard-ui-angular, indexeddb-dexie, d3-angular-integration…). Las reglas van en domain/application; los componentes solo invocan casos de uso y nunca acceden a LocalStorage/IndexedDB. Añade pruebas, ejecuta lint, typecheck, test y build, y reporta archivos modificados, comandos, resultados reales, decisiones, supuestos y pendientes. No cambies contratos compartidos ni amplíes el alcance sin autorización.
```

### QA / revisor

```text
Usa el subagente qa-engineer. Revisa la tarea contra sus criterios de aceptación y la matriz de paridad con el legacy. Ejecuta o propone pruebas unitarias, de componente, de contrato y E2E (Playwright) pertinentes, y los tests de arquitectura. Busca regresiones, errores de tipos, problemas de accesibilidad, offline, privacidad, seguridad y rendimiento. Devuelve hallazgos priorizados (bloqueante, mayor, menor, recomendación) con pasos reproducibles. No apruebes por apariencia, no debilites ni borres tests para obtener verde y no afirmes que algo pasó sin haberlo ejecutado. No revises tu propio cambio.
```

### Second Reviewer (segunda opinión)

```text
Usa el subagente second-reviewer. Lee AGENTS.md, las decisiones del PO en docs/agent-work/ y los entregables del sprint correspondiente.
En modo solo lectura, valida de forma independiente que las historias, el Definition of Done y los guardarraíles del repositorio estén realmente cubiertos con evidencia verificable.
Cruza coherencia entre análisis funcional/técnico, arquitectura (architecture-overview, hexagonal-architecture, domain-model), ADRs, fixtures y casos de prueba.
Aporta una segunda opinión constructiva: identifica puntos ciegos, contradicciones, riesgos para el siguiente sprint y mejoras concretas (priorizadas por impacto y esfuerzo, indicando si requieren decisión del PO o ADR).
No modifiques código ni documentos normativos; pide autorización antes de escribir el borrador en planning/borradores/ o el informe aprobado en docs/second-reviews/<sprint>/.
```

### Validación y segunda opinión de S00

```text
Usa el subagente second-reviewer. Lee AGENTS.md, docs/README.md, docs/agent-work/S00-decisiones-po.md y la sección S00 de docs/prompts/Traveler_Prompts_Agentes.md.
Audita en solo lectura el cierre de Sprint 0 (TV1-001 a TV1-008 y TVA-001 a TVA-003):
1. Verifica legacy/index.html contra legacy/SHA256SUMS y los guardarraíles de .github/workflows/ci.yml (JSON válidos, ausencia de PII en docs/testing/, archivos prohibidos).
2. Comprueba que las decisiones D-01 a D-19 están reflejadas coherentemente en domain-model.md, hexagonal-architecture.md, architecture-overview.md, los ADRs 001–020, docs/testing/casos-financieros-S00.* y las indicaciones de S01.
3. Revisa si hay discrepancias pendientes (por ejemplo, matriz de paridad en docs/functional-specification/, coherencia de AGENTS.md vs C1–C12, scripts/dependencias o riesgos para S01 con Angular 22 + Zard UI + Tailwind v4).
4. Entrega hallazgos por severidad (bloqueante, mayor, menor) y una segunda opinión con mejoras accionables antes o durante S01.
Primero entrega un borrador en planning/borradores/S00-second-review.md para revisión del usuario y, solo tras su aprobación, pásalo a docs/second-reviews/S00/s00-second-review.md.
```

### Evaluación de una second-review (arquitecto e implicados)

#### Plantilla reutilizable (cualquier sprint)

```text
Actúa como Tech Lead coordinando a solution-architect (y a qa-engineer, functional-analyst o technical-analyst según el área afectada) para revisar la segunda opinión emitida por second-reviewer en <ruta-del-informe>.
Lee AGENTS.md, las decisiones del PO en docs/agent-work/, docs/architecture/* y los entregables del sprint revisado.
Para cada hallazgo y cada propuesta de mejora:
1. Contrasta con evidencia real del repositorio si el hallazgo es cierto, parcial o un falso positivo.
2. Emite una resolución explícita: ACEPTADO | MATIZADO | RECHAZADO (justificando impacto, alcance y evitando sobrearquitectura).
3. Para los puntos aceptados en documentación o arquitectura, prepara la propuesta exacta de actualización (o borrador en planning/borradores/ si corresponde) sin implementar código ni tocar legacy/.
4. Señala qué decisiones requieren aprobación del Product Owner o nuevo ADR, y qué queda diferido a un sprint posterior.
5. Indica si el informe revisado queda listo para aprobarse y archivarse en docs/second-reviews/<sprint>/.
```

#### Revisión de S00 (`planning/borradores/S00-second-review.md`)

```text
Actúa como Tech Lead coordinando a solution-architect (y en lo que corresponda a qa-engineer y functional-analyst) para revisar la segunda opinión de S00 emitida por second-reviewer en planning/borradores/S00-second-review.md.
Lee AGENTS.md, docs/agent-work/S00-decisiones-po.md, docs/architecture/*, docs/testing/casos-financieros-S00.* y docs/Traveler_Guia_Consolidada_Paso_a_Paso_V1_V3.md.
Por cada hallazgo (M1–M3, m1–m4) y cada mejora propuesta (#1–#6) en la second-review:
1. Contrasta con evidencia real del repositorio si el hallazgo es cierto, parcial o un falso positivo.
2. Emite una resolución explícita: ACEPTADO | MATIZADO | RECHAZADO (con motivo técnico y de alcance; sin sobrearquitectura).
3. Para los puntos aceptados en arquitectura/dominio (domain-model.md, hexagonal-architecture.md, architecture-overview.md, ADRs, S00-decisiones-po.md o parity-matrix), prepara la propuesta exacta de actualización de documentos o borrador en planning/borradores/ antes de tocar docs/ (sin modificar código ni legacy/).
4. Indica qué puntos requieren confirmación del Product Owner y cuáles quedan diferidos a S01 o S02.
5. Confirma si el informe planning/borradores/S00-second-review.md puede aprobarse para pasar a docs/second-reviews/S00/s00-second-review.md (añadiendo, si procede, la sección de resolución/respuesta).
```

---

## 4. Plantilla de tarea para un agente

```text
ID / título:
Objetivo verificable:
Contexto y referencias (ADR, guía del sprint, inventario):
Alcance incluido:
Fuera de alcance:
Archivos o carpetas que puede modificar:
Archivos/contratos que NO puede modificar:
Interfaces y dependencias (puertos, tipos de dominio):
Criterios de aceptación:
Pruebas obligatorias:
Skill que debe leer:
Riesgos / supuestos:
Entrega: resumen, archivos, comandos, pruebas ejecutadas con evidencia, decisiones y pendientes.
```

---

## 5. Anexo: prompts originales (histórico)

Texto literal de los documentos anteriores, como referencia. **No usarlos tal cual**: citan Serbaros Tracker, IDs antiguos (ST-xxx) o la fuente `traveler-zardui-v33.html`.

### Plan de Tracker (14-nov) · Coordinador

```text
Actúa como Tech Lead de la migración de Serbaros Tracker. Usa AGENTS.md, el backlog y la matriz de paridad como fuentes de verdad. Divide el trabajo en tareas pequeñas, asigna un responsable por área, identifica dependencias y evita que dos agentes editen los mismos archivos. Antes de implementar, exige contratos para interfaces compartidas. No marques una tarea terminada sin criterios de aceptación, pruebas y revisión.
```

### Plan de Tracker (14-nov) · Analista de legacy

```text
Analiza el HTML original sin modificarlo. Identifica pantallas, eventos, reglas de negocio, estructuras de datos, persistencia, dependencias y flujos de usuario. Entrega inventario trazable y matriz de paridad. Distingue hechos observados, inferencias y preguntas abiertas; no inventes comportamientos.
```

### Plan de Tracker (14-nov) · Arquitecto

```text
Diseña la arquitectura Angular + TypeScript para Serbaros Tracker con componentes standalone, dominio independiente, DI, D3 encapsulado y PWA. Define contratos mínimos y desacoplamiento del host.
```

### Plan de Tracker (14-nov) · Implementador de feature

```text
Implementa únicamente la tarea asignada y respeta los archivos permitidos y contratos aprobados. Sigue la skill aplicable, añade pruebas, ejecuta lint/test/build y reporta archivos modificados, decisiones, supuestos y pendientes. No cambies contratos compartidos ni amplíes el alcance sin autorización.
```

### Plan de Tracker (14-nov) · QA / revisor

```text
Revisa la tarea contra sus criterios de aceptación y la matriz de paridad. Ejecuta o propone pruebas unitarias, de componente y E2E pertinentes. Busca regresiones, errores de tipos, problemas de accesibilidad, offline, seguridad y rendimiento. Devuelve hallazgos priorizados con pasos reproducibles; no apruebes por apariencia solamente.
```

### Guía Sprint 0 Tracker Angular (14-nov)

```text
Actúa como Tech Lead y coordinador del Sprint 0 de Serbaros Tracker. Lee primero AGENTS.md y las skills pertinentes. No empieces a migrar funcionalidades ni a modificar el HTML original. Tu objetivo es dejar el repositorio preparado, verificar Git/Node/gestor de paquetes y el estado del proyecto, instalar y validar AGENTS.md y .agents/skills/, establecer el flujo de ramas/PR/revisión, y configurar únicamente el CI que sea válido para el estado actual del repositorio. Coordina al analista legacy para iniciar ST-001, ST-002 y ST-003: inventario funcional, esquema real LocalStorage v2/v3 y JSON exportado, y dependencias/endpoints/exportadores. Distingue hechos observados, inferencias y pendientes. No inventes scripts, versiones, campos de datos ni contratos. No borres ni transformes datos; no sobrescribas archivos existentes; no hagas push, merge ni cambios destructivos sin autorización humana. Evita que dos agentes editen los mismos archivos. Entrega un reporte con: estado inicial, tareas realizadas, archivos creados/modificados, comandos ejecutados, resultado real de CI/pruebas, matriz de pendientes, riesgos, decisiones que requieren aprobación y recomendación para el siguiente sprint. Marca como bloqueado cualquier criterio que no hayas podido verificar.
```

### Guía Sprint 1 Tracker Angular (14-nov)

```text
Actúa como Tech Lead y coordina Sprint 1 de Serbaros Tracker. Lee AGENTS.md, skills, backlog y ADR. Ejecuta ST-004 a ST-008. Verifica el cierre de ST-001 a ST-003. Crea scaffold Angular CLI + TypeScript con strict mode y componentes standalone. Configura Angular Router, DI, Signals/RxJS, estructura feature-first, estilos locales, contrato público/configuración/basePath, pruebas compatibles, TestBed/Angular Testing Library, Playwright y CI. No migres pantallas, D3, datos, LocalStorage, IndexedDB ni PWA en este sprint. No inventes versiones, scripts, modelos o contratos. Delimita archivos por agente y solicita aprobación para cambios globales. Entrega estado por ST-ID, archivos, comandos y resultados reales de pruebas/CI, contrato público, ADR, riesgos y recomendación para Sprint 2. No marques tareas completas sin verificar criterios; no hagas merge sin autorización.
```

### Guía Sprint 0 Traveler V1 (17-nov 00:32)

```text
Actúa como Tech Lead de Traveler V1. Lee AGENTS.md, skills, inventario, ADR y backlog. Ejecuta únicamente Sprint 0: inspecciona el HTML legacy inmutable, documenta pantallas/eventos/datos/dependencias, construye fixtures anonimizados y matriz de paridad, verifica reglas financieras con producto y deja CI/repo preparados. No migres pantallas ni implementes lógica Angular. No inventes reglas ni contratos; marca cada hallazgo como observado, inferido o pendiente. Entrega evidencia, riesgos, decisiones y recomendación de alcance para Sprint 1. No hagas merge sin aprobación humana.
```

### Guía Sprint 1 Traveler V1 (17-nov 00:32)

```text
Actúa como Tech Lead y coordina Sprint 1 de Traveler V1. Lee AGENTS.md, skills, ADR, inventario y backlog. Verifica cierre de Sprint 0 y ejecuta TV1-007 a TV1-011. Crea scaffold Angular CLI + TypeScript strict, Router, DI, Signals/RxJS, estructura feature-first, tokens/temas, shell y pruebas/CI. No migres D3, datos, persistencia, reservas, agenda ni balance. No inventes versiones, scripts, modelos o contratos: inspecciona el repo y registra decisiones. Delimita archivos por agente y evita ediciones concurrentes. Entrega estado por TV-ID, archivos, comandos y resultados reales de CI, riesgos y propuesta Sprint 2. No hagas merge sin autorización.
```

### Guía Sprint 0 Traveler V1 Zard UI (17-nov 20:24)

```text
Actúa como Tech Lead de Traveler V1. Lee AGENTS.md, skills, arquitectura, inventario y backlog. Ejecuta Sprint 0 solamente. Inspecciona traveler-zardui-v33.html inmutable; distingue tokens Zard de componentes reales; documenta templates, Custom Elements, flujos, datos y dependencias; crea fixtures anonimizados; valida reglas financieras con producto; prepara repo/CI y matriz de componentes Zard. No migres pantallas ni escribas lógica Angular de negocio. No inventes contratos. Entrega evidencia, TV-IDs, riesgos y propuesta de Sprint 1. No hagas merge sin aprobación humana.
```

### Guía Sprint 1 Traveler V1 Zard UI (17-nov 20:24)

```text
Coordina Sprint 1 de Traveler V1. Lee AGENTS.md, skills, ADR, inventario y backlog. Ejecuta TV1-009 a TV1-014. Crea scaffold Angular strict, ejecuta zard-cli init, revisa la configuración generada, añade solo los componentes Zard aprobados, integra Tailwind v4, Router, DI, Signals/RxJS, estructura feature-first, shell responsive y CI. No migres mapa, persistencia ni módulos de negocio. No inventes versiones ni APIs; consulta documentación oficial y verifica build. Entrega TV-IDs, archivos, comandos/resultados y riesgos. No hagas merge sin autorización humana.
```
