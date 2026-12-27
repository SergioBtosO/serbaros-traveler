# Traveler by Serbaros: visión general de la arquitectura (V1)

> Estado: **Aceptado por el PO** el 25-nov-2026 (S00 · TVA-001/002/003; decisiones D-01 a D-19 en `docs/agent-work/S00-decisiones-po.md`). Autor: `solution-architect`, 25-nov-2026.
> Fuentes: `AGENTS.md`, guía consolidada §1/§3/§6, `docs/analysis/00`, `01` y `02`. La fuente legacy es `legacy/index.html` (`5279957d…8001`).
> Notación: F-Qn es la pregunta n al PO del informe 01 (§10) y T-Qn la pregunta n del informe 02. RN-xx son las reglas del informe 01 §6.
> Documentos hermanos: `hexagonal-architecture.md` (puertos, adaptadores, capas, CI) y `domain-model.md` (glosario, agregados, VOs).

## 1. Conciliación de los inventarios

Antes de proponer la arquitectura crucé el inventario funcional (01) con el técnico (02) y con la documentación normativa. Estas son las discrepancias y cómo se resuelven en esta propuesta.

| #   | Discrepancia                                                                                                                                                                                                                                                   | Fuentes          | Resolución propuesta                                                                                                                                                                                                              |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Según AGENTS.md y la guía §3.7, la clave del perfil contiene PII (documento, fecha de nacimiento, teléfono, correo). El informe 02 §3.3 lo corrige: el perfil solo guarda `{id, name, createdAt, seenNotifications}`, y la PII está en `tripMeta.travelers[]`. | AGENTS, guía, 02 | Prevalece el informe 02, que se comprobó en el código. La PII pertenece al contexto **Trip Management** (`Member.personalData`) y el perfil es mínimo. Hay que corregir el texto de AGENTS.md y de la guía mediante PR (ADR-007). |
| C2  | AGENTS.md habla de "ruta activa". En el legacy, `activeRouteId` es la ruta **en edición** y `agendaRouteId` es la que gobierna Reservas, Agenda y Balance (01 §5, RN-24/25).                                                                                   | AGENTS, 01       | En el lenguaje ubicuo se usan dos términos: **ruta de agenda**, que es la que gobierna las fases (equivale a la "ruta activa" de AGENTS), y **ruta en edición**. Requiere validación del PO (glosario).                           |
| C3  | Reserva y gasto son **el mismo objeto** (`booking.items`; 01 §5, RN-54). La guía §3.4 propone en cambio un `ExpenseRepository` aparte.                                                                                                                         | guía, 01         | Hay una única partida persistida, `BookingItem`, cuyo dueño es Booking. Finance la consume como `Expense` a través de un ACL. En V1 no existe `ExpenseRepository`. Se puede revisar si el PO separa los conceptos (F-Q4, F-Q5).   |
| C4  | Los informes usan la ruta en edición; el Dashboard y el Perfil usan la ruta de agenda (01 §9.7, RN-69).                                                                                                                                                        | 01               | **Resuelto por `D-49`** (S06): los informes también usan la ruta de agenda (`ReportRouteReader`).                                                                                                                                 |
| C5  | La guía exige aplicar el tema "antes del primer render", pero IndexedDB es asíncrono.                                                                                                                                                                          | guía, 02         | El tema se queda en LocalStorage (`serbaros_traveler_theme_v1`, sin PII) detrás de `ThemePreferenceStore` (ADR-009).                                                                                                              |
| C6  | La guía cita `NotificationGateway` como puerto de salida. En V1 las notificaciones son derivadas e internas a la app (RN-66/67).                                                                                                                               | guía, 01         | En V1 Notifications es un **módulo de consulta**, sin gateway. El puerto llega con push en V3 (S16).                                                                                                                              |
| C7  | Al duplicar una ruta, los IDs de parada se repiten, y `agenda.meta` y `sourceId` dependen de ellos (02 §3.3, 01 §9.6).                                                                                                                                         | 01, 02           | IDs nuevos (UUID) por parada. Las claves de experiencia son `routeId + stopId`. El ID legacy se conserva como `legacyId` (ADR-019).                                                                                               |
| C8  | `pinnedCities` está duplicado (en el viaje y en cada ruta).                                                                                                                                                                                                    | 02               | Pasa a ser un dato derivado de la ruta de agenda. Solo se vuelve a materializar al **exportar** en formato legacy (ADR-014).                                                                                                      |
| C9  | La guía incluye PWA en S07, pero producción no es PWA (manifest 404, sin service worker; 02 §6).                                                                                                                                                               | guía, 02         | V1 sí es PWA, con una matriz offline por feature. Requiere confirmación (T-Q9, ADR-008).                                                                                                                                          |
| C10 | Hay datos personales reales en `DEFAULT_USER_BACKUP` y en el preset "Eurotrip" (02 §3.4).                                                                                                                                                                      | 01, 02           | No se portan. Si el PO quiere una ruta de demostración, será sintética (F-Q16, T-Q6, ADR-007).                                                                                                                                    |
| C11 | Unión y salida de un integrante se resuelven **por nombre de parada** (RN-18) y hay ciudades repetidas (RN-26).                                                                                                                                                | 01               | En el modelo nuevo se referencian por `StopId`. La migración resuelve el nombre por la regla legacy (la última aparición tras la unión) y avisa si es ambiguo. Requiere validación.                                               |
| C12 | Recuento de claves: 4 filas frente a 5 claves.                                                                                                                                                                                                                 | 01, 02           | Son 5 claves; v3 y v2 comparten tratamiento. No afecta a la arquitectura.                                                                                                                                                         |

