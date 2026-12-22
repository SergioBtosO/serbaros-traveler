# ADR-023: Presupuesto del bundle inicial de la PWA V1

- **Estado:** Aceptado por el PO el 25-nov-2026 (decisión `D-28` en `docs/agent-work/S03-decisiones-po.md`). Cierra el hallazgo `m7` de la segunda opinión de S02.
- **Relacionado con:** ADR-008 (PWA local-first), ADR-009 (Dexie tras repositorios), ADR-021 (stack y presupuesto inicial).

## Contexto

Con la incorporación de `dexie` (`~134 kB` raw) en S02 para el perfil local (`TravelerProfileRepository`), los guards de arranque (`requireTraveler`, `requireNoTraveler`) leen IndexedDB antes de renderizar la primera ruta. Como resultado, el bundle inicial pasa a `~613–619 kB` raw (`~153 kB` transferidos), superando el umbral por defecto de `500 kB` de Angular CLI (`maximumWarning`).

Diferir `import('dexie')` dentro de `shared/infrastructure/db/` reduciría el chunk inicial `main` a `~479 kB` raw, pero no evitaría descargar `dexie` antes del primer pintado útil de `/` o `/bienvenida`, añadiendo una petición de red secuencial en cada arranque en frío sin reducir los bytes transferidos.

## Decisión

- Se ajusta el presupuesto del bundle inicial en `app/angular.json` (`configurations.production.budgets`) a:
  - **`maximumWarning`: `650kB`** (raw);
  - **`maximumError`: `850kB`** (raw);
  - objetivo operativo de transferencia comprimida inicial: **≤ `180 kB`**.
- **Disciplina obligatoria para no crecer en `main`:**
  - Las nuevas features de S03–S06 (`trips`, `planning`, `bookings`, `agenda`, `finance`, `data-portability`) se cargan mediante rutas _lazy_;
  - las dependencias pesadas de feature (`zod` en `data-portability`, `d3*` y `topojson-client` en `planning/presentation/map` y `reporting/infrastructure/map-image`) tienen prohibido entrar en `main` (y el presupuesto de `650 kB` protege contra importaciones accidentales).
- En S07 (rendimiento y PWA) se revisará con métricas reales de Lighthouse y Service Worker si conviene alguna optimización adicional.

## Alternativas

1. Diferir `import('dexie')`: cumple `500 kB` en el nombre del chunk inicial, pero añade latencia en cascada en el arranque al depender los guards del perfil.
2. Mantener el aviso en `500 kB`: normalizaría advertencias ignoradas en todos los builds de CI desde S02.

## Consecuencias

- (+) El aviso de presupuesto vuelve a ser una señal útil para detectar regresiones reales (por ejemplo, arrastrar `d3` o `zod` al bundle inicial).
- (+) Sin latencia secuencial extra para leer el perfil en IndexedDB al arrancar la app.
- (−) El bundle inicial raw tolerado sube de `500 kB` a `650 kB` (`~153 kB` transferidos actuales).

## Seguimiento en S03 (segunda opinión, M1)

- Con trips, planning, reporting y notifications compuestas en la raíz, el bundle inicial llegó a **649,45 kB** raw, a 0,55 kB del aviso.
- Corrección (TV1-021):
  - las features del shell se componen en la ruta diferida `core/shell/shell.routes.ts` (`loadChildren` con `import()`);
  - la raíz importa de profile solo `profile.routes.ts` y `profile.providers.ts`, porque el barril `ui.ts` arrastraba el diálogo de cerrar sesión con `alert-dialog` y CDK.
- Medición con `ng build --stats-json`: **493,38 kB** raw (unos 124 kB transferidos).
- En `main` queda lo que se necesita antes del primer pintado: Angular, `dexie` (134 kB), el perfil, el tema y `TravelerDb`. Nada de S03 queda fuera de la regla.

## Medición tras S03 (PR 2 de migración, 26-nov-2026)

- `ng build`: bundle inicial de **504,43 kB** raw (**126,87 kB** transferidos), dentro de 650/850 kB.
- `/respaldo` va diferida: `data-portability-routes` 49,54 kB y `backup-page` 15,12 kB. El aviso de datos de la versión anterior va en su propio chunk de `@defer`.

