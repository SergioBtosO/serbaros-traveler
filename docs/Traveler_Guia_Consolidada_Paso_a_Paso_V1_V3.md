# Traveler by Serbaros — Guía consolidada paso a paso (V1 → V3)

> **Nombres de fase (ADR-025, `D-81`):** este documento conserva los nombres del 24-nov. Equivalencia vigente: «V1» = Beta `0.x`, «V2» = V1 `1.0.0` (backend), «V2.x» = `1.1` (sync), «V3» = Mobile.

> **Documento único de arranque y ejecución** del proyecto nuevo `serbaros-traveler`.
> Consolida y reemplaza para lectura la documentación dispersa en `_documentacion/serbaros-traveling` y `_documentacion/serbaros-tracker`.
> **Versión de referencia:** esta copia del repositorio (`docs/`). La carpeta local `planning/` (fuera de Git) conserva el material de trabajo y el histórico. En el repo, la fuente legacy está en `legacy/index.html` (ver `legacy/README.md`).
> Fecha de consolidación: **24-nov-2026** (fuente legacy actualizada el 25-nov-2026) · Base normativa: **Hexagonal + DDD ligero (17-nov-2026)** + **Claude Code Starter Kit (18-nov-2026)**.

---

## 0. Control de versiones de la documentación

### 0.1 Línea de tiempo (de más antiguo a más reciente)

| Fecha | Paquete / documento | Estado | Qué aportó |
|---|---|---|---|
| 14-nov | **Serbaros Tracker** — Plan de construcción con agentes y skills (Angular), ADR, guías Sprint 0/1, backlog de migración, `AGENTS_Serbaros_Tracker*.md` | **Histórico (metodología)** | Modelo de agentes, plantilla de tarea, ciclo de sprint, "primeros 10 pasos", prompts por rol. Tracker deja de ser producto: se integra en Planner. |
| 16-nov | `serbaros-traveler-v25…v30.html` | Histórico | Iteraciones del prototipo. |
| 17-nov 00:32 | **Traveler V1** (Kit Arranque Angular, ADR técnica, Inventario funcional, Guías S0/S1, Backlog V1) | Sustituido | Primera documentación de Traveler V1 (solo V1, sin Zard real). |
| 17-nov 01:11 | **Manual de marca** + `traveler-by-serbaros-marca.zip` | **Vigente** | Logo, colores, tipografía, iconos, assets del mapa. |
| 17-nov 01:43 | `serbaros-traveling-diseno/index.html` (v33 TailAdmin) | Referencia de diseño (ya no es fuente) | Base de la que salió producción. SHA-256 `d6e2e52b…acb4`, 1.170.227 bytes. |
| 17-nov 19:41 | `traveler-zardui-v33.html` | Descartado como fuente | Era la fuente citada en los documentos (SHA-256 `8fd7003c…e87618`). |
| 17-nov 20:24 | **Traveler V1 Angular + Zard UI** (ADR ZardUI, Inventario v33, Guías S0/S1 ZardUI, Backlog ZardUI, Kit skills ZardUI) | Parcialmente vigente | Hallazgo "v33 usa Custom Elements, no Zard real"; comandos `zard-cli`; matriz de componentes Zard; ADR-001…008. |
| 17-nov 20:32 | **Traveler Documentación V1 a V3** (Roadmap V1–V3, Inventario V1–V3, Backlog completo, Kit skills V1–V3) | Parcialmente vigente | Visión V1/V2/V2.x/V3, stack completo, ADR-001…012, criterios de salida por versión, 18 skills. |
| 17-nov 20:43 | **Traveler Hexagonal + DDD ligero V1–V3** (Roadmap, Inventario, Backlog 75 ítems, Manual de todos los sprints, 17 guías S00–S16, AGENTS.md) | **VIGENTE — NORMATIVO** | Arquitectura obligatoria Hexagonal + DDD ligero, tareas TVA-001…006, sprints S00–S16 con puertas de versión. |
| 18-nov 22:16 | **Traveler Claude Code Starter Kit** | **VIGENTE — arranque** | `AGENTS.md` final + 3 skills de arquitectura + 5 subagentes `.claude/agents/`. Primer paso: Prompt 01 (inspección del repo). |
| 18/19-nov | `traveler-zardui-v33 (1).html`, `traveler-zardui-v33-fixed.html` | Descartados como fuente | Solo referencia visual. Ver §0.3 D1. |
| 25-nov (captura) | **`planning/03_legacy/traveler-serbaros-com-2026-11-25.html`**, la copia de https://traveler.serbaros.com (Netlify) | **VIGENTE — FUENTE LEGACY (decisión PO 25-nov)** | Versión publicada: v33 TailAdmin + parches de import/export, cuota e imágenes (ver D1c). SHA-256 `5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001`, 1.175.237 bytes, ETag `861caa296d422db38d78d847db326815-ssl`. |

### 0.2 Regla de precedencia

1. **ADR aprobado y backlog actualizado** prevalecen sobre cualquier otro texto (regla del `AGENTS.md`).
2. Paquete **Hexagonal + DDD ligero (17-nov 20:43)** + **Starter Kit (18-nov)** = norma vigente.
3. Paquetes anteriores (V1–V3 genérico, V1 ZardUI) se usan **solo** para el detalle que la versión Hexagonal no repite (comandos Zard, matriz de componentes, ADRs numerados, stack detallado, criterios de salida). Este documento ya incorpora ese detalle.
4. Documentación de **Tracker** = solo metodología de trabajo con agentes. No se crea producto Tracker.

### 0.3 Discrepancias detectadas que hay que resolver en Sprint 0

| # | Discrepancia | Recomendación |
|---|---|---|
| D1 | Los documentos citan `traveler-zardui-v33.html` (SHA-256 `8fd7003c…e87618`). Había además otras dos variantes, `v33 (1)` y `v33-fixed`. | **RESUELTO (25-nov):** la fuente legacy es **la versión publicada en producción**, congelada en `planning/03_legacy/traveler-serbaros-com-2026-11-25.html` (solo lectura) con SHA-256 `5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001`. Motivo: los datos y backups que tienen los usuarios los generó esta versión. `serbaros-traveling-diseno/index.html` (`d6e2e52b…acb4`) queda como referencia de diseño. Hay que actualizar el hash en `AGENTS.md` (el del Starter Kit trae el antiguo), en el backlog (TV1-001), en el inventario y en el ADR-001/002. Si producción cambia antes de S00, se vuelve a capturar y se repite este paso. |
| D1b | La fuente elegida **no** contiene tokens `--z-*` ni referencias a Zard: es el diseño TailAdmin. Sí registra Custom Elements nativos (`registerTravelerTailAdminV33Components`) y usa las 4 claves LocalStorage documentadas. No tiene service worker. | El hallazgo "Custom Elements ≠ Angular" sigue siendo válido. Los textos sobre tokens `--z-*` no aplican. La identidad visual sale de esta fuente + el Manual de marca, y Zard UI se integra igualmente por CLI en S01. |
| D1c | **Producción frente a `index.html` (comportamiento observado el 24/25-nov):** (1) si se llena LocalStorage, borra **sin avisar** las portadas de más de 500 KB y reintenta el guardado; (2) comprime las portadas a 1280×800 en JPEG 0,8 al subir e importar; (3) exporta en un **formato unificado**: `trips` (v4) + `selectedCountries/pinnedCities/budgetTier/budgetCurrency/tripMeta` del viaje activo, con nombre `serbaros-tracker-<slug>-<fecha>.json`; (4) importar varios viajes **reemplaza todos** sin pedir backup previo (solo confirma si ya había viajes); (5) importar un solo viaje **sobrescribe por coincidencia de título** o, si no coincide, lo añade al principio; (6) al editar se conservan los `origins`; (7) los JSON no reconocidos dan error; (8) Netlify inyecta `/.netlify/scripts/hud`. Además, `manifest.json` da **404**, no hay service worker y las dependencias vienen de CDN: Font Awesome 6.4, `d3@7` y `topojson-client@3` sin fijar. | Registrar (3) como **formato de datos real** que el migrador de S03 debe leer. Registrar (1), (4) y (5) como **"observado en producción, contrario a ADR-005"**: **no** se replican en Angular, y en S03 se cubren con backup previo, confirmación y vista previa. El script HUD de Netlify **no** forma parte de la fuente funcional y se ignora en el inventario. |
| D2 | Estructura de carpetas: el paquete ZardUI propone `features/dashboard, trip-workspace, planner…` + `data-access/`; el Hexagonal propone `features/<contexto>/{domain,application,infrastructure,presentation}`. | **Prevalece Hexagonal** (§3.3). `data-access/` desaparece: los adaptadores viven en `infrastructure/` de cada feature. |
| D3 | El Starter Kit solo incluye 3 skills (arquitectura); el Kit V1–V3 incluye 18 skills técnicas. | Instalar **ambos** (§2.2). El Starter Kit no las reemplaza. |
| D4 | El README del Starter Kit menciona "Prompt 01 — Inspección inicial del repositorio" pero el texto del prompt no está en ningún documento. | Usar el Prompt 01 redactado en §2.5. |
| D5 | El Plan de Tracker enlaza "Angular CLI → vite.dev" y "@angular/pwa → vite-pwa-org". Son enlaces incorrectos. | Usar https://angular.dev/tools/cli y https://angular.dev/ecosystem/service-workers. |