## 2. Principios de V1

1. **Hexagonal obligatoria.** El dominio y la aplicación son TypeScript puro. Angular, Dexie, el motor de mapa (D3 en V1, D-10 / ADR-004), Zard, `fetch` y las APIs del DOM quedan en los adaptadores (infraestructura o presentación) (ADR-006).
2. **DDD ligero selectivo.** Solo hay agregados donde existe una invariante real. El resto de entidades persistidas son raíces simples de una sola entidad (domain-model §4).
3. **Feature-first.** Una carpeta por contexto, con 4 capas dentro; shared-kernel mínimo.
4. **Local-first.** IndexedDB, a través de Dexie y detrás de repositorios, es la fuente de verdad. Sin backend. La red solo se usa para geocodificar (ADR-008/009).
5. **Sin pérdida de datos.** El legacy se lee y no se reescribe. Antes de cualquier operación destructiva hay respaldo, y nunca se borra nada en silencio (ADR-005/013/014).
6. **Seguro por defecto.** Plantillas Angular sin `innerHTML`, CSP, dependencias autoalojadas y URLs saneadas (ADR-016).
7. **Prohibido salvo ADR:** microservicios, Event Sourcing, CQRS completo, CRDT, NgRx y agregados artificiales.

## 3. Bounded contexts propuestos (a validar con el PO, TVA-001)

| Contexto                                               | Lenguaje clave                                                                                                                                                      | Responsabilidad                                                                                                                                | Fuera del contexto                                     | Depende de                                                                         |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| **Trip Management** (Viaje y grupo)                    | Viaje, definición, integrante, organizador, origen, grupo, datos solicitados, meta de presupuesto, portada, bitácora                                                | Ciclo de vida del viaje, integrantes y su PII, orígenes, grupos personalizados, configuración de campos, personas efectivas                    | Rutas, costes y saldos                                 | Profile (el Viajero se añade como organizador)                                     |
| **Planning** (Planificador)                            | Plan de viaje, ruta, ruta de agenda, ruta en edición, parada, tramo, trayecto propio, destino, país pintado, estilo de presupuesto, presupuesto estimado, presencia | Rutas alternativas (≤3), paradas, transporte, países pintados, estimación de presupuesto, presencia de integrantes por parada, geocodificación | Reservas reales y pagos                                | Trip Management (integrantes y orígenes)                                           |
| **Booking** (Reservas)                                 | Puerta de aprobación, reserva, partida, estado (pendiente, reservado, pagado), sincronizar ruta, checklist, avance                                                  | Aprobación, partidas de reserva y gasto (coste, pagador, participantes), generación desde la ruta, checklist                                   | Saldos y liquidación                                   | Planning (ruta de agenda, estimaciones, presencia) y Trip Management (integrantes) |
| **Agenda & Experiences**                               | Calendario, día, elemento de agenda, entrada propia, experiencia, completado, calificación, reseña, recuerdo                                                        | Construir el calendario a partir de la ruta y las reservas, entradas propias, experiencias (hecho, nota, reseña, foto)                         | Costes                                                 | Planning, Booking y Trip Management                                                |
| **Finance** (Balance)                                  | Gasto, pagador, cuota, saldo neto, liquidación, transferencia sugerida, pago, fondo común, aporte, cierre, devolución, tasa de cambio                               | Reparto, saldos, liquidación simplificada y uno a uno, pagos, fondo común, saldos por grupo, conversión de moneda                              | Crear reservas                                         | Booking (gastos, vía ACL) y Trip Management (integrantes y grupos)                 |
| **Profile** (Perfil local; antes "Identity & Profile") | Viajero, tema, notificaciones vistas                                                                                                                                | Perfil local del dispositivo, tema, cerrar sesión y borrar datos                                                                               | Credenciales: en V1 **no hay identidad** (llega en V2) | —                                                                                  |