## Medición con el mapa (S04, TV1-025, 27-nov-2026)

- `ng build`: bundle inicial de **506,60 kB** raw (**127,23 kB** transferidos). Sube 2,2 kB por la ruta del Planificador y los tokens del mapa.
- D3 y topojson-client van en el chunk diferido `planner-page`: 93,17 kB raw (28,85 kB transferidos). El atlas (105 kB) es un asset y no entra en el JavaScript.

## Medición tras fusionar #27 y #28 (S04, second review, 27-nov-2026)

- En `main` (`f36e8ed`) Gemini midió **507,21 kB** raw (**127,44 kB** transferidos): el #28 añade 0,6 kB al arranque. La medición de arriba era la de la rama del mapa sola.
- Con la corrección M1 de la second review (la raíz deja de proveer `RenameTraveler`), el bundle inicial queda en **506,34 kB** raw (**127,15 kB** transferidos). `planner-page`: 93,30 kB raw (28,88 kB transferidos).

## Medición con los países del Planificador (S04, TV1-027, 27-nov-2026)

- `ng build`: bundle inicial de **507,10 kB** raw (**127,25 kB** transferidos). Los 0,8 kB extra son clases nuevas de Tailwind en la hoja de estilos.
- `planner-page`: **109,17 kB** raw (**33,91 kB** transferidos). Sube 16 kB por la tabla de nombres de país en español, el pincel y la lista de países. Sigue diferido.

## Medición con las paradas del Planificador (S04, TV1-027, 27-nov-2026)

- `ng build`: bundle inicial de **507,70 kB** raw (**127,33 kB** transferidos), +0,6 kB de clases de Tailwind.
- `planner-page`: **126,99 kB** raw (**38,23 kB** transferidos). Sube 18 kB por las 91 ciudades de la lista rápida, el geocodificador y el panel de paradas. Sigue diferido.

## Medición con las rutas alternativas (S04, TV1-028, 27-nov-2026)

- `ng build`: bundle inicial de **508,57 kB** raw (**127,56 kB** transferidos), +0,8 kB de clases de Tailwind.
- `planner-page`: **139,68 kB** raw (**41,12 kB** transferidos). Sube 13 kB por la barra de rutas, el transporte por tramo y sus iconos. Sigue diferido.

## Medición con las líneas de ruta (S04, TV1-028, 27-nov-2026)

- `ng build`: bundle inicial de **508,57 kB** raw (**127,58 kB** transferidos), sin cambios.
- `planner-page`: **152,14 kB** raw (**44,07 kB** transferidos). Sube 12 kB por las líneas, su geometría y el panel «Ajustar línea». Sigue diferido.

## Medición con Integrantes (S04, TV1-029, 27-nov-2026)

- `ng build`: bundle inicial de **509,51 kB** raw (**127,68 kB** transferidos), +0,9 kB de clases de Tailwind.
- `members-page` va en su propio chunk diferido: **20,91 kB** raw (**5,97 kB** transferidos). `planner-page` no cambia (152 kB) y ya no se carga al abrir Integrantes.

## Medición con los orígenes (S04, TV1-029, 27-nov-2026)

- `ng build`: bundle inicial de **509,65 kB** raw (**127,72 kB** transferidos), sin cambios relevantes.
- `planner-page`: **170,25 kB** raw (**47,68 kB** transferidos), +18 kB por la tarjeta de orígenes, la ventana M08 y las casas del mapa. `members-page`: **26,52 kB** raw (7,05 kB) con el recorrido. Los dos siguen diferidos.

## Medición con Grupos (S04, TV1-029, 27-nov-2026)

- `ng build`: bundle inicial de **509,96 kB** raw (**127,79 kB** transferidos), sin cambios relevantes.
- `groups-page` va en su propio chunk diferido: **15,17 kB** raw (4,76 kB transferidos). `members-page`: 27,11 kB.

## Medición con el presupuesto (S04, TV1-030 PR 1, 27-nov-2026)

