# ADR-004: Motor del mapa. D3 encapsulado tras un puerto (Zard Map aplazado a mapas de calle futuros)

- **Estado:** Aceptado con modificación del PO (25-nov-2026): **D3 sin spike en V1**. Ver la sección "Decisión del PO" al final.
- **Fecha:** 2026-11-25
- **Revisión:** sustituye a la versión "D3/TopoJSON se preserva, encapsulado en presentación". El PO pidió reconsiderarla porque Zard UI ofrece componentes de mapa.

## Contexto

### Qué exige el legacy (01 P14, J04–J07, RN-26–32; 02 §4.1, §5.4)
- Países coloreados por categoría o color con `world-atlas` 110m (un coropletas). Clic para pintar, despintar o recolorear. Tooltip.
- Tres proyecciones: Natural Earth, Mercator y ortográfica (globo) con rotación por arrastre. Zoom de 1 a 18.
- Paradas, pines de origen y rutas entre paradas con iconos de transporte. Los tramos cortados no se dibujan.
- PNG del mapa para los informes, con marca de agua.
- Restricciones transversales: local-first y offline (ADR-008), CSP estricta (ADR-016), ningún tercero pasivo que reciba la IP (ADR-007/015). AGENTS.md y ADR-002 piden usar **Zard UI real**.
- La guía ya lo anticipaba. En S01 dice: "No sustituir D3 por Zard Map/MapLibre". En S04 deja fuera de alcance "cambiar el motor de mapas sin spike + ADR".

### Qué es Zard Map (documentación oficial leída por el coordinador el 25-nov-2026)
Fuentes: https://zardui.com/maps, https://zardui.com/docs/components/map y https://zardui.com/docs/version-support.

- Se instala con `npx zard-cli@1.13.1 add map` (versión fijada en ADR-021), que copia el código fuente a `shared/components/map/`.
- `provideZardMap(...)` se registra **solo en rutas lazy**, porque no es tree-shakeable y MapLibre pesa unos 1 MB.
- El motor es **MapLibre GL (WebGL2)**, a través de `ng-mapcn@22.0.0-beta.9` (versión **beta** fijada; upstream sigue por debajo de 1.0) y `maplibre-gl@^6.11.2`. Licencias: MIT y BSD-3-Clause.
- Componentes confirmados: `ng-map`, `ng-map-controls`, `ng-map-marker` (con contenido, tooltip y popup). Hay un bloque de ejemplo "Choropleth".
- La documentación afirma, sin verificación literal: capas GeoJSON fill/line, arcos, clustering, estilos JSON propios y un tema que sigue la clase `dark`.
- El mapa base por defecto son **teselas alojadas de Carto**: "Free for non-commercial and low-traffic use. Commercial products need a Carto plan". La atribución tiene que ser siempre visible.
- **No está documentado**: qué proyecciones ofrece, si funciona offline, si exporta a PNG ni el soporte táctil.

## Evaluación