**Fusionados o degradados a módulo (no son bounded contexts en V1):**

- **Identity**: no existe en V1, porque no hay credenciales ni roles efectivos (RN-12, RN-13). Se fusiona con Profile. Vuelve como contexto en V2 (OIDC).
- **Reporting**: es una **proyección** sin estado ni lenguaje propios. Cubre el Dashboard (P02–P05), las estadísticas y los exportadores Word/HTML/PDF/PNG. Es el módulo `features/reporting`, que solo tiene capas `application`, `infrastructure` y `presentation`.
- **Notifications**: es una **política de consulta** (RN-66) sobre otros contextos. Su único estado (`seenNotifications`) vive en Profile. Es el módulo `features/notifications`, sin gateway en V1.
- **Data Portability** (respaldo, importación y migración): es un subdominio de soporte, no de negocio, y tiene reglas propias (ADR-014). Es el módulo `features/data-portability`, con un dominio pequeño (plan de importación y política de conflictos).

## 4. Context map

```
                 ┌─────────────┐
                 │   Profile   │ (Viajero local, tema)
                 └──────┬──────┘
                        │ Customer/Supplier (organizador, renombrado RN-65)
                        ▼
                ┌──────────────────┐
                │ Trip Management  │  upstream de todos
                └──┬──────┬─────┬──┘
     MembersReader │      │     │ MembersReader / GroupsReader
                   ▼      │     ▼
           ┌──────────┐   │   ┌──────────┐
           │ Planning │   │   │ Finance  │◄──── ExpenseSource (ACL) ────┐
           └──┬────┬──┘   │   └──────────┘                               │
RoutePlanReader│    │ evento AgendaRouteChanged                          │
   Presence    ▼    ▼     ▼                                              │
           ┌──────────────────┐   BookingItemsReader   ┌──────────────┐  │
           │     Booking      │───────────────────────►│ Agenda & Exp │  │
           └────────┬─────────┘                        └──────────────┘  │
                    └────────────────────────────────────────────────────┘
Módulos de consulta (downstream conformista de todos): Reporting, Notifications.
Soporte: Data Portability (lee y escribe todas las tablas vía su propio adaptador de snapshot).
```

| Relación                                             | Tipo                                       | Mecanismo V1                                                                                                                                                                       |
| ---------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profile → Trip Management                            | Customer/Supplier                          | `CurrentTravelerReader` (Trip lee el Viajero para añadirlo como organizador). El renombrado (RN-65) se hace con el caso de uso `RenameTraveler` y el puerto `LinkedMemberRenamer`. |
| Trip Management → Planning, Booking, Agenda, Finance | Customer/Supplier con ACL en el consumidor | Cada consumidor declara su puerto lector (`MembersReader`…). El adaptador llama a la API pública de `trips`.                                                                       |
| Planning → Booking y Agenda                          | Customer/Supplier con ACL                  | `RoutePlanReader`, `PresenceReader`, `BudgetEstimateReader`.                                                                                                                       |
| Planning ⇢ Booking (RN-24/25)                        | Evento de dominio in-process               | `AgendaRouteChanged`: Booking pone `routeApproved=false`. Evita el ciclo Planning↔Booking.                                                                                         |
| Booking → Finance                                    | ACL                                        | `ExpenseSource` traduce `BookingItem` a `Expense` (RN-53–56).                                                                                                                      |
| Booking → Agenda                                     | ACL                                        | `BookingItemsReader` (RN-47).                                                                                                                                                      |
| Todos → Reporting y Notifications                    | Conformista (solo lectura)                 | Lectores de proyección.                                                                                                                                                            |

