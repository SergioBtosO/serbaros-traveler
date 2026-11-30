# Sprint 5: informe de cierre técnico

> Reservas, agenda, adjuntos y respaldo. Del 28 al 30-nov-2026.
> Estado: **cerrado con el PR de cierre** (`chore/S05-cierre`, sobre `main` en `c69b127`). Pendiente de aprobación humana para push y PR.
> Segundas opiniones y su resolución: `docs/second-reviews/S05/`. Decisiones del PO: `S05-decisiones-po.md` (rondas 7 y 8).

## 1. Cómo se trabajó

- **Arranque (PR #45):**
  - decisiones D-42 a D-45 y Dexie v5;
  - `DomainEventPublisher` y el evento `AgendaRouteChanged`;
  - contratos entre contextos como stubs: lectores, resúmenes, copia y borrado por viaje;
  - puertos `FileStorage` e `ImageCompressor` con adaptadores nulos.

  Con eso, la fase 2 se pudo repartir en tres sesiones paralelas sin archivos en común (`S05-arranque.md`).
- **Fase 2, en paralelo:**
  - fotos (TV1-034), PR #46;
  - reservas (TV1-031/032), PR #47;
  - agenda (TV1-033), PR #48.

  El orden de integración fue #46 → #47 → agenda. La agenda tuvo que resolver colisiones en `app.spec.ts` y en la matriz (m5, `48a5bcd`).
- **Documentación de adjuntos (PR #49)** y **respaldo v6 (PR #50)**: el respaldo saca reservas, agenda y fotos sin duplicar el payload legacy (M4), con D-46.
- **Segundas opiniones:** Gemini CLI revisó #45 y #46, luego la ampliación con #47 y la agenda, y por último el cierre sobre `c69b127`. Veredicto: **listo con observaciones**. Este PR de cierre resuelve M3, m4, m1 y O6, y registra D-47. El resto pasa a S06 (`s05-cierre-resolucion.md`).
- **Lección:** el arranque con stubs y tokens fijos permitió trabajar en paralelo sin bloqueos. Lo que quedó provisional (el visor de la agenda y la traducción de errores de la foto) es justo lo que dependía de la otra sesión. Conviene que la ficha de cada fase 2 diga qué sustituir al integrar y quién lo hace.

## 2. Estado por historia y por PR

| ID | Historia | Estado | Evidencia |
|---|---|---|---|
| TV1-031 | Puerta y resumen de Reservas (P15, P16) | Hecho | PR #47: `BookingGate` con D-42 (aviso si falta un check), resumen con D-14 (`isActualExpense`, RES-01). D-43 en el Planificador (`HasAgendaRouteWorkQuery`, `InvalidateRouteApproval`). Reservas pendientes en notificaciones (`TripsAlertSource`). E2E `bookings.spec.ts` |
| TV1-032 | Partidas, sincronización con la ruta y respaldo | Hecho | PR #47: `BookingItem`, `RouteToBookingSync` idempotente por `sourceKey` con D-45 y D-18 (RES-02, PER-01), `ParticipantResolver` (D-16), pestañas y «Por destino», borrado con D-21. RN-45 confirmada como paridad (D-47). PR #50: respaldo v6 |
| TV1-033 | Agenda y experiencias (P21–P24, M09–M11) | Hecho con el PR de cierre | PR #48: `ScheduleBuilder` (D-44), `AgendaEntry`, `Experience`, consumo de `agenda-v1`, vistas Hoy/Día, Semana, Mes (`role="grid"`) y Calificaciones. Cierre: errores de foto recuperables (M3) y el lightbox compartido (m4). E2E `agenda.spec.ts` y `photos.spec.ts` |
| TV1-034 | `FileStorage`, compresión, lightbox y portada (M02, RN-07, D-27, D1c-1) | Hecho | PR #46: `IndexedDbFileStorage` (magic bytes, 15/5 MB, 50 MP, cuota sin borrado), `CanvasImageCompressor`, `LightboxComponent`, `ObjectUrls` y `SetTripCover`. La portada se ve en el formulario, en Mis viajes y en la cabecera del viaje. `DuplicateTrip` copia el binario (M1). ADR-016 y ADR-017 (#49). E2E `photos.spec.ts` |

| PR | Contenido | Merge |
|---|---|---|
| #45 | Arranque técnico: D-42 a D-45, Dexie v5, eventos, contratos con stubs, puertos de adjuntos | `4e7497b` |
| #46 | Adjuntos (TV1-034): almacén, compresor, lightbox, portada, M1 y portada en tarjetas | `9e5d69f` |
| #47 | Reservas (TV1-031/032) y D-43 en el Planificador | `345da26` |
| #48 | Agenda (TV1-033) | `e67b1ad` |
| #49 | Documentación de adjuntos: puertos, ADR-017 y matriz | `89be92f` |
| #50 | Respaldo v6 con reservas, agenda y fotos (D-46), sin duplicar `legacyPayloads` | `c69b127` |
| Cierre (`chore/S05-cierre`) | M3, m4, O6, la medición de ADR-023, la matriz, §5.1 y §7.1, D-47, los informes de Gemini y su resolución | Pendiente de aprobación |

Commits del PR de cierre, en orden:

| Commit | Qué |
|---|---|
| `12df60b` | Informes de segunda opinión de Gemini |
| `dc245c2` | M3: `SetExperiencePhoto` delega la validación y devuelve errores de adjuntos recuperables |
| `f1fbfa2` | m4: lightbox compartido en la agenda y borrado del visor provisional |
| `33c276a` | O6: `E2E_WORKERS` y `E2E_REUSE_SERVER` |
| `804e83c` | Observaciones de QA: foto previa conservada sin cuota y mensajes distintos |
| `b7dd589` | Matriz de paridad |
| `f755722` | D-47 |
| `edb5446` | ADR-023, `hexagonal-architecture.md` y ADR-017 |
| (este) | Resolución de la segunda opinión e informe del sprint |

## 3. Decisiones del sprint

| ID | Decisión | Registro |
|---|---|---|
| D-42 | La puerta de Reservas se puede aprobar sin los 3 checks, con un aviso de lo que falta | `S05-decisiones-po.md` (ronda 7) |
| D-43 | Cambiar o borrar la ruta de agenda con trabajo hecho pide confirmación; solo se invalida `routeApproved` | Ronda 7 |
| D-44 | El calendario suma noches desde `startDate`; si pasa de la fecha de regreso, avisa sin cortar | Ronda 7 |
| D-45 | Al confirmar un integrante solo se recalculan las partidas generadas, pendientes y no editadas (`manuallyEdited`) | Ronda 7 |
| D-46 | «Incluir adjuntos» incrusta las fotos de la agenda como data URL; al importar pasan los topes de D-27 o se omiten con aviso | Ronda 8, adenda S05 de ADR-005, ADR-017 |
| D-47 | RN-45 confirmada como paridad: comida y otros fuera de las pestañas de Reservas, visibles en el resumen y en «Por destino» | Ronda 8 |

## 4. Comprobaciones (rama `chore/S05-cierre`, 30-nov-2026)

En `app/`, sobre `edb5446` (todo el código del cierre; después solo cambian documentos). Logs completos guardados fuera del repositorio.

| Paso | Resultado |
|---|---|
| `npm run format:check` | Exit 0: «All matched files use Prettier code style!» |
| `npm run lint` | Exit 0: «All files pass linting.» |
| `npm run typecheck` | Exit 0 (app, spec y e2e) |
| `npm run arch` | Exit 0: sin infracciones (713 módulos, 3751 dependencias) |
| `npm run arch:selftest` | Exit 0: 66 infracciones sembradas en 29 reglas, sin falsos positivos |
| `npm run check:cases` | Exit 0: 18 casos, 17 bloques `net` suman 0,00 |
| `npm run test:ci` | Exit 0: 120 archivos y 947 tests en verde (22 más que en `c69b127`: +6 netos en `agenda-use-cases.spec.ts` (12 de M3 sustituyen a 6 antiguos), 10 en `agenda-labels.spec.ts` y 6 en el spec del lightbox de la agenda) |
| `npm run build` | Exit 0: inicial 531,75 kB raw (132,34 kB transferidos); `agenda-page` 49,68 kB, `bookings-page` 51,11 kB, `planner-page` 173,16 kB, `data-portability-routes` 59,70 kB. Dentro de ADR-023 |
| `npm run e2e` (`E2E_PORT=4357`, 8 workers), pasada 1 | Exit 1: 91 pasan, 4 se omiten a propósito y 1 falla. `groups.spec.ts:25` (móvil) agota los 30 s en el primer `page.goto('/')` con `net::ERR_ABORTED` |
| Pasada 2, igual | Exit 1: 90 pasan, 4 se omiten y 2 fallan. `photos.spec.ts:199` (escritorio) y `:131` (móvil), con el mismo `page.goto('/')` abortado antes de llegar a la portada |
| Pasada 3, igual | Exit 0: 92 pasan y 4 se omiten |
| `E2E_WORKERS=2 npm run e2e` (como CI, O6) | Exit 0: 92 pasan y 4 se omiten (2,5 min) |
| E2E de fotos y agenda (`photos.spec.ts`, `agenda.spec.ts`), dirigido | Exit 0: 18 pasan (QA y el coordinador). Los 4 tests nuevos de la agenda pasan en escritorio y en móvil |
| `legacy/index.html` | SHA-256 `5279957d…228001`, igual que `legacy/SHA256SUMS` |

Los fallos con 8 workers ocurren siempre en la primera navegación del test, nunca en una aserción, y en tests que este PR no cambia de comportamiento. Con 2 workers no aparecen. Es la saturación de `serve-dist.mjs` que describe O6; queda como riesgo (§5) y como pendiente para S06 (§6). Gemini no la reprodujo en `c69b127`, en dos pasadas con 8 workers.

## 5. Riesgos

| Riesgo | Mitigación |
|---|---|
| La portada de V1 no entra en el respaldo (M2): restaurar o reemplazar un viaje la pierde | La UI de M02 lo avisa. Se resuelve en S06 con el patrón de D-46 |
| `DuplicateTrip` no copia la agenda legacy sin consumir, ni `payments`, `fund` y `subgroups` | Documentado en ADR-005. Se resuelve en S06 al consumir `finance` |
| Si falta cuota al confirmar la foto, que la anterior se conserve depende del rollback de Dexie | La transacción abarca todas las tablas. El E2E cubre la cuota detectada en `put`; la que llega al confirmar no se puede provocar en E2E |
| `photo-errors.ts` (agenda) repite la traducción de `SetTripCover` (trips) | Se hizo así para no tocar trips en este PR. Se unificará en el kernel cuando `finance` añada los recibos (S06) |
| Con 8 workers locales, el primer `page.goto('/')` se aborta a veces (2 de 3 pasadas en el cierre, 1 o 2 tests por pasada). Con 2 workers, como en CI, no pasa | Con O6, `E2E_WORKERS=2` reproduce CI y ya no se reutiliza un servidor ajeno sin pedirlo. La causa en `serve-dist.mjs` se investiga en S06 |
| Bundle inicial de 531,75 kB, +16 kB en el sprint | Margen de 118 kB hasta el aviso. Vigilancia y plan en ADR-023 (O2) |

## 6. Pendientes para S06

| Tipo | Qué | Origen |
|---|---|---|
| Datos | Portada de V1 en el respaldo v6 (`cover`/`coverData`), con los recibos de `finance` (RN-64) | M2 |
| Datos | `DuplicateTrip` debe copiar el payload legacy sin consumir: agenda, y con `finance`, `payments`, `fund` y `subgroups` | Cierre §3.2.2 |
| Técnico | `SetTripCover` en `trips.providers.ts` y guarda `busy() \|\| coverBusy()` en el formulario | m2, m3 |
| Técnico | Agenda en `ActivityLog` (RN-10) y `CountAgendaSummaries` con la agenda legacy sin consumir; desempate de la bitácora en el mismo milisegundo (aplazado desde S04) | m6 |
| Técnico | `source.routeId` al duplicar y `Experience` huérfana al borrar una partida calificada | m7 |
| Técnico | «Importar sin adjuntos» cuando falta cuota con fotos incrustadas | m8 |
| Técnico | Unificar en el kernel la traducción de `FileStorageError` (trips, agenda y finance) | Este cierre |
| Técnico | Averiguar por qué `serve-dist.mjs` aborta navegaciones con 8 workers (o limitar los workers en local) | Este cierre (§4) |
| Funcional | Portada en la tarjeta de Inicio (P02) | O1 |
| Funcional | Trayectos propios `ownleg_*` en la sincronización con la ruta | O4 |
| Técnico | Unificar el registro del consumo del legacy y usar `baseCurrency` en `fallbackCurrency` | O5 |
| Paridad | Bitácora en notificaciones (P06), `/print` y `SafeHtmlReportRenderer` (D1c-7), Balance con D-01/D-18 (RN-36) y gasto real (RN-54) | `parity-matrix.md` |

## 7. Recomendación para S06

1. **Empezar por los datos, antes de las pantallas de `finance`:**
   - un primer PR con la portada de V1 en el respaldo (M2);
   - `DuplicateTrip` con el payload legacy;
   - la traducción común de `FileStorageError` en el kernel.

   Así los recibos (RN-64) nacen con el patrón de D-46 y con mensajes de cuota ya resueltos.
2. **Consumir `BookingItem` como `Expense` por el ACL (C3)**, sin `ExpenseRepository`. Reutilizar `isActualExpense` (D-14) y `headcount` (D-18) para que Reservas y Balance den las mismas cifras (RN-36, RN-54, PER-01).
3. **Repetir el arranque con stubs** si S06 vuelve a dividirse en sesiones paralelas. La ficha de cada fase 2 debe decir qué piezas provisionales hay que sustituir al integrar.
4. **Medir el bundle en cada PR de `finance`** y diferir `CanvasImageCompressor` si el inicial pasa de unos 560 kB (ADR-023, O2).
5. **Correr el E2E local con `E2E_WORKERS=2` y un `E2E_PORT` propio** cuando haya varios worktrees a la vez (O6).