---

## 1. Decisiones vigentes (resumen ejecutivo)

- **Producto único:** Traveler by Serbaros. Las capacidades históricas de Tracker viven en **Planner**.
- **Arquitectura obligatoria:** **Hexagonal (Ports & Adapters) desde V1 + DDD ligero selectivo + feature-first + local-first.**
- **Prohibido por defecto** (requiere necesidad demostrada + ADR): Event Sourcing, CQRS completo, CRDT, microservicios, NgRx, agregados artificiales.
- **La fuente legacy (producción traveler.serbaros.com, v33 TailAdmin + parches) NO es Angular ni Zard:** registra Custom Elements nativos con `customElements.define` (`registerTravelerTailAdminV33Components`) y no lleva tokens Zard. Se reconstruye con componentes standalone de Angular + Zard UI real instalado por CLI.

### 1.1 Stack por versión

| Versión | Stack | Regla arquitectónica | Sprints |
|---|---|---|---|
| **V1 · Local-First Web/PWA** | **Angular 22** (D-09; Zard soporta 20+, pero `@ng-icons` 36.x exige 22) + TypeScript strict + Zard UI real + Tailwind CSS v4 + Signals/RxJS + Dexie/IndexedDB + D3/TopoJSON + Playwright. Iconos `@ng-icons/core` + `@ng-icons/lucide` (vía CLI Zard; sin Font Awesome CDN). | Hexagonal real, DDD ligero, **sin backend**. | S00–S07 |
| **V2 · Backend y colaboración** | NestJS modular (monolito) + REST/OpenAPI + PostgreSQL + Prisma + OIDC/OAuth 2.0 + S3 compatible + Docker + GitHub Actions. Redis/BullMQ solo si se mide la necesidad. | Módulos alineados a contextos; revalidar invariantes en servidor. | S08–S10, S12 |
| **V2.x · Sync** | Outbox/inbox, change journal, cursor, idempotencia, versiones, tombstones, conflictos por agregado. | Sync como adaptador/capa de aplicación; IndexedDB sigue siendo local-first. | S11 |
| **V3 · Móvil** | Angular + Capacitor (Android/iOS), plugins nativos, almacenamiento seguro. | Solo se añaden adaptadores; no duplicar dominio; UX móvil adaptada. Web/PWA sigue siendo cliente de primera clase. | S13–S16 |

---

## 2. Paso a paso de arranque del proyecto (antes de Sprint 0)

### Paso 1 — Crear el repositorio

1. Crear repo Git `serbaros-traveler` (único repo). Rama `main` protegida; trabajo por rama/tarea y PR.
2. Crear `legacy/` y copiar `planning\03_legacy\traveler-serbaros-com-2026-11-25.html` como `legacy/index.html` **en solo lectura** (fuente elegida: producción, ver D1). Copiar también `headers-2026-11-25.txt` como `legacy/PROVENANCE-headers.txt`, porque registra la fecha y el ETag de la captura. Opcional: `serbaros-traveling-diseno/index.html` como `legacy/reference/index-diseno.html`.
3. Verificar hash:

```powershell
Get-FileHash .\legacy\index.html -Algorithm SHA256
```

Debe dar `5279957D444F335B423BAEF5505614F165C748113024BBB80C02FAF40B228001`.

Para comprobar si producción cambió desde la captura:

```powershell
(Invoke-WebRequest https://traveler.serbaros.com/ -UseBasicParsing).Headers.ETag
```

Debe seguir siendo `"861caa296d422db38d78d847db326815-ssl"`. Si cambió, volver a capturar y actualizar el hash.

4. Editar `AGENTS.md`: cambiar la línea *Fuente funcional legacy* a `legacy/index.html` (captura de producción traveler.serbaros.com del 25-nov-2026) con el nuevo SHA-256.

### Paso 2 — Instalar el kit de agentes y skills

1. Descomprimir `Traveler_Claude_Code_Starter_Kit.zip` en la raíz del repo, conservando las carpetas. Instala `AGENTS.md`, `.agents/skills/` (3 skills de arquitectura) y `.claude/agents/` (5 subagentes).
2. Copiar además desde `Traveler_Kit_Agentes_Skills_V1_V3.zip` **solo** la carpeta `.agents/skills/`. *(Actualización del 25-nov: en el repo, las 21 skills se movieron a `.claude/skills/`, que es donde Claude Code las descubre. Además, `CLAUDE.md` importa `AGENTS.md`.)* **No** sobrescribir `AGENTS.md`: el del Starter Kit es el vigente.

**Skills resultantes (21):**

| Grupo | Skills |
|---|---|
| Arquitectura (Starter Kit) | `hexagonal-architecture`, `ddd-light-modeling`, `architecture-boundaries-testing` |
| Análisis y diseño | `legacy-code-analysis`, `software-architecture`, `code-review`, `test-driven-development`, `performance-optimization` |
| Front V1 | `angular-typescript-development`, `zard-ui-angular`, `tailwind-design-system`, `frontend-ui-engineering`, `d3-angular-integration`, `indexeddb-dexie`, `angular-pwa-offline-first`, `angular-testing-playwright` |
| V2 / V2.x | `nestjs-backend-architecture`, `postgres-prisma-data-modeling`, `offline-sync-engine` |
| V3 | `capacitor-angular-mobile`, `mobile-release-operations` |

**Subagentes (`.claude/agents/`):**

| Agente | Herramientas | Misión | Entregable |
|---|---|---|---|
| `repository-auditor` | Read, Grep, Glob, Bash | Auditoría de solo lectura del repo, Git, tooling. **Se usa primero.** | `docs/analysis/00-repository-assessment.md` |
| `functional-analyst` | Read, Grep, Glob | Inventario funcional de la v33 (pantallas, flujos, reglas). | `docs/analysis/01-functional-inventory.md` |
| `technical-analyst` | Read, Grep, Glob, Bash | Auditoría técnica: JS/CSS, LocalStorage, librerías, mapa, export, PWA. | `docs/analysis/02-technical-inventory.md` |
| `solution-architect` | Read, Grep, Glob | Arquitectura Hexagonal + DDD ligero, ADRs. | `docs/architecture/*.md` + `docs/architecture/decisions/ADR-NNN-*.md` |
| `qa-engineer` | Read, Grep, Glob, Bash | Criterios, cobertura, evidencia, go/no-go. | `docs/reports/<sprint>/` |
| `second-reviewer` | Read, Grep, Glob, Bash | Validación independiente de sprint y segunda opinión de mejoras. | `docs/second-reviews/<sprint>/` (borrador previo en `planning/borradores/`) |