## 5. Vista lógica

```
Presentation (Angular standalone, Zard, Signals) ──invoca──► Application (casos de uso, puertos)
        ▲                                                           │ usa
        │ composición DI (<feature>.providers.ts, app.config.ts)    ▼
Infrastructure (Dexie, Nominatim, Blob/Canvas, LocalStorage legacy, exportadores) ──implementa──► puertos
                                                   Domain (TS puro) ◄── usado por Application
```

En tiempo de ejecución: una SPA y una PWA (Angular Service Worker), con IndexedDB (BD `traveler`), LocalStorage solo para el tema y para **leer** las claves legacy, Nominatim bajo demanda y todos los assets autoalojados.

## 6. Datos y persistencia (resumen)

- Hay una tabla Dexie por raíz y, además, `files` (Blobs), `activity`, `backups`, `migrations` y `meta`. Detalle en `hexagonal-architecture.md` §7 y ADR-009.
- Al primer arranque, la migración LocalStorage → IndexedDB funciona como **copia**: es idempotente por checksum, hace respaldo previo, muestra una vista previa y deja intactas las claves legacy (ADR-005).
- El lector del export unificado (v4 más los 5 campos del viaje activo), del multi-viaje v4 y del de un solo viaje v3 es **un único ACL**, `LegacyFormatReader`, que usan tanto la migración como la importación (ADR-005/014).
- Las portadas, las fotos y los recibos se guardan como **Blob** detrás de `FileStorage`, con límites y sin borrados silenciosos (ADR-017).
- Comportamientos de producción que **no** se replican: borrar portadas cuando se llena la cuota, que importar varios viajes reemplace todos sin backup y que importar un viaje sobrescriba por título (ADR-013/014).

## 7. Riesgos de seguridad y privacidad del informe 02, y respuesta arquitectónica

| Riesgo (02 §7)                                                     | Respuesta                                                                                                                                                                                                                                                                   | ADR               |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| XSS almacenado por `innerHTML` (l. 7119, 7439, 9224, 12062, 13005) | Solo plantillas Angular (escape por defecto). Lint que prohíbe `innerHTML`, `outerHTML`, `insertAdjacentHTML` y `bypassSecurityTrust*`. Las imágenes se sirven como `blob:` desde `FileStorage`, nunca como dataURL importada en `style`.                                   | 016, 017          |
| XSS reflejado al buscar (l. 7497)                                  | Interpolación Angular. El texto buscado no se concatena en HTML.                                                                                                                                                                                                            | 016               |
| Esquema `javascript:` en el enlace de reserva                      | VO `SafeUrl` (solo `http:`/`https:`), validado en el dominio, en la importación y en `[href]`.                                                                                                                                                                              | 016               |
| `escapeHtml` sin `'`                                               | No se porta. El escape lo hace Angular, y el renderer de informes tiene un builder con escape obligatorio.                                                                                                                                                                  | 016               |
| Sin CSP ni SRI; CDN con versiones flotantes                        | CSP estricta (`script-src 'self'`, `worker-src 'self'`). El motor de mapa (D3 + topojson-client, D-10), world-atlas, fuentes e iconos van por npm con versión exacta y se autoalojan. Sin teselas de mapa base de terceros en V1. Sin Google Fonts ni Font Awesome por CDN. | 016, 004          |
| La ventana de impresión `about:blank` hereda el origen             | Imprimir desde una ruta interna con CSS de impresión o desde un iframe `sandbox` sin scripts. Se elimina `document.write`.                                                                                                                                                  | 016               |
| PII de terceros en claro y en el export                            | `PersonalData` opt-in según `memberFieldsConfig`. Export con opciones para excluir PII y adjuntos. Logger sin PII. La bitácora guarda IDs, no nombres.                                                                                                                      | 007               |
| "Borrar todo" incompleto; cerrar sesión no borra los viajes        | `DataEraser` cubre IndexedDB y, previa decisión, las claves legacy. Cerrar sesión borra solo el perfil (D-20).                                                                                                                                                              | 007 (F-Q11, D-20) |
| Historial real incrustado                                          | No se porta `DEFAULT_USER_BACKUP`. Fixtures sintéticos.                                                                                                                                                                                                                     | 007 (T-Q6, F-Q16) |
| Terceros reciben la IP y el Referer                                | Sin CDN ni Google Fonts. Nominatim solo con búsqueda explícita, con aviso y `Referrer-Policy` restrictiva.                                                                                                                                                                  | 015, 016          |
| IDs con `Math.random`                                              | `crypto.randomUUID()` detrás de `IdGenerator`.                                                                                                                                                                                                                              | 019               |
| Dinero en coma flotante y redondeo a entero                        | VO `Money` en unidades menores y `ExchangeRateTable` versionada.                                                                                                                                                                                                            | 018               |