- `ng build`: bundle inicial de **511,53 kB** raw (**127,87 kB** transferidos), +1,6 kB por la cuarta subpestaña y la ruta diferida.
- `budget-page` va en su propio chunk diferido: **12,47 kB** raw (4,10 kB transferidos), con las tablas de tarifas del legacy. `planner-page`: 168,50 kB, sin cambios relevantes.
- TV1-030 PR 2 (meta y total del grupo, D-33 y estimados del dashboard): inicial **512,13 kB** raw (**127,92 kB** transferidos), +0,6 kB; `budget-page` **15,30 kB** (5,02 kB); `planner-page` 168,49 kB.

## Medición al cerrar S04 (28-nov-2026)

- `ng build` con M01, P14, el Resumen (P08) y la bitácora (RN-10): inicial **515,66 kB** raw (**128,77 kB** transferidos), +3,5 kB sobre el PR 2 de TV1-030, por la pestaña y la ruta del Resumen, `ActivityLog` y los textos de la bitácora.
- `summary-page` va en su propio chunk diferido: **9,57 kB** (3,58 kB). `planner-page` sube a **171,64 kB** (48,00 kB) por los iconos de lucide del transporte en las insignias (P14).

## Medición al cerrar S05 (30-nov-2026)

- `ng build` en la rama `chore/S05-cierre` (S05 entero: Reservas, Agenda, adjuntos y respaldo v6, más M3 y el lightbox de la agenda): inicial **531,75 kB** raw (**132,34 kB** transferidos): `main` 424,44 kB (117,89 kB) y `styles` 107,31 kB (14,44 kB). Son +16,1 kB sobre el cierre de S04; en el arranque entran ahora, entre otros, `provideSharedInfrastructure()` (`IndexedDbFileStorage`, `CanvasImageCompressor`) y el publicador de eventos con su suscriptor de bookings. Sigue por debajo del aviso de 650 kB y de los 180 kB transferidos.
- Chunks diferidos de S05: `bookings-page` **51,11 kB** (13,31 kB), `agenda-page` **49,68 kB** (12,82 kB), `data-portability-routes` **59,70 kB** (18,29 kB) y `trip-form-dialog-component` **17,81 kB** (5,56 kB). `planner-page` sube a **173,16 kB** (48,39 kB) por la confirmación de D-43.
- Vigilar en S06 (`finance`, recibos): si el inicial vuelve a crecer, cargar `CanvasImageCompressor` de forma diferida (O2 de la segunda opinión de S05).

## Medición al cerrar S06 (02-dic-2026)

- `ng build` en `main` tras `#61` (`23b7b50`, S06 completo: Balance `P25`/`P26`/`M05`, Fondo `P27`/`M06`, Grupos `P28`, respaldo v6 `v1.finance`, informes `Word`/`HTML`/`PDF`, PNG del mapa D3, `P04` Dashboard · Finanzas y unificación `formatAmount`): inicial **`530,85 kB`** raw (**`131,53 kB`** transferidos): `main` 420,92 kB (116,84 kB) y `styles` 109,93 kB (14,68 kB). Baja **0,90 kB** respecto al cierre de S05 tras retirar `formatMoney` y `CurrencyPipe`, a **119,15 kB** del límite de aviso de `650 kB`.
- Chunks diferidos principales: `shell-routes` **214,06 kB** (51,60 kB), `planner-page` **130,69 kB** (35,77 kB), `balance-page` **80,23 kB** (16,83 kB), `data-portability-routes` **63,90 kB** (19,39 kB), `bookings-page` **50,54 kB** (13,12 kB), `agenda-page` **49,14 kB** (12,64 kB), `members-page` **27,17 kB** (7,21 kB), `backup-page` **19,92 kB** (5,40 kB) y `trip-form-dialog-component` **17,85 kB** (5,57 kB). El renderizado de informes y PNG (`SafeHtmlReportRenderer` y `D3MapImageRenderer`) carga también en diferido.

## Medición en S07 (TV1-040b, 03-dic-2026)