Todos los subagentes marcan hallazgos como `verified` / `inferred` / `requires validation` y **no exponen PII**.

### Paso 3 — Copiar la documentación normativa al repo

Crear `docs/` con:

```text
docs/
├── roadmap/        Traveler_Roadmap_Arquitectura_Hexagonal_DDD_Ligero_V1_V3.docx
├── migration/      Traveler_Inventario_y_Plan_Migracion_Hexagonal_V1_V3.docx
├── backlog/        Traveler_Backlog_V1_V3_Hexagonal_DDD_Ligero.xlsx
├── sprints/        Manual paso a paso + guias_sprint/S00…S16
├── brand/          Manual de marca + traveler-by-serbaros-marca/
├── analysis/       (salida de agentes 00/01/02)
├── architecture/   (overview, hexagonal, domain-model, decisions/ADR-NNN)
├── functional-specification/   (matriz de paridad)
├── testing/        (estrategia, evidencias)
├── reports/<sprint>/
└── agent-work/     (asignaciones, prompts, bloqueos)
```

**Orden de lectura obligatorio:** Roadmap → Inventario → `AGENTS.md` → Backlog → Manual de sprints → Guía del sprint en curso.

### Paso 4 — Preparar el entorno local

Node LTS compatible con la versión de Angular elegida, gestor de paquetes único (lockfile fijado), Angular CLI, Git, Playwright y navegadores. **No inicializar Angular todavía:** eso ocurre en S01.

### Paso 5 — Ejecutar el Prompt 01 (inspección inicial)

> **Prompt 01 — Inspección inicial del repositorio Traveler.** Usa el subagente `repository-auditor`. Lee `AGENTS.md`. En modo solo lectura, inspecciona la estructura, el estado de Git, los manifests, la presencia y el hash de `legacy/traveler-zardui-v33.html`, la documentación, el tooling y los archivos sensibles o duplicados. Distingue hechos verificados, hipótesis y preguntas. No edites, instales, formatees ni crees archivos. Al terminar, pide autorización para escribir `docs/analysis/00-repository-assessment.md`. **No inicializes Angular ni modifiques `index.html`/legacy** hasta que el informe esté revisado y aprobado.

Tras aprobarlo, ejecutar **Prompt 02** (`functional-analyst`) y **Prompt 03** (`technical-analyst`), que se pueden lanzar en paralelo porque son de solo lectura. Después, **Prompt 04** (`solution-architect`). Estos cuatro informes alimentan el Sprint 0.

---

## 3. Reglas transversales (aplican a todos los sprints)

### 3.1 Capas y dependencias (Hexagonal)

| Capa | Contiene | No puede importar |
|---|---|---|
| `domain` | Entidades, value objects, invariantes y servicios de dominio justificados. TypeScript puro. | Angular, RxJS, DOM, Zard, Dexie, fetch/HTTP, SDKs, infraestructura |
| `application` | Casos de uso (puertos de entrada) y contratos de salida (puertos). | infrastructure, presentation |
| `infrastructure` | Adaptadores: Dexie, HTTP, Nominatim, archivos, reloj, IDs, Capacitor, Prisma, S3 | — (implementa puertos) |
| `presentation` | Componentes Angular, rutas, formularios, view models. Invoca casos de uso. | Adaptadores de persistencia; **nunca** LocalStorage/IndexedDB directo ni reglas de negocio |

Las dependencias apuntan **hacia el núcleo**. La composición DI conecta puertos y adaptadores, sin service locator ni ciclos.

### 3.2 DDD ligero

- Bounded Contexts = límites de lenguaje y responsabilidad (**no** 1:1 obligatorio con módulos).
- **Entidad**: hay identidad o ciclo de vida. **Value Object**: valor validado (Money, Currency, DateRange, IDs).
- **Agregado**: solo si una invariante exige consistencia transaccional.
- Domain Events y Domain Services solo cuando resuelven un problema concreto.

**Contextos candidatos (validar en S00):** Trip Management · Planning · Booking · Agenda & Experiences · Finance · Identity & Profile · Reporting (puede ser una proyección) · Notifications (política + gateway).

### 3.3 Estructura de código objetivo

El frontend vive en `app/` y el backend V2 en `api/` (ADR-022). Lo que sigue es `app/src/app/`.

```text
src/app/
  core/                # composición, configuración, errores, logging sin PII, guards
  shared/ui/           # composiciones de marca sobre Zard (no duplicar Zard)
  features/
    trips/      {domain, application, infrastructure, presentation}
    planning/   {domain, application, infrastructure, presentation}
    bookings/   …
    agenda/     …
    finance/    …
    profile/    …
    reporting/  …
    notifications/ …
  app.routes.ts
```

### 3.4 Puertos y adaptadores

| Tipo | Ejemplos |
|---|---|
| Puertos de entrada | CreateTrip, UpdateTrip, AddRouteStop, ApproveBooking, RegisterExpense, SettleTrip |
| Puertos de salida | TripRepository, BookingRepository, Clock, IdGenerator, Geocoder, FileStorage. *(Corregido el 25-nov: no hay `ExpenseRepository`, porque reserva y gasto son la misma partida (C3), ni `NotificationGateway` en V1 (C6). Ver `docs/architecture/`.)* |
| Adaptadores V1 | Angular presentation, repositorios Dexie, File APIs del navegador, cliente Nominatim, renderer D3 |
| Adaptadores V2 | Controladores NestJS, proveedor OIDC, repositorios Prisma, almacenamiento S3, jobs asíncronos |
| Adaptadores V3 | Capacitor secure storage, cámara, filesystem, share, deep links, push |

### 3.5 Verificación arquitectónica obligatoria (checklist de cierre de **cada** sprint)

- [ ] Domain no importa Angular, Zard, DOM, Dexie, HTTP ni SDKs nativos.
- [ ] Presentation no accede a IndexedDB/LocalStorage ni contiene reglas de negocio.
- [ ] Application coordina casos de uso y depende de puertos; infrastructure implementa adaptadores.
- [ ] Límites de contexto documentados; no hay shared-kernel genérico.
- [ ] Hay tests unitarios de dominio/casos de uso (sin TestBed ni IndexedDB) y tests de contrato de adaptadores.
- [ ] CI con tests de arquitectura/import boundaries en verde (sin ciclos).

### 3.6 Calidad

Unit puros (domain/application) · contrato/integración (adaptadores, IndexedDB real en test) · TestBed/component (Angular) · E2E Playwright · NestJS unit/integration/API + autorización horizontal/vertical · dispositivos físicos en V3.
**CI mínimo:** build, lint, typecheck, unit, architecture boundaries, E2E smoke.
**Nunca** se afirma que un build o un test pasó sin haberlo ejecutado y registrado la evidencia.

### 3.7 Datos, privacidad y migración