## 8. Preparación para V2, V2.x y V3 (sin implementarlas)

Convenciones de V1 que preparan las versiones siguientes (ADR-019):

- **IDs**: UUID generados en el cliente para cada raíz, más `legacyId`. Esto permite operaciones idempotentes y `aggregateId` estable en V2.x.
- **Tiempo**: `createdAt` y `updatedAt` como `Instant` UTC ISO, obtenidos de `Clock`. Las fechas de negocio son `LocalDate`.
- **Versiones**: `version` entera por raíz (base del `baseVersion` futuro) y `schemaVersion` por tipo de registro (base del `payloadVersion`). `meta.deviceId` se genera una vez. `createdBy` es el id del perfil (base de `actor`).
- **Granularidad**: los objetos financieros (pago, fondo, partida) son raíces separadas, de modo que los conflictos se resolverán por agregado y nunca con LWW.
- **Repositorios**: asíncronos y orientados a la raíz, de modo que un adaptador HTTP los podrá sustituir o complementar.
- **No se implementa en V1**: outbox/inbox, change journal, tombstones, cursor ni autenticación (TVA-006).

Notas de los ADR reservados (no se redactan ahora):

- **ADR-010 (S08) y ADR-027 (S09)**: monolito modular en Spring Boot, con módulos alineados a estos contextos (Profile pasa a Identity & Profile), PostgreSQL y jOOQ fuera del dominio, REST/OpenAPI.
- **ADR-011 (S11)**: Sync incremental. `SyncCoordinator` como adaptador de aplicación; IndexedDB sigue siendo la fuente local; conflictos por agregado (Trip, TripPlan, BookingItem, Payment, CommonFund); sin LWW financiero.
- **ADR-012 (S13)**: Capacitor. Adaptadores nativos para `FileStorage`, `FileExporter` (share), cámara, `SecureStorage` y `NotificationGateway` (push). No se duplica el dominio.

## 9. Decisiones que requieren al Product Owner