| Criterio | D3 encapsulado | Zard Map (MapLibre vía ng-mapcn) |
|---|---|---|
| Alineación con "Zard real" (ADR-002) | No es Zard. Zard sigue usándose en el resto de la UI | **Sí** |
| Coropletas con world-atlas | Sí (paridad probada en el legacy) | Probable. MapLibre acepta una fuente GeoJSON local (TopoJSON → GeoJSON con `topojson-client`) con capas fill y line, **sin mapa base**. Falta verificar que ng-mapcn permita un estilo propio sin teselas |
| Proyecciones | Natural Earth, Mercator y ortográfica: **paridad completa** | Mercator y globo (globo disponible desde MapLibre 5). **Sin Natural Earth**: pérdida funcional |
| Zoom 1–18, arrastre, táctil | Hay que implementarlo, como hacía el legacy | Muy sólido, táctil nativo |
| Paradas, rutas e iconos | SVG con `<path>` | Capas line/circle/symbol, o marcadores HTML. Los marcadores HTML **no salen en el canvas** |
| PNG | SVG → canvas (el legacy lo hace). Hay que corregir los glyphs | Canvas WebGL. Exige `preserveDrawingBuffer` o capturar en el evento `render`. Los marcadores HTML y la marca de agua se componen aparte |
| Offline (ADR-008) | Total, con el atlas autoalojado | Solo si **no** se usan teselas ni glyphs remotos: estilo local y sin mapa base, o glyphs autoalojados |
| Privacidad y licencias (ADR-007) | Sin terceros | Con Carto por defecto, el proveedor recibe la IP y las zonas vistas, y hace falta un **plan comercial** si Traveler es comercial. Sin mapa base, desaparece el problema |
| CSP (ADR-016) | Compatible con `script-src 'self'` | MapLibre crea sus workers desde `blob:`. Hay que usar el build CSP de MapLibre con el worker autoalojado (`worker-src 'self'`). Falta verificar si ng-mapcn lo permite. Con teselas habría que abrir `connect-src` e `img-src` a terceros |
| Requisitos del dispositivo | SVG, cualquier navegador | **WebGL2**. Si no está disponible (equipos antiguos, GPU en lista negra, algunos WebView), hace falta un fallback |
| Peso | Módulos D3 pequeños (a medir) | Unos 1 MB según Zard. Solo en la ruta lazy de planning |
| Estabilidad de la dependencia | D3 7 es estable | `ng-mapcn` beta con versión exacta. Riesgo de cambios incompatibles y de abandono; el código copiado en el repo lo mitiga en parte |
| Rendimiento | Correcto con 177 países. El legacy re-renderiza todo al redimensionar | Mejor (GPU) |
| Valor futuro | Bajo para mapas de calle | Alto si el producto quiere mapas de ciudad o calle (agenda, alojamientos). **No forma parte de la paridad V1** |

**Conclusión:**
- Zard Map es técnicamente superior para mapas interactivos con mapa base. Pero el caso de uso de Traveler V1 es un **coropletas mundial sin mapa base, offline, con PNG y con tres proyecciones**, y ahí D3 cubre el 100 % con riesgo conocido.
- Zard Map solo encaja si se usa **sin teselas** (estilo GeoJSON local), si el PO acepta perder Natural Earth y si la CSP, el PNG y el fallback sin WebGL2 se resuelven.
- Esas condiciones no están verificadas. Por eso la decisión se toma con un spike medible, no con documentación.

## Decisión

1. **Hay un puerto de presentación independiente del motor.**
   - `WorldMapRenderer`, en `features/planning/presentation/map/`, recibe un `MapViewModel` inmutable: países con categoría y color, paradas, orígenes, tramos con medio de transporte y estado conectado, proyección solicitada, tema y viewport.
   - Emite intenciones: `countryClicked`, `stopClicked`, `viewportChanged`.
   - `MapImageRenderer` (reporting) produce el PNG a partir del mismo `MapViewModel`.
   - El dominio y la aplicación no conocen el motor. Las distancias y la regla de los 450 km se calculan en el dominio con Haversine.
   - Habrá una batería de **tests de contrato del renderer** común a cualquier adaptador.
2. **La base de paridad es `D3WorldMapRenderer`**: `d3-geo`, `d3-selection`, `d3-zoom`, `d3-drag`, `topojson-client` y `world-atlas` 110m, por npm, con versión exacta y autoalojados. Los iconos son `<path>`.
3. **Spike del motor**, timebox de 2 días. Es la primera tarea de S04 y precondición de TV1-025. Se hace en una rama desechable `spike/map-engine` que no se integra.
   - Compara `ZardMapRenderer` (instalado con `zard-cli add map`, **sin mapa base ni teselas**, con una fuente GeoJSON local) contra la base D3, aplicando los criterios de abajo.
   - El resultado se registra como enmienda de este ADR.