- `ng build` tras `TV1-038a` (PWA/SW), `TV1-038b` (caché Nominatim Dexie v7) y `TV1-039b` (ajustes a11y/responsive): inicial **`539,32 kB`** raw (**`133,67 kB`** transferidos): `main` 428,80 kB (118,88 kB) y `styles` 110,52 kB (14,80 kB). Sigue a **110,68 kB** del límite de aviso de `650 kB` y **46,33 kB** por debajo del objetivo de `180 kB` transferidos; `main` (`428,80 kB`) queda por debajo de `~560 kB`, por lo que no requiere diferir `CanvasImageCompressor`.
- Auditoría móvil (Pixel 7 sobre `serve-dist.mjs`, `docs/reports/S07/calidad-privacidad.md`): `LCP` **344 ms**, `CLS` **0**, latencia de zoom en mapa **184 ms** y renderizado de mapa D3 **835 ms**.

## Medición tras la ronda 11 (S07, D-64/D-70, 10-dic-2026)

- `ng build` en `chore/S07-release-v1` (rediseño UX S07-1 `D-63`, marca 2027 `D-64`, Estadísticas `P05` `D-67` y puerta única `D-70`): inicial **`576,67 kB`** raw (**`136,87 kB`** transferidos): `main` 426,37 kB (118,27 kB) y `styles` **150,30 kB** (18,60 kB).
- Remedición al cierre de S07 en `origin/main` (`23a77f5`, tras `#66` y `#80` `env-ribbon`): inicial **`578,72 kB`** raw (**`137,67 kB`** transferidos): `main` `427,98 kB` (`118,99 kB`) y `styles` `150,74 kB` (`18,68 kB`). Sigue a **71,28 kB** del aviso de `650 kB` y **42,33 kB** por debajo del objetivo de `180 kB` transferidos.
- Medición de la candidata `V1.0.0` (`13-dic-2026`, `chore/S07-cierre` tras `#86`–`#92`, `2802caa` y retirada de variante `recent` en `trip-card`): inicial **`588,67 kB`** raw (**`139,02 kB`** transferidos): `main` `429,43 kB` (`119,38 kB`) y `styles` `159,24 kB` (`19,65 kB`). Sigue dentro de `ADR-023` (a **61,33 kB** del aviso de `650 kB`, a **40,98 kB** del límite de `180 kB` transferidos y con `styles` por debajo de `170 kB`). Chunks diferidos clave: `shell-routes` **202,87 kB** (`50,39 kB`), `balance-page` **90,28 kB** (`19,00 kB`), `budget-page` **36,77 kB** (`10,11 kB`), `trips-page` **23,22 kB** (`6,78 kB`) y `planner-map-page` **22,99 kB** (`6,45 kB`).
- Medición de la Beta `0.1.0` (`21-dic-2026`, `development` en `3cc4bf1` con la guarda de `deletePayment`): inicial **`595,86 kB`** raw (**`139,58 kB`** transferidos): `main` `429,43 kB` (`119,39 kB`) y `styles` `166,43 kB` (`20,19 kB`). Sube 7,19 kB respecto al 13-dic, todo en `styles` (sistema de botones y áreas táctiles, Balance). `styles` queda a **3,57 kB** del umbral de `170 kB`: antes de añadir pantallas nuevas (`0.2.0`) hay que convertir los valores arbitrarios repetidos en tokens.
- Respecto a la medición del 03-dic, `main` baja 2,4 kB y `styles` sube **39,8 kB** raw (+3,8 kB transferidos). Lo explica el rediseño: la paleta de marca 2027, las utilidades de Tailwind de las pantallas nuevas y los valores arbitrarios (`#10D9B5`, `max-[599px]`…). Se acepta (`D-64`): sigue a **73,33 kB** del aviso de `650 kB` y a 43 kB del objetivo de `180 kB` transferidos.
- Vigilancia: si `styles` pasa de `170 kB` raw, se revisan los valores arbitrarios repetidos y se convierten en tokens del tema antes de subir el presupuesto.
- `planner-map-page` (D3, pincel y lista de países, `D-68`): **85,87 kB** raw (24,63 kB), diferido.

## Requiere aprobación del PO

**Sí.** Aprobado el 25-nov-2026 (`D-28`).