| Decisión                                                                                                                                                                                                     | Preguntas         | ADR / doc                                  | Bloquea                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------- | ------------------------------------------ | ---------------------------- |
| Bounded contexts, glosario y fusiones (Identity→Profile; Reporting y Notifications como módulos)                                                                                                             | —                 | este doc §3, domain-model §2               | **S00** (TVA-001)            |
| Partida única reserva/gasto; ¿cuentan como gasto las reservas pendientes?                                                                                                                                    | F-Q4, F-Q5        | domain-model §4.3–4.5                      | S00 (fixtures TV1-004) y S06 |
| Personas efectivas unificadas (`HeadcountPolicy`)                                                                                                                                                            | F-Q2, F-Q3        | domain-model §4.1                          | S00 (fixtures) y S04         |
| Borrar un integrante con referencias: **decidido** (D-16: dar de baja conservando historial/saldo)                                                                                                           | —                 | domain-model §4.1, S00-decisiones-po       | —                            |
| Aprobación: ¿exige 3/3? ¿Cambiar la ruta revoca `approved`?: **decidido** (`D-42`: no exige 3/3, confirma qué falta; `D-43`: cambiar la ruta solo invalida `routeApproved`, con confirmación si hay trabajo) | F-Q1              | domain-model §4.3, S05-decisiones-po       | —                            |
| Confirmación en acciones destructivas: **decidido** (D-21: confirmar siempre)                                                                                                                                | F-Q9              | ADR-013                                    | S02                          |
| Política de importación y formatos legacy soportados                                                                                                                                                         | F-Q10, T-Q1, T-Q2 | ADR-014                                    | **S03** (y diseño en S00)    |
| Claves v3/v2 tras migrar; alcance de "Borrar todo"; migración del perfil: **decidido** (`D-24` UUID + reasignar `viajeroId`; `D-26` borra solo IndexedDB por ahora)                                          | F-Q11, T-Q3       | ADR-005, ADR-007, S03-decisiones-po        | S03                          |
| Adjuntos: límites, retención, inclusión en el respaldo: **decidido** (`D-27`: 50 MB import, ≤15 MB portada/foto, ≤5 MB recibo, excluidos por defecto)                                                        | F-Q12, T-Q5       | ADR-017, S03-decisiones-po                 | S03/S05                      |
| PII: mantener, cifrar o excluir del export (D-07); "Líder": **decidido** (D-23: texto honesto, sin roles en V1)                                                                                              | T-Q4, F-Q7        | ADR-007                                    | S03                          |
| Cerrar sesión: **decidido** (D-20: borra solo el perfil)                                                                                                                                                     | T-Q11             | ADR-007                                    | S02                          |
| Preset Eurotrip y `DEFAULT_USER_BACKUP`                                                                                                                                                                      | F-Q16, T-Q6       | ADR-007/013                                | S04                          |
| Tasas fijas frente a fuente externa; moneda por transacción: **decidido** (`D-48`: tabla fija `legacy-2026-11` y tasas propias por viaje; cada gasto guarda su moneda y la tasa aplicada; sin red)           | F-Q14, T-Q7       | ADR-018, S06-decisiones-po                 | —                            |
| Moneda bloqueada en estado "borrador": **decidido** (`D-25`: cambio permitido con recálculo y aviso)                                                                                                         | F-Q8              | domain-model §4.1, S03-decisiones-po       | S03                          |
| Informes: contenido, ruta usada, Word real: **decidido** (`D-49`: ruta de agenda; Word .doc HTML de paridad y PDF por impresión del navegador; sin DOCX)                                                     | F-Q13, T-Q8       | ADR-016, hexagonal §8.5, S06-decisiones-po | —                            |
| Fin del calendario: fecha de regreso o suma de noches: **decidido** (`D-44`: suma de noches, con aviso si pasa del regreso)                                                                                  | F-Q15             | domain-model §4.4, S05-decisiones-po       | —                            |
| Motor del mapa: **decidido** (D-10): D3 sin spike en V1; sin mapa base de teselas                                                                                                                            | T-Q8, T-Q9, T-Q10 | ADR-004                                    | —                            |
| PWA offline en V1                                                                                                                                                                                            | T-Q9              | ADR-008                                    | S07 (decisión en S00)        |
| Nominatim directo desde el cliente                                                                                                                                                                           | T-Q10             | ADR-015                                    | S04                          |

## 10. Índice de ADRs