4. **Regla de adopción.** Se adopta Zard Map si cumple **todos** los criterios obligatorios **y** el PO acepta las diferencias de proyección. En otro caso se queda D3 y Zard Map queda como opción para funcionalidades nuevas de mapa de calle (V1.x/V2), con su propio ADR.
5. **Si se adopta Zard Map:**
   - `provideZardMap` solo en la ruta lazy de planning (nunca en `app.config.ts`);
   - `maplibre-gl` y `ng-mapcn` solo pueden importarse en `shared/components/map/**`, `features/planning/presentation/map/**` y `features/reporting/infrastructure/map-image/**`;
   - build CSP de MapLibre con el worker autoalojado;
   - **sin teselas de terceros en V1**. Añadir un mapa base (OpenFreeMap, Carto u otro) exige un ADR nuevo, revisión de licencias y privacidad, y aprobación del PO.
6. **Qué pasa en S01:** no se instala ningún motor de mapa (ni D3 ni `zard-cli add map`). El mapa queda fuera del alcance de S01. Solo se crea la carpeta `planning/presentation/map/` con la interfaz `WorldMapRenderer` y `MapViewModel` si lo pide la plantilla de feature (TVA-005).

### Criterios de aceptación del spike (se miden en los dos motores)

| # | Criterio | Medida | Obligatorio |
|---|---|---|---|
| S1 | Coropletas de los 177 países de world-atlas 110m con las 5 categorías y colores personalizados | Repintar tras un clic en menos de 100 ms (Performance panel, CPU ×4) | Sí |
| S2 | Cero peticiones de red fuera del origen de la app al renderizar, hacer zoom y exportar | Log de peticiones de Playwright = 0 externas | Sí |
| S3 | Funciona offline con el service worker y la red cortada | E2E de Playwright con `offline=true`: el mapa se renderiza completo | Sí |
| S4 | CSP de ADR-016 sin `unsafe-eval` ni `blob:` en `script-src`, con `worker-src 'self'` | 0 violaciones CSP en la consola | Sí |
| S5 | Paradas, orígenes y rutas (tramos cortados omitidos, ciudades repetidas) con icono de transporte | Comparación visual con 3 fixtures sintéticos | Sí |
| S6 | PNG de al menos 1600×900 con países, rutas, paradas, iconos, marca de agua y fondo del tema | Diff de píxeles ≤ 2 % frente a la captura de pantalla de referencia | Sí |
| S7 | Proyecciones: Mercator y globo con rotación por arrastre; Natural Earth | Demostración. Si falta Natural Earth, **lo decide el PO** | Sí (D3) / PO (Zard) |
| S8 | Táctil: pellizcar para zoom, arrastrar y rotar el globo | Emulación móvil y 1 dispositivo físico Android o iPad | Sí |
| S9 | Sin WebGL2: comportamiento definido (lista de países y mensaje) | Chrome con `--disable-webgl`: sin errores sin capturar | Sí (solo Zard) |
| S10 | Teardown sin fugas | 20 ciclos de montar y desmontar: heap ≤ +5 % y 0 listeners residuales | Sí |
| S11 | Peso | `initial` sin cambios (0 B del motor). Chunk lazy de planning medido y registrado; umbral orientativo ≤ 350 KB gz | No (informativo) |
| S12 | Primer render del mapa | ≤ 1,5 s con CPU ×4 y caché caliente | No (informativo) |
| S13 | Dependencias | Versiones exactas en el lockfile, licencias compatibles y plan de actualización de `ng-mapcn` beta | Sí |

## Alternativas consideradas
1. **Adoptar Zard Map directamente:** se descarta sin spike, porque pierde Natural Earth, añade una dependencia beta y riesgos de offline, CSP y WebGL2 sin verificar, y su mapa base por defecto (Carto) contradice ADR-007/008 y puede requerir licencia comercial.
2. **Solo D3, sin evaluar Zard Map:** se descarta porque ignora la directriz de usar Zard real y una opción con ventajas reales (táctil, rendimiento, globo).
3. **Híbrido en V1** (D3 para el planificador y Zard Map para otras vistas): no hay ninguna vista de paridad que lo necesite. Sería añadir peso sin requisito. Se reserva para funcionalidades nuevas (mapa de ciudad en la agenda) con su propio ADR.
4. **Zard Map con mapa base de Carto u OpenFreeMap:** red obligatoria, terceros que reciben la IP y posibles costes. Queda fuera de V1.