| Clave LocalStorage legacy | Tratamiento |
|---|---|
| `serbaros_tracker_multitrip_v4` | Fuente multi-viaje primaria → fixtures anonimizados, backup, migración idempotente a IndexedDB |
| `geotracker_saved_map_v3` / `_v2` | Analizar la relación con v4, evitar duplicados y conservarlas hasta verificar |
| `serbaros_traveler_theme_v1` | Mantener obsidian/daylight y aplicarlo antes del primer render |
| `serbaros_traveler_profile_v1` | Perfil mínimo: solo id, nombre, fecha de alta y notificaciones vistas. *(Corregido el 25-nov (C1): la PII, es decir documento, fecha de nacimiento, teléfono y correo, está en los integrantes del viaje, `tripMeta.travelers[]`, dentro de la clave v4. Hay que minimizarla y protegerla en exportaciones y logs.)* |

**Reglas de negocio críticas:**

- Monedas EUR/USD/COP, con precisión y redondeos validados y sin cotización en tiempo real.
- **Máximo 3 rutas alternativas** por viaje. La **ruta de agenda** (`agendaRouteId`) gobierna Reservas, Agenda y Balance. La **ruta en edición** (`activeRouteId`) es la del Planner (C2).
- Fechas: distinguir la fecha local del instante UTC.
- Recibos y fotos: tipo MIME, tamaño, compresión, retención y backup.
- Import/export JSON versionado con validación, preview, confirmación, backup previo y round-trip probado.
- **Nunca last-write-wins** en gastos, aportes o liquidaciones.

### 3.8 Trabajo con agentes

**Roles** (heredados del plan de Tracker y adaptados): Coordinador/Tech Lead · Analista legacy · Arquitecto · Desarrollador Angular · Especialista D3/mapas · Especialista PWA/datos · QA/automatización · Revisor de código/seguridad (nunca revisa su propio cambio). Se trabaja con un coordinador y de 4 a 6 especialistas por fase. El humano mantiene la autoridad sobre alcance, aceptación, merge y release.

**Reglas:**

- Un dueño por archivo; nunca hay dos agentes editando lo mismo.
- Se paraleliza el análisis, la documentación, los tests y los módulos independientes. Se serializan los cambios de arquitectura, modelos compartidos y persistencia.
- Leer la skill asignada y los ADR antes de tocar la arquitectura.
- No inventar comportamiento: registrar la pregunta.
- **No hacer push, merge, release, publicación ni cambios destructivos sin aprobación humana.**

**Plantilla de tarea para un agente:**

```text
ID / título:
Objetivo verificable:
Contexto y referencias:
Alcance incluido:
Fuera de alcance:
Archivos/carpetas que puede modificar:
Archivos/contratos que NO puede modificar:
Interfaces y dependencias:
Criterios de aceptación:
Pruebas obligatorias:
Riesgos / supuestos:
Entrega: resumen, archivos, comandos, pruebas ejecutadas (con evidencia), decisiones y pendientes.
```

**Ciclo de sprint:** Planificar (3–7 tareas) → Acordar contratos → Construir (rama por tarea + skill) → Probar → Revisar (otro agente) → Integrar (CI verde + criterios) → Demostrar contra la v33 (matriz de paridad) → Actualizar backlog, ADR y docs.

**Prompt del coordinador (plantilla para cada sprint SXX):**

> Actúa como Tech Lead y coordinador de **{Sprint}** de Traveler. Lee AGENTS.md, las skills pertinentes, roadmap, ADR, inventario y backlog. Ejecuta solo **{SXX} ({FX})**; historias: **{IDs}**. Objetivo: **{objetivo}**. Respeta la arquitectura Hexagonal obligatoria y el DDD ligero selectivo. Domain/application no dependen de Angular, Zard, Dexie, HTTP ni plugins. No inventes reglas, contratos ni versiones: inspecciona el repositorio y registra decisiones. Asigna un dueño por archivo y evita ediciones concurrentes. Entrega el estado por TV-ID/TVA-ID, los archivos, los comandos, los resultados reales de build/tests/CI, los riesgos, las decisiones pendientes y la recomendación del siguiente sprint. No hagas merge, push, publicación ni cambios destructivos sin autorización humana.

---

## 4. Plan de sprints

**Backlog:** 69 historias (TV1-001…040, TV2-001…019, TV3-001…010) + 6 tareas arquitectónicas (TVA-001…006) = **75 ítems**. Las duraciones son orientativas y se recalibran tras S00.

| Sprint | Fase | Versión | Nombre | Duración | Ítems |
|---|---|---|---|---|---|
| S00 | F0 | V1 | Descubrimiento, gobierno y diseño arquitectónico | 3–5 días | TV1-001…008, TVA-001…003 |
| S01 | F1 | V1 | Fundaciones Angular, Zard UI y arquitectura ejecutable | 3–5 días | TV1-009…014, TVA-004, TVA-005 |
| S02 | F2 | V1 | Shell, onboarding y experiencia global | 1–2 sem | TV1-015…019 |
| S03 | F3 | V1 | Dominio de viajes y persistencia local segura | 1–2 sem | TV1-020…024, TVA-006 |
| S04 | F4 | V1 | Planner, geografía y rutas | 2 sem | TV1-025…030 |
| S05 | F5 | V1 | Reservas y agenda | 1–2 sem | TV1-031…034 |
| S06 | F6 | V1 | Finanzas, liquidaciones e informes | 2 sem | TV1-035…037 |
| S07 | F7 | V1 | PWA, calidad integrada y release V1 | 1–2 sem | TV1-038…040 |
| — | | | **Puerta V1 → V2** | | |
| S08 | F8 | V2 | Descubrimiento y contratos del backend | 1–2 sem | TV2-001…003 |
| S09 | F9 | V2 | Fundación NestJS, PostgreSQL y DevOps | 1–2 sem | TV2-004…006 |
| S10 | F10 | V2 | Identidad, autorización y API de negocio | 2 sem | TV2-007…011 |
| — | | | **Puerta V2 → V2.x** | | |
| S11 | F11 | V2.x | Sync Engine e integridad multi-dispositivo | 2–3 sem | TV2-012…015 |
| S12 | F12 | V2 | Archivos, procesos asíncronos y operación | 1–2 sem | TV2-016…019 |
| — | | | **Puerta V2.x → V3** | | |
| S13 | F13 | V3 | Descubrimiento y fundación móvil Capacitor | 2 sem | TV3-001…006 |
| S14 | F14 | V3 | Release Android | 1–2 sem | TV3-007 |
| S15 | F15 | V3 | Release iOS | 1–2 sem | TV3-008 |
| S16 | F16 | V3 | Push, calidad móvil y operación | 1–2 sem | TV3-009, TV3-010 |

**Reglas de inicio:** empezar por S00 sin saltar S00 ni S01. No empezar V2 antes de aceptar V1. No iniciar Sync sin API, identidad, permisos y versionado. No hacer releases móviles sin el spike Capacitor y la validación en dispositivos.

---

## 5. Guía detallada por sprint

> Cada sprint cierra con el **checklist §3.5** y con el **prompt de coordinador §3.8**.
> Formato de historia: `ID · Prioridad · Estimación (días) · Dependencias — Criterio de aceptación`.

### S00 — Descubrimiento, gobierno y diseño arquitectónico (V1 · F0)

**Objetivo:** cerrar el descubrimiento de la v33, preservar los datos y aprobar las fronteras Hexagonales y el DDD ligero **antes de programar**.
**Prerrequisitos:** acceso a la v33 y al repo; Product Owner disponible. Informes 00/01/02 de los subagentes (§2.5).
**Participantes:** PO + Tech Lead, analista legacy, arquitecto Angular/Zard, especialista de datos, QA, DevOps.

**Historias:**