| ADR     | Título                                                                                               | Estado                             | ¿PO?                      |
| ------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------- |
| 001     | Producto único: Traveler (Tracker vive en Planning)                                                  | **Aceptado** (D-19)                | Sí (ratificar)            |
| 002     | Angular + Zard UI real por CLI                                                                       | **Aceptado** (D-19)                | No                        |
| 003     | Tailwind CSS v4 y tokens centralizados                                                               | **Aceptado** (D-19)                | No                        |
| 004     | Motor del mapa: D3 encapsulado tras un puerto; Zard Map (MapLibre) aplazado a mapas de calle futuros | **Aceptado** (PO, D-10: sin spike) | Hecho; queda T-Q8 (PNG)   |
| 005     | Migración LocalStorage → IndexedDB sin pérdida                                                       | **Aceptado** (D-19)                | Sí                        |
| 006     | Hexagonal + DDD ligero, reglas de dependencia y CI                                                   | **Aceptado** (D-19)                | Sí (contextos y glosario) |
| 007     | Privacidad y minimización de PII                                                                     | **Aceptado** (D-19)                | Sí                        |
| 008     | V1 local-first, PWA y matriz offline                                                                 | **Aceptado** (D-19)                | Sí                        |
| 009     | Dexie detrás de repositorios                                                                         | **Aceptado** (D-19)                | No                        |
| 010     | Arquitectura del backend de la V1 `1.0.0` (stack enmendado por ADR-027)                              | **Aceptado** (D-95)                | Sí                        |
| 011–012 | Sync (`1.1`) y Mobile                                                                                | Reservado (nota §8)                | —                         |
| 013     | Fuente legacy de producción y comportamientos no replicados                                          | **Aceptado** (D-19)                | Sí                        |
| 014     | Política de importación segura y respaldo                                                            | **Aceptado** (D-19)                | Sí                        |
| 015     | Geocodificación tras el puerto `Geocoder` (Nominatim)                                                | **Aceptado** (D-19)                | Sí                        |
| 016     | Renderizado seguro: saneamiento, CSP y dependencias autoalojadas                                     | **Aceptado** (D-19)                | No                        |
| 017     | Adjuntos binarios como Blob tras `FileStorage`                                                       | **Aceptado** (D-19)                | Sí                        |
| 018     | Dinero, monedas y tasas de cambio                                                                    | **Aceptado** (D-19)                | Sí                        |
| 019     | Identificadores, tiempo y versionado sync-ready                                                      | **Aceptado** (D-19)                | No                        |
| 020     | Integración entre contextos y estado de UI (eventos in-process, Signals, sin NgRx)                   | **Aceptado** (D-19)                | No                        |
| 021     | Versiones fijadas del stack V1 (Angular 22, Node 24, Zard 1.13.1, Tailwind v4)                       | **Aceptado** (S01)                 | No                        |
| 022     | Estructura del repositorio (`app/` y `api/`)                                                         | **Aceptado** (S01)                 | No                        |
| 023     | Presupuesto del bundle inicial de la PWA V1 (`650 kB` aviso / `850 kB` error)                        | **Aceptado** (D-28)                | Sí                        |
| 024     | Ampliación del catálogo de monedas                                                                   | **Aceptado** (16-dic-2026)         | Sí                        |
| 025     | La versión actual es la Beta `0.x`; la V1 `1.0.0` llega con el backend completo                      | **Aceptado** (D-78)                | Sí                        |
| 026     | Identidad, sesiones y permisos de la V1 `1.0.0`                                                      | **Aceptado** (D-101)               | Sí                        |
| 027     | Stack del backend de la V1: Java 25, Spring Boot, jOOQ y PostgreSQL 18                               | **Aceptado** (D-117)               | Sí                        |
| 028     | Idiomas de la interfaz con diccionarios propios                                                      | **Aceptado** (D-164)               | No                        |

## 11. Riesgos de la arquitectura

| Riesgo                                                                         | Mitigación                                                                                                                                                       |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| El ACL legacy no reproduce `normalizeTripObject`                               | Tests de caracterización con fixtures sintéticos basados en 02 §3.3, y round-trip en CI                                                                          |
| Las transacciones Dexie se rompen si se espera IO externo dentro               | Regla: ningún `await` de red ni de canvas dentro de `TransactionRunner` (hexagonal §7)                                                                           |
| Cambiar a `Money` en unidades menores altera los resultados respecto al legacy | Fixtures financieros aprobados por el PO. Las diferencias se documentan y se aprueban (ADR-018)                                                                  |
| Escribir en varios agregados a la vez (RN-17, RN-24) complica el sync de V2.x  | Inventario explícito de los casos de uso multiagregado (domain-model §6)                                                                                         |
| La API de Zard cambia                                                          | Wrappers de marca en `shared/ui` y versiones fijadas (ADR-002)                                                                                                   |
| Motor de mapa: dependencia beta (`ng-mapcn`), WebGL2, teselas de terceros      | V1 usa solo D3 (D-10). Puerto `WorldMapRenderer` con tests de contrato, para poder añadir MapLibre más adelante con su propio ADR. Sin mapa base en V1 (ADR-004) |