## Consecuencias
- (+) El dominio y los casos de uso son independientes del motor. Cambiar de motor solo afecta a un adaptador de presentación y a otro de reporting.
- (+) La decisión se basa en evidencia medible. La paridad está garantizada por la base D3.
- (−) El spike cuesta unos 2 días en S04. Si gana Zard Map, hay riesgo de mantenimiento por la dependencia beta, que se mitiga con la versión exacta, el código copiado por la CLI y los tests de contrato.
- (−) Si gana D3, el mapa no usa un componente Zard. Se documenta como excepción justificada a ADR-002.

## Requiere aprobación del PO
**Sí**:
- aceptar el planteamiento: puerto, base D3 y spike con criterios;
- si gana Zard Map, aceptar que se pierde la proyección Natural Earth (S7);
- confirmar que V1 **no** lleva mapa base de teselas: si se quisiera, haría falta un ADR nuevo con licencias (plan comercial de Carto), privacidad y requisito de red;
- ¿Traveler es un producto comercial? (afecta a la licencia de Carto si algún día se usa);
- fidelidad del PNG y tema de exportación (T-Q8).

Preguntas relacionadas: T-Q8, T-Q9 (offline) y T-Q10 (red de terceros).

## Decisión del PO (25-nov-2026, S00 · D-10)

El PO aprueba el puerto independiente del motor, pero **descarta el spike**:

- **V1 usa solo D3 encapsulado** (`D3WorldMapRenderer`) con las tres proyecciones. No se evalúa ni se instala Zard Map en V1, y no se reservan los 2 días de S04 para el spike.
- Se mantienen:
  - el puerto `WorldMapRenderer` + `MapViewModel` y sus tests de contrato;
  - el cálculo de distancias en el dominio;
  - la regla DR-11 (librerías del motor solo en `planning/presentation/map` y `reporting/infrastructure/map-image`);
  - sin mapa base de teselas.
- Zard Map (MapLibre) queda como opción para **funcionalidades nuevas de mapa de calle** (agenda, alojamientos) en V1.x/V2, con su propio ADR. Gracias al puerto, añadirlo no toca el dominio.
- Los criterios S1–S13 se conservan como referencia para ese ADR futuro. En V1 aplican al adaptador D3 los que no dependen de MapLibre: S1–S8, S10 y S13.
- Se documenta como **excepción justificada a ADR-002**: el mapa no es un componente Zard.

## Implementación (S04, TV1-025 y TV1-026, 27-nov-2026)

- **Puerto y adaptador** en `features/planning/presentation/map/`:
  - `WorldMapRenderer` con `mount`, `render(MapViewModel)`, `resize`, `zoomBy`, `resetView` y `destroy`;
  - intenciones `countryClicked` y `viewportChanged`;
  - `D3WorldMapRenderer` como adaptador, con `d3-geo`, `d3-selection`, `d3-zoom`, `d3-transition` y `topojson-client`;
  - `WorldMapComponent` es dueño del `<svg>`, de los controles y del ciclo de vida.
  - `MapViewModel` lleva de momento la proyección y los países pintados. Las paradas, los orígenes y los tramos se añaden en TV1-027 y TV1-028.