- `TV1-001 · P0 · 0.5 · —` — Versionar la v33 inmutable: archivo y SHA-256 registrados.
- `TV1-002 · P0 · 2 · TV1-001` — Inventario de pantallas, templates, Custom Elements y eventos (observado/inferido/pendiente).
- `TV1-003 · P0 · 2 · TV1-001` — Claves LocalStorage y formatos JSON: fixtures anonimizados v4/v3/v2 + theme/profile.
- `TV1-004 · P0 · 3 · TV1-002` — Reglas de presupuesto, grupos, reservas y balance: casos de referencia aprobados por producto.
- `TV1-005 · P0 · 1 · TV1-002` — Matriz feature → componentes Zard; API y versiones verificadas.
- `TV1-006 · P1 · 1 · TV1-001` — Auditoría de D3, TopoJSON, world-atlas, Nominatim, fuentes y exportadores (licencias y atribución).
- `TV1-007 · P1 · 0.5 · TV1-001` — Verificar manifest, service worker y offline real.
- `TV1-008 · P0 · 1 · TV1-001` — Repo, AGENTS.md, skills y CI base.
- `TVA-001 · P0 · 1 · TV1-002, TV1-004` — Glosario ubicuo, bounded contexts y context map.
- `TVA-002 · P0 · 1 · TVA-001, TV1-004` — Invariantes, agregados y VOs candidatos (solo si hay invariante).
- `TVA-003 · P0 · 1 · TVA-001, TVA-002` — Puertos, adaptadores y reglas de dependencia + ADR.

**Paso a paso:**

1. Confirmar el repo, la rama principal y un estado Git limpio.
2. Confirmar que `legacy/index.html` es la captura de producción, con SHA-256 `5279957d…8001`, y que el ETag no cambió. Registrar la procedencia (D1) y cargar en el inventario los comportamientos de D1c.
3. Inventariar pantallas, templates, Custom Elements, eventos, estados, flujos, formularios y modales. Etiquetar cada hallazgo.
4. Documentar que los Custom Elements TailAdmin no son Angular. Mapear el diseño TailAdmin a componentes Zard equivalentes (la fuente no trae tokens Zard).
5. Construir la matriz Zard. Shell: Sidebar, Navigation Menu, Breadcrumb, Tabs, Sheet. Formularios: Field, Input, Textarea, Select, Combobox, Date Picker, Checkbox, Switch. Feedback: Sonner, Alert, Dialog, Alert Dialog, Progress, Spinner. Datos: Card, Badge, Data Table, Chart, Skeleton, Empty. Agenda: Calendar, Popover. Seleccionar solo lo que se use.
6. Validar versiones en https://zardui.com/docs/version-support, además de Node y el gestor de paquetes. *(Hecho en S00: informe 03 y D-09 → Angular 22.)*
7. Documentar LocalStorage v4, los mapas v3/v2, el tema y el perfil. Crear fixtures anonimizados y backups de prueba **exportados desde producción** (formato unificado de D1c), además de backups antiguos v3 y v4 si existen.
8. Aprobar ejemplos de negocio: rutas, viajeros, reservas, pagos parciales, monedas, fondo común, subgrupos y liquidaciones.
9. Auditar D3, TopoJSON, world-atlas, Nominatim, exportadores, licencias, CDN y atribución.
10. Verificar el manifest, el service worker y la caché. Un `link rel=manifest` **no** demuestra que sea una PWA.
11. Definir el lenguaje ubicuo, el glosario y el context map, y validarlos con producto.
12. Identificar agregados solo donde haya invariantes y listar entidades/VOs y reglas financieras.
13. Definir los puertos de entrada y salida y dibujar los adaptadores actuales y futuros.
14. Aprobar reglas de dependencias, ADRs (§6), riesgos, backlog, CI y gobierno de agentes.

**Entregables:** v33 congelada + hash · inventario + matriz de paridad · matriz HTML → Zard · fixtures y casos financieros aprobados · glosario, context map y mapa de agregados · diagrama Hexagonal + catálogo de puertos/adaptadores + reglas de dependencia · ADRs, AGENTS.md y backlog priorizado.
**Fuera de alcance:** componentes Angular funcionales, migración de datos, NestJS, sync y Capacitor.
**DoD:** sin PII en fixtures ni logs; legacy intacta; cada contexto tiene responsabilidad y lenguaje; dependencias aprobadas; riesgos con responsable; S01 listo.

### S01 — Fundaciones Angular, Zard UI y arquitectura ejecutable (V1 · F1)

**Objetivo:** un esqueleto Angular ejecutable con límites hexagonales reales, sin migrar features.
**Prerrequisitos:** S00 aprobado; ADR de stack y contextos revisados.

**Historias:**

- `TV1-009 · P0 · 1 · TV1-008` — Scaffold Angular CLI + TS strict; build y lockfile; versión soportada por Zard.
- `TV1-010 · P0 · 0.5 · TV1-009` — `zard-cli init`: components.json, provideZard, aliases, tokens y Tailwind v4.
- `TV1-011 · P0 · 1 · TV1-010, TV1-005` — Set mínimo Zard (solo lo usado): `button sidebar dropdown tabs` (informe 03 §5); el build pasa.
- `TV1-012 · P0 · 1 · TV1-009` — Router lazy, DI, Signals/RxJS, feature-first; dominio independiente; sin ciclos.
- `TV1-013 · P1 · 1 · TV1-010` — Tokens de marca + obsidian/daylight; contraste revisado; sin overrides masivos.
- `TV1-014 · P0 · 1 · TV1-009, TV1-010` — Build, lint, typecheck, unit y Playwright smoke en CI.
- `TVA-004 · P0 · 1 · TV1-012, TVA-003` — CI falla ante imports prohibidos o ciclos.
- `TVA-005 · P0 · 1 · TV1-012, TVA-003` — Plantilla de feature hexagonal con un adaptador sustituible probado.

**Paso a paso:**

1. Verificar el cierre de S00 y crear la rama `sprint-01`.
2. Fijar las versiones compatibles de Angular, Node, TypeScript, Zard y Tailwind, y registrarlas en un ADR y en el lockfile.
3. Crear la app con Angular CLI (TypeScript strict, standalone, estructura de pruebas).
4. Inicializar Zard UI y **revisar el diff** antes de aceptarlo:

   ```powershell
   npx zard-cli@1.13.1 init
   ```

   Elegir *Angular Application*, el color base y los aliases acordados. Verificar `components.json`, `provideZard()` en `app.config.ts`, el stylesheet con tokens, PostCSS/Tailwind v4 y los paths de TypeScript.
5. Instalar componentes de forma selectiva, ajustando la lista a la matriz aprobada:

   ```powershell
   npx zard-cli@1.13.1 add button sidebar dropdown tabs
   ```

6. Configurar el Router lazy, la DI, Signals para el estado de UI y RxJS para IO.
7. Crear la estructura feature-first (§3.3) con las 4 capas y un shared-kernel mínimo.
8. Definir los tipos base (IDs, Result/Error si se adopta, Clock, IdGenerator) sin abstraer antes de tiempo.
9. Crear los puertos de salida como interfaces. Las implementaciones van solo en `infrastructure`.
10. Configurar tokens Traveler (`--tr-ink`, `--tr-acc`, `--tr-gold`, `--tr-bg`, `--tr-muted`), temas obsidian/daylight sin flash mediante un `ThemePort` propio que lee y migra `serbaros_traveler_theme_v1` (D-11; **no** instalar `dark-mode` de Zard), accesibilidad y un shell responsive con navegación placeholder (dashboard, profile, notifications, trip-workspace, planner, bookings, agenda, balance, reports).
11. Configurar lint, typecheck, unit/component, Playwright smoke y una CI reproducible.
12. Añadir tests de arquitectura/import boundaries.
13. Documentar versiones, comandos, decisiones y capturas, y abrir el PR para revisión humana.