- **Contrato:** `features/planning/testing/world-map-renderer.contract.ts`, con un atlas sintético. Lo pasa el adaptador D3.
- **Atlas:** angular.json copia `world-atlas/countries-110m.json` a `/atlas/` y se pide con `fetch` al mismo origen. Sin CDN.
- **Diferencias con el legacy:**
  - el globo gira con el desplazamiento del zoom, no con `movementX`, que no existe en los eventos táctiles. Así también gira con el dedo;
  - los bordes no engordan al acercar (`vector-effect: non-scaling-stroke`);
  - Natural Earth no se desplaza hacia arriba en móvil, porque el panel inferior del legacy no existe aquí;
  - **zoom de 1 a 300 y pines que crecen poco (11-dic-2026).** El legacy llega a ×18 y sus pines, flechas e insignias crecen bastante al acercar (`1 / k^0.65`: casi el triple a ×18). Con eso, dos paradas cercanas (Kioto y Osaka, a unos 45 km) seguían pisándose con el zoom al máximo. Ahora crecen mucho menos (`k^0,12` en pantalla: ×1,3 a ×10 y ×2 a ×300) y el zoom llega a ×300 (`MAP_ZOOM_MAX`, decisión del PO tras probarlo en móvil, donde el mapa es unas 3,5 veces más pequeño que en escritorio). Así se separan también Bruselas y Lovaina (unos 25 km) en el móvil. Constantes: `MAP_ZOOM_MAX` y `PIN_ZOOM_EXPONENT`. Las costas siguen siendo las del atlas 110m, así que de cerca se ven poco detalladas.
  - **nombres que no se pisan (11-dic-2026).** El legacy pone siempre el nombre a la derecha del pin. Aquí cada nombre prueba la derecha, la izquierda, arriba y abajo, y se queda en el primer lado que no pisa otro pin ni otro nombre. Si no cabe en ninguno, se oculta hasta acercar más o seleccionar el pin, que tiene prioridad. Es una función pura (`map-label-layout.ts`) que el renderer llama cada vez que recoloca los pines; el ancho del nombre se estima por el número de letras para no medir el texto en cada fotograma.
  - **sin pintar países en el Planificador (11-dic-2026, decisión del PO).** La pestaña Mapa ya no tiene pincel ni lista de países, tocar un país no lo pinta y el mapa no colorea los países. Revierte la reconexión de `D-68`. Los países de cada viaje siguen saliendo de sus paradas (RN-30, que los guarda con la categoría «Visitado») y de los que ya estaban pintados, y se ven en el mapa de Estadísticas. Se han quitado `BrushPaletteComponent`, `CountryListComponent` y `PlannerStore.paint`; el caso de uso `ToggleCountry` y la regla del dominio quedan sin interfaz que los use, por si el pincel vuelve a otra pantalla.
- **Criterios aplicables (D-10):**

  | Criterio | Estado |
  |---|---|
  | S2 (cero peticiones externas) | Cumplido. E2E `planner.spec.ts` |
  | S4 (CSP sin errores) | Cumplido. E2E contra el build con la CSP de ADR-016 |
  | S7 (tres proyecciones y giro del globo) | Cumplido |
  | S8 (táctil) | Emulación cumplida en E2E (CDP, proyecto móvil): arrastre con un dedo y pellizco con dos, que acerca y aleja en las planas y cambia la escala del globo. **Pendiente:** la prueba en un dispositivo físico (Android o iPad), manual, al cerrar S04 |
  | S10 (desmontaje) | Cumplido. `destroy` probado en el contrato. E2E con 20 ciclos de montar y desmontar (con un zoom en cada uno), tras 10 de calentamiento: el heap tras recolectar varía entre −0,17 % y +0,23 % en tres ejecuciones (límite +5 %), no queda vivo ningún SVG ni trazado de los mapas desmontados y los listeners de `window` y `document` no cambian. Sin calentamiento el heap sube ~4,4 % en los primeros ciclos y luego se queda plano: es el arranque del motor JS, no una fuga |
  | S11 (peso) | Chunk `planner-page` de 93,17 kB raw (28,85 kB transferidos). El bundle inicial no cambia por D3 |
  | S13 (dependencias) | Versiones exactas en el lockfile. `docs/analysis/04-dependencias-licencias.md` |
  | S1 y S5 | Cumplidos en TV1-027 y TV1-028: países pintados, pines y líneas de ruta (arco, geodésica o recta, flechas e insignias de transporte) a partir de `MapViewModel`. La geometría de las líneas está en `route-geometry.ts`, función pura con tests |
  | S6 | Llega con el PNG de reporting |
  | S3 (offline) | Llega con el service worker (S07) |
- **DR-11 (S04):** la regla no veía `d3-geo`, porque `exclude: 'dist/'` en `.dependency-cruiser.cjs` no estaba anclado y también excluía `node_modules/d3-geo/dist/d3-geo.mjs`. Ahora el exclude está anclado (`^dist/`) y la autoprueba tiene fixtures de DR-11.