**Entregables:** Angular compilando + lockfile · Zard real + componentes mínimos · estructura y reglas de dependencia · puertos base y DI · shell responsive con temas · CI + tests de arquitectura.
**Fuera de alcance:** mapa, LocalStorage, reservas, agenda, balance y backend. No usar NgRx ni microfrontends. No copiar los Custom Elements. No instalar todo el catálogo Zard. No sustituir D3 por Zard Map/MapLibre.
**DoD:** build, lint, typecheck, tests y Playwright en verde; dominio TypeScript puro; sin ciclos; dependencias comprobadas por tests; temas sin flash; PR aprobado.

### S02 — Shell, onboarding y experiencia global (V1 · F2)

**Objetivo:** el marco de navegación y las vistas globales.
**Prerrequisitos:** shell, router, DI, Zard, CI y tests de arquitectura operativos.

**Historias:**

- `TV1-015 · P0 · 2` — Shell, header, sidebar y navegación móvil con Zard; responsive, teclado y focus.
- `TV1-016 · P1 · 1` — Onboarding y bienvenida; CTA y transición al dashboard.
- `TV1-017 · P0 · 2` — Dashboard: recientes, lista y tabs; crear/abrir/editar; estados vacío, carga y error.
- `TV1-018 · P1 · 1` — Perfil local + tema (persistido y aplicado antes del primer render), detrás de casos de uso.
- `TV1-019 · P1 · 2` — Notificaciones: badge, leído/no leído y deep link interno.

**Pasos:** construir el shell (header, sidebar, nav móvil, breadcrumbs) → onboarding → dashboard → perfil y tema vía puertos (sin LocalStorage en componentes) → notificaciones → tests de interacción, teclado, focus, responsive y rutas → verificar que la presentación solo invoca casos de uso.
**Fuera de alcance:** Planner/mapa, persistencia definitiva y lógica financiera.
**DoD:** flujos globales completos; UI desacoplada; responsive y accesible.

### S03 — Dominio de viajes y persistencia local segura (V1 · F3)

**Objetivo:** el modelo de viaje y la migración segura LocalStorage → IndexedDB por puertos y adaptadores.
**Prerrequisitos:** contextos, contratos y fixtures aprobados.

**Historias:**

- `TV1-020 · P0 · 2` — Trip, Route, Stop, Traveler, Group, Origin y CountrySelection, contrastados con los fixtures.
- `TV1-021 · P0 · 2` — Repositorios + schema Dexie; CRUD, transacciones y versionado probados.
- `TV1-022 · P0 · 3` — Migrar v4 y v3/v2 sin pérdida: idempotente, round-trip, backup y origen intacto.
- `TV1-023 · P1 · 1` — Migrar theme v1 y profile v1 minimizando la PII.
- `TV1-024 · P0 · 1` — Import/export JSON versionado: validación, confirmación, backup y round-trip.
- `TVA-006 · P1 · 1` — Convenciones sincronizables (IDs, timestamps, versiones) **sin** implementar sync.

**Pasos:**

1. Refinar el modelo con el lenguaje ubicuo.
2. Fijar los límites de los agregados por invariantes.
3. Crear los VOs (TripId, DateRange, Currency, Money si aplica).
4. Implementar los casos de uso y los contratos de repositorio.
5. Diseñar el schema Dexie, los índices y las transacciones como adaptador.
6. Construir un migrador idempotente con backup previo. Debe aceptar el **export unificado de producción** (`trips` + campos v3 del viaje activo, D1c), además de v4 y v3 antiguos. Al importar debe mostrar vista previa, pedir confirmación y no sobrescribir por título sin preguntar (corrige el comportamiento de producción).
7. Probar con fixtures: migración repetida, datos parciales y round-trip.
8. Añadir metadata sync-ready solo si no altera la semántica local.

**Fuera de alcance:** API, login y Sync. **No borrar claves legacy** sin evidencia y aprobación.
**DoD:** migración repetible sin pérdida; backup restaurable; los componentes no conocen Dexie.

### S04 — Planner, geografía y rutas (V1 · F4)

**Objetivo:** migrar Planner y el mapa con paridad funcional con la v33.
**Prerrequisitos:** Trip, Route y Traveler + repositorios locales; datos de mapa auditados.

**Historias:**

- `TV1-025` — D3/TopoJSON en un componente Angular con lifecycle y teardown correctos.
- `TV1-026` — Proyecciones, zoom, globo y gestos táctiles.
- `TV1-027` — Países por categoría/color, ciudades y pins.
- `TV1-028` — Hasta 3 rutas alternativas, paradas, conexiones, transporte, ruta en edición y ruta de agenda.
- `TV1-029` — Orígenes, grupos y presencia de viajeros por ruta.
- `TV1-030` — Presupuesto estimado EUR/USD/COP que coincide con los fixtures.

**Pasos:** D3 controla un subárbol SVG aislado; Angular controla el host y limpia listeners, observers y transiciones (DestroyRef) → TopoJSON/world-atlas con licencias verificadas → proyecciones y gestos con fallback ante fallos de recursos → países, ciudades y pins vía casos de uso → rutas, ruta en edición y ruta de agenda → grupos y orígenes → Nominatim como **puerto de salida** (rate limit, atribución, cache, fallback) → presupuesto → pruebas de paridad visual y funcional y de rendimiento.
**Fuera de alcance:** cambiar el motor de mapas (D3 en V1, D-10) sin nuevo ADR; más de 3 rutas; llamar a Nominatim desde el dominio.
**DoD:** el mapa se desmonta limpio; rutas y selección consistentes; presupuesto igual a los fixtures; atribución visible.
**Marca:** marcadores origen/destino/parada y leyenda en `traveler-by-serbaros-marca/ui/mapa/`.

### S05 — Reservas y agenda (V1 · F5)

**Objetivo:** reservas, aprobaciones y agenda ligadas a la ruta de agenda.

**Historias:**

- `TV1-031` — Aprobación, estados por área y checklist.
- `TV1-032` — Alojamiento, transporte y actividades, con costes por destino/tramo/persona.
- `TV1-033` — Calendario día/semana/mes, entradas y valoraciones (candidatos: Zard Calendar y Date Picker).
- `TV1-034` — Fotos, compresión y lightbox, con límites y manejo de fallos.

**Pasos:** modelar estados y transiciones → casos de uso aprobar/rechazar/checklist → reservas con costes → la ruta de agenda gobierna las vistas → agenda → fechas y zonas horarias explícitas → fotos vía el puerto FileStorage → tests de transiciones, fechas límite, ruta alternativa, offline y accesibilidad.
**Fuera de alcance:** S3 y push.
**DoD:** estados válidos; costes reconciliados; agenda coherente con la ruta de agenda; errores de fotos recuperables.

### S06 — Finanzas, liquidaciones e informes (V1 · F6)

**Objetivo:** el dominio financiero y los informes, con exactitud y trazabilidad.

**Historias:**

- `TV1-035` — Gastos, pagos y liquidación simplificada/uno a uno que cuadra con los casos de referencia.
- `TV1-036` — Fondo común, aportes y subgrupos.
- `TV1-037` — Exportación Word/PDF/HTML y PNG del mapa.

**Pasos:**

1. Modelar Money, Currency, Expense, Contribution y Settlement con precisión decimal.
2. Implementar gastos, pagos y pagos parciales.
3. Implementar el fondo común y los subgrupos.
4. Separar comandos y consultas donde ayude, sin imponer CQRS.
5. Escribir tests con casos aprobados, redondeos y casos límite.
6. Implementar los exportadores, verificando fuentes, tablas y paginación.
7. Revisar la privacidad de recibos y metadatos.

**Fuera de alcance:** contabilidad general y Event Sourcing. No cambiar resultados esperados sin aprobación de producto.
**DoD:** saldos iguales a los fixtures; operaciones auditables; exportaciones legibles; PII minimizada.

### S07 — PWA, calidad integrada y release V1 (V1 · F7)

**Objetivo:** paridad prioritaria, offline, calidad y publicación de V1.

**Historias:**

- `TV1-038` — Manifest, service worker y offline; instalable y con actualización probada (preferir Angular Service Worker).
- `TV1-039` — E2E integrados, accesibilidad y responsive.
- `TV1-040` — Rendimiento, privacidad, restore y checklist de release con aprobación humana.

**Pasos:** estrategia de caché por recurso (sin cachear datos sensibles) → manifest y SW con fallback → matriz offline/online por feature → E2E (viaje, Planner, reservas, agenda, balance, backup/restore) → accesibilidad, seguridad cliente, rendimiento y recuperación → restore y migraciones en instalación limpia y en upgrade → release notes y versionado → UAT, congelar alcance y **tag V1**.
**DoD:** criterios críticos aprobados; restore probado; offline documentado; sin defectos críticos.

> ### 🚪 Puerta V1 → V2
> V1 aceptada · backup/restore probado · dominio y contratos documentados · seguridad y privacidad revisadas · fixtures financieros aprobados.

### S08 — Descubrimiento y contratos del backend (V2 · F8)

- `TV2-001` — Bounded contexts backend, modelo relacional, threat model y despliegue (no microservicios).
- `TV2-002` — REST + OpenAPI versionada con errores, paginación y filtros.
- `TV2-003` — ADR de proveedor OIDC/OAuth 2.0, sesiones, refresh/revocación y matriz de roles (sin auth criptográfica propia).

**Pasos:** revisar el lenguaje con lo aprendido en V1 → módulos NestJS y ownership → mapping agregados ↔ recursos → clasificación de datos, privacidad y retención → contratos → identidad → roles y membresías → despliegue, backup y auditoría → compatibilidad con el cliente V1.
**Fuera de alcance:** login y BD productiva.
**DoD:** contratos revisados; permisos claros; amenazas priorizadas; ADRs aprobados.

### S09 — Fundación NestJS, PostgreSQL y DevOps (V2 · F9)

- `TV2-004` — NestJS modular, configuración por entorno, health checks, logging sin PII y correlation IDs.
- `TV2-005` — PostgreSQL + Prisma con migraciones versionadas, constraints e índices; rollback y backup ensayados (**Prisma fuera del dominio**).
- `TV2-006` — Docker Compose, CI/CD y secretos protegidos.

**Fuera de alcance:** microservicios y Redis/BullMQ sin necesidad medida.
**DoD:** entorno reproducible; migraciones ensayadas; health y CI en verde; runbooks.

### S10 — Identidad, autorización y API de negocio (V2 · F10)

- `TV2-007` — Login OIDC, usuarios y perfil servidor.
- `TV2-008` — Membresías y permisos por viaje, con tests de acceso horizontal y vertical.
- `TV2-009` — API de viajes, viajeros, grupos y rutas.
- `TV2-010` — API de reservas, agenda, gastos y liquidaciones, con fixtures compartidos.
- `TV2-011` — `ApiTripRepository` + adaptadores HTTP; la UI no conoce HTTP; IndexedDB sigue activo.

**Fuera de alcance:** eliminar repositorios locales o forzar conectividad.
**DoD:** autorización por recurso testeada; OpenAPI al día; el cliente sigue operando localmente.

> ### 🚪 Puerta V2 → V2.x
> API segura · identidad y permisos · transacciones y versionado definidos · el cliente local opera sin red.

### S11 — Sync Engine e integridad multi-dispositivo (V2.x · F11)

- `TV2-012` — Change journal, outbox/inbox, cursor, tombstones y versionado.
- `TV2-013` — SyncCoordinator con push/pull, backoff, pausa/reanudación e idempotencia.
- `TV2-014` — Conflictos por agregado; política financiera estricta (**sin LWW**); UI de conflictos.
- `TV2-015` — Pruebas de red caída, duplicados, reordenamiento, reloj desfasado y 2 dispositivos.

**Operación sincronizable:** `operationId/idempotencyKey`, `aggregateId`, `operationType`, `payloadVersion`, `actor/device`, `createdAt`, `baseVersion`.
**Fuera de alcance:** CRDT y LWW global. IndexedDB **no** es una caché descartable.
**DoD:** no se pierden operaciones; los duplicados no duplican efectos; conflictos recuperables; integridad financiera probada.

### S12 — Archivos, procesos asíncronos y operación (V2 · F12)

- `TV2-016` — S3 privado con URLs firmadas cortas, MIME y tamaño validados, borrado controlado.
- `TV2-017 (P2)` — Async/notificaciones; Redis/BullMQ solo con volumen medido.
- `TV2-018` — Backups automáticos, restore ensayado, métricas, alertas y runbooks.
- `TV2-019` — Auditoría de seguridad, privacidad, rate limiting y abuso; resolver lo crítico y alto antes del release.

**DoD:** restore demostrado; archivos autorizados; secretos protegidos; hallazgos críticos resueltos.

> ### 🚪 Puerta V2.x → V3
> Sync idempotente y recuperable · conflictos visibles · integridad financiera validada · protocolo versionado.

### S13 — Descubrimiento y fundación móvil Capacitor (V3 · F13)

- `TV3-001` — Spike Angular + Capacitor, matriz de plugins y D3 en WebView (rendimiento, memoria, gestos).
- `TV3-002` — UX móvil: navegación, safe areas, teclado y offline. Zard ≠ controles nativos.
- `TV3-003` — Proyecto Capacitor con identificadores por entorno.
- `TV3-004` — Almacenamiento seguro de credenciales detrás de un puerto.
- `TV3-005` — Cámara, archivos, compartir y deep links con permisos en contexto.
- `TV3-006` — Sync adaptado a ciclo de vida, conectividad y batería.

**Fuera de alcance:** publicar en tiendas; duplicar reglas en código nativo.

### S14 — Release Android (V3 · F14) · `TV3-007`

applicationId, firma y keystore fuera del repo · versionCode/versionName · pruebas de instalación, actualización, permisos, mapa y sync · política de privacidad, declaración de datos y ficha · internal testing + crash reporting. **Requiere cuenta Play Console.** No se publica en producción sin aprobación expresa.

### S15 — Release iOS (V3 · F15) · `TV3-008`

macOS/Xcode + Apple Developer · bundle id, certificados y provisioning · textos de permisos · safe areas y teclado · TestFlight + ficha App Store. No se promete publicación si faltan Mac, cuenta o aprobación.

### S16 — Push, calidad móvil y operación (V3 · F16)

- `TV3-009` — FCM/APNs solo si está aprobado: opt-in, rotación de tokens, deep links seguros y sin datos sensibles en el payload.
- `TV3-010` — Matriz de dispositivos físicos, accesibilidad, rendimiento, batería, crash reporting, runbooks y soporte.

> ### 🚪 Release V3
> Builds firmados · matriz de dispositivos · permisos y privacidad · gates de crash y rendimiento · cuentas de tienda disponibles.

---

## 6. Registro consolidado de ADRs (`docs/architecture/decisions/`)

| ADR | Decisión | Sprint / Estado |
|---|---|---|
| 001 | Traveler es el único producto; Tracker vive en Planner | S00 · Aceptado (D-19) |
| 002 | Angular 22 (D-09) + Zard UI real (CLI); los tokens v33 son solo referencia visual | S00 · Aceptado (D-19) |
| 003 | Tailwind CSS v4 y tokens centralizados, sin overrides masivos | S00 · Aceptado (D-19) |
| 004 | Motor del mapa: D3 encapsulado tras un puerto (sin spike en V1, D-10); Zard Map aplazado | S00 · Aceptado (D-10) |
| 005 | Migración LocalStorage → IndexedDB sin pérdida | S00 · Aceptado (D-19) |
| 006 | UI y dominio separados → **Hexagonal + DDD ligero obligatorio** | S00 · Aceptado (D-19) |
| 007 | Privacidad y minimización de PII | S00 · Aceptado (D-19) |
| 008 | V1 local-first sin backend; PWA y matriz offline; Nominatim requiere red | S00 · Aceptado (D-08/D-19) |
| 009 | Dexie detrás de repositorios (backend-ready) | S00 · Aceptado (D-19) |
| 010 | V2: NestJS modular + PostgreSQL + Prisma + REST/OpenAPI | S08 · Reservado |
| 011 | Sync incremental idempotente con conflictos por agregado | S11 · Reservado |
| 012 | V3 móvil con Capacitor + Angular | S13 · Reservado |
| 013 | Fuente legacy de producción y comportamientos no replicados | S00 · Aceptado (D-19) |
| 014 | Política de importación segura y respaldo | S00 · Aceptado (D-06/D-19) |
| 015 | Geocodificación tras el puerto `Geocoder` (Nominatim) | S00 · Aceptado (D-12/D-19) |
| 016 | Renderizado seguro: saneamiento, CSP y dependencias autoalojadas | S00 · Aceptado (D-19) |
| 017 | Adjuntos binarios como Blob tras `FileStorage` | S00 · Aceptado (D-19) |
| 018 | Dinero, monedas y tasas de cambio | S00 · Aceptado (D-13/D-19) |
| 019 | Identificadores, tiempo y versionado sync-ready | S00 · Aceptado (D-19) |
| 020 | Integración entre contextos y estado de UI (eventos in-process, Signals, sin NgRx) | S00 · Aceptado (D-19) |
| 021 | Versiones exactas del stack V1 (Angular 22, Node 24, npm 11, Zard 1.13.1, Tailwind v4) y política del lockfile | S01 · Aceptado (decisión técnica) |
| 022 | Estructura del repositorio: `app/` (frontend) y `api/` (backend V2) | S01 · Aceptado (pedido por el PO) |
| 0xx | Proveedor OIDC · motor de mapas futuro · plugins nativos · push | Cuando aplique |

Formato de cada ADR: estado, contexto, decisión, alternativas, consecuencias y si requiere aprobación del PO. **Es obligatorio** crear un ADR al cambiar persistencia, límites de contexto, sync, seguridad, mapa o plugins nativos.

---

## 7. Riesgos y controles

| Riesgo | Control |
|---|---|
| Pérdida o duplicación de datos | Migrador idempotente, backup restaurable, fixtures, conteos y checksum |
| Reglas financieras incorrectas | Casos aprobados por producto, precisión monetaria, tests de invariantes |
| Acoplamiento tecnológico | Puertos/adaptadores + tests de dependencias en CI |
| Mapa externo y licencias | Auditoría de licencias, atribución, límites Nominatim, fallbacks |
| Offline sobreprometido | Matriz por feature + pruebas de desconexión real |
| PII y adjuntos | Minimización, nada en logs, permisos, retención, almacenamiento privado |
| Conflictos multiusuario | Políticas por agregado, sin LWW financiero, UI de conflicto |
| Capacidades móviles | Spike en dispositivo real (WebView, permisos, batería, publicación) |
| Producción cambia después de la captura (D1) | Fuente fijada en la captura del 25-nov (`5279957d…`). Comprobar el ETag antes de S00 y mantener el hash sincronizado en AGENTS.md, backlog, inventario y ADR |
| Pérdida de datos en producción actual (D1c) | Portadas borradas sin aviso e importación que reemplaza o sobrescribe sin backup. Avisar a los usuarios para que exporten un backup; no replicarlo en V1 |

---

## 8. Identidad de marca (resumen para S01/S02)

- **Colores** (claro / oscuro): texto `#16233F` / `#F4F1EA` · pin `#0F766E` / `#2DD4BF` · ruta `#A97A2B` (solo gráficos) / `#E3B865` · secundario `#57534E` / `#A1A1AA` · fondo lino `#F7F5F0` / obsidiana `#09090B`. Variables CSS: `--tr-ink`, `--tr-acc`, `--tr-gold`, `--tr-bg`, `--tr-muted`.
- **Tipografía:** Rubik (títulos 700, −0,02 em; cifras y botones 500–800) + Inter (UI 400–600). Usar `tabular-nums` en importes. Instrument Serif queda retirada.
- **Contraste mínimo:** 4,5:1 en texto y 3:1 en gráficos.
- **Assets:** `traveler-by-serbaros-marca.zip` incluye logos SVG/PNG, favicon, icon-192/512/maskable, apple-touch-icon, og-images y marcadores de mapa. Detalle completo en `Manual de marca · Traveler by Serbaros.md`.

---

## 9. Checklist rápido de arranque

- [x] Fuente legacy decidida y congelada: captura de producción traveler.serbaros.com del 25-nov (`legacy/index.html`, SHA-256 `5279957d…8001`), registrada en `AGENTS.md`, inventario y ADR-013.
- [x] Crear el repo `serbaros-traveler` con hooks locales y flujo por PR (`main` sin protección de servidor en plan privado; ver `00-repository-assessment.md` §7).
- [x] Copiar la captura de producción a `legacy/index.html` como solo lectura y verificar el hash y el ETag.
- [x] Instalar el Starter Kit en la raíz y las 21 skills en `.claude/skills/` (con `CLAUDE.md` y `GEMINI.md` importando `AGENTS.md`).
- [x] Copiar la documentación normativa a `docs/`.
- [x] Prompt 01 → `repository-auditor` → aprobado `00-repository-assessment.md`.
- [x] Prompts 02/03 → analistas funcional y técnico → aprobados informes 01 y 02 (más informes 03 y 04).
- [x] Prompt 04 → `solution-architect` → arquitectura + 17 ADRs aprobados (`D-19`).
- [x] Ejecutar S00 completo, aprobar casos financieros (`casos-financieros-S00.*`) y cerrar con segunda opinión (`s00-second-review.md`).
- [ ] Ejecutar S01 (Angular 22 + Zard mínimo + CI + boundaries) → primer PR revisado por un humano.

---

### Anexo A — Fuentes consolidadas

**serbaros-traveling/descargas:** `Traveler_Claude_Code_Starter_Kit.zip` (18-nov) · `Traveler_Documentacion_Completa_Hexagonal_DDD_Ligero_V1_V3.zip` y sus docx sueltos (Roadmap, Inventario, Backlog, Manual de sprints, `guias_sprint/S00–S16`) (17-nov) · `Traveler_Documentacion_Completa_V1_a_V3.zip` + `Traveler_Kit_Agentes_Skills_V1_V3.zip` (17-nov) · `Traveler_V1_Documentacion_Completa_Angular_ZardUI.zip` + docx ZardUI (17-nov) · `Traveler_V1_*` iniciales y `Traveler_V1_Kit_Arranque_Angular.zip` (17-nov 00:32) · `Manual de marca · Traveler by Serbaros.md` + `traveler-by-serbaros-marca.zip` (17-nov) · `traveler-zardui-v33*.html`.

**serbaros-tracker/descargas (14-nov):** `Plan_Construccion_Serbaros_Tracker_con_Agentes_y_Skills(_Angular).docx` · `Serbaros_Tracker_Arquitectura_Tecnica_ADR*.docx` · `Guia_Paso_a_Paso_Sprint_0/1_*.docx` · `Serbaros_Tracker_Backlog_Migracion*.xlsx` · `AGENTS_Serbaros_Tracker*.md`.
