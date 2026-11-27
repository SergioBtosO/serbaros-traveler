# 04 · Dependencias, licencias y política de Nominatim (TV1-006)

> Agente: auditoría en solo lectura, 25-nov-2026. Incorporado al repositorio por el coordinador de S00, pendiente de revisión del PO en el PR.
> Base: `02-technical-inventory.md` (§1.2, §4, §5.4, «Pendientes»), ADR-004, ADR-015 y ADR-016.
> Etiquetas: **verificado** (con URL o consulta al registro, fecha 25-nov-2026) o **pendiente**. Nada se cita de memoria sin marcarlo.

## 1. Fuentes consultadas (25-nov-2026)
| Fuente | URL |
|---|---|
| Registro npm (metadatos completos: `dist-tags`, `time`, `license`, deps) | `https://registry.npmjs.org/<paquete>` |
| Política de uso de Nominatim | https://operations.osmfoundation.org/policies/nominatim/ (la página no tiene fecha de revisión) |
| Copyright de OSM | https://www.openstreetmap.org/copyright |
| Guía de atribución de la OSMF | https://osmfoundation.org/wiki/Licence/Attribution_Guidelines |
| Términos de Natural Earth | https://www.naturalearthdata.com/about/terms-of-use/ |
| Licencia de Font Awesome Free | https://raw.githubusercontent.com/FortAwesome/Font-Awesome/7.x/LICENSE.txt |
| LICENSE de Lucide | https://github.com/lucide-icons/lucide/blob/main/LICENSE |
| LICENSE de world-atlas | https://raw.githubusercontent.com/topojson/world-atlas/master/LICENSE |
| OFL de Inter | https://raw.githubusercontent.com/rsms/inter/master/LICENSE.txt |
| OFL de Rubik | https://raw.githubusercontent.com/googlefonts/rubik/main/OFL.txt |
| Sin contenido útil → **pendiente** | https://fontawesome.com/license/free, https://fonts.google.com/specimen/Rubik/license |

## 2. Tabla de dependencias
Criterio de versión: **última estable publicada hace ≥ 14 días**. Si la última es más reciente, se propone la anterior que cumpla ese plazo. Plan V1 común a todas: npm + lockfile, versión exacta (sin `^`), autoalojado en el build y sin CDN (ADR-016).

| Paquete npm | Última estable (fecha) | Versión exacta propuesta | Licencia SPDX | Obligaciones | Hoy (legacy) → V1 |
|---|---|---|---|---|---|
| `d3-geo` | 3.1.2 (2026-11-03) **verificado** | 3.1.2 | ISC **verificado** | Mantener el aviso de copyright y la licencia en la distribución | `d3@7` en jsDelivr (+3 respaldos de CDN) → módulo suelto |
| `d3-selection` | 3.0.1 (2026-11-03) **verificado** | 3.0.1 | ISC **verificado** | Ídem | Ídem |
| `d3-zoom` | 3.0.1 (2026-11-03) **verificado** | 3.0.1 | ISC **verificado** | Ídem. Arrastra `d3-dispatch`, `d3-transition`, `d3-interpolate` y `d3-drag` (rangos amplios) | Ídem |
| `d3-drag` | 3.0.1 (2026-11-03) **verificado** | 3.0.1 | ISC **verificado** | Ídem | Ídem |
| `d3` (bundle completo) | 7.9.2 (2026-11-03). La anterior, 7.9.1, es del mismo día; 7.9.0 es de 2024-03-12 **verificado** | **No instalar**: solo módulos (ADR-004) | ISC **verificado** | — | Desaparece |
| Transitivas de D3 (`d3-array`, `d3-dispatch`, `d3-transition`, `d3-interpolate`…) | Fijadas por el lockfile en S04 **verificado**: `d3-array` 3.2.5, `d3-color` 3.1.1, `d3-dispatch` 3.0.2, `d3-drag` 3.0.1, `d3-ease` 3.0.2, `d3-interpolate` 3.0.2, `d3-timer` 3.0.2, `d3-transition` 3.0.2 (directa) e `internmap` 2.0.3 | La del lockfile | ISC, salvo `d3-ease`, que es **BSD-3-Clause** **verificado** | Ídem; `d3-ease` exige conservar su aviso BSD-3-Clause | — |
| `topojson-client` | 3.1.0 (2019-11-06) **verificado** | 3.1.0 | ISC **verificado** | Ídem. Depende de `commander@2` (solo para la CLI; 2.20.3, MIT **verificado**; no entra en el bundle) | jsDelivr `@3`; el respaldo carga **`topojson` 3.0.2** (otro paquete) → solo `topojson-client` |
| `world-atlas` (`countries-110m.json`) | 2.0.2 (2019-09-05) **verificado** | 2.0.2 | ISC, © 2013-2019 Michael Bostock **verificado** | Aviso ISC. Los datos son Natural Earth **4.1.0** (README) **verificado** | `fetch` a jsDelivr `@2` → asset copiado al build (`/atlas/countries-110m.json`, S04) y precacheado por el SW (S07) |
| Natural Earth (datos) | 4.1.0 dentro de world-atlas **verificado** | — | Dominio público (sin SPDX; `CC0`/PD a efectos prácticos) **verificado** | Atribución **no obligatoria** («Crediting the authors is unnecessary»). Cita sugerida: «Made with Natural Earth» **verificado** | — |
| `maplibre-gl` (solo si gana el spike de ADR-004) | 6.19.0 (2026-11-17) **verificado** | 6.17.0 (2026-11-07), que cumple `^6.11.2` de ng-mapcn | BSD-3-Clause **verificado** | Aviso de copyright y licencia en la distribución; prohibido usar el nombre del autor para promocionar | No existe → chunk lazy de planning, build CSP + worker autoalojado (existencia del build CSP en v6: **pendiente**) |
| `ng-mapcn` (ídem) | 22.0.0-beta.9 (2026-10-31), **beta** (solo existe `beta`/`latest` = beta) **verificado** | 22.0.0-beta.9 | MIT **verificado** | Aviso MIT. Peers: `@angular/core ^22`, `@angular/cdk ^22`, `terra-draw ^1.37`, `terra-draw-maplibre-gl-adapter ^1.5`, `rxjs` **verificado** | No existe → solo vía `zard-cli add map` |
| `@fortawesome/fontawesome-free` | 7.3.1 (2026-07-15) **verificado** | **No usar en V1** | `(CC-BY-4.0 AND OFL-1.1 AND MIT)` **verificado** | Iconos CC BY 4.0 (exige atribución), fuentes OFL-1.1, código MIT. La atribución se cumple **sin quitar los comentarios embebidos**. Los iconos de marca son marcas registradas **verificado** | cdnjs 6.4.0 (CSS + webfonts) → se sustituye por Lucide |
| `@ng-icons/core` | 36.1.0 (2026-09-25) **verificado** | 36.1.0 | MIT **verificado** | Aviso MIT. Peer `@angular/core >=22` **verificado** | — → previsto (ADR-016) |
| `@ng-icons/lucide` | 36.1.0 (2026-09-25) **verificado** | 36.1.0 | ISC **verificado** | Lleva los SVG de Lucide: avisos ISC de Lucide y MIT de Feather. Versión de Lucide incluida: **pendiente** | — → previsto |
| `lucide` / `lucide-static` (referencia, no se instala) | 1.80.0 (2026-11-25, publica a diario) **verificado** | No instalar: basta `@ng-icons/lucide` | ISC, © Lucide Icons and Contributors; iconos derivados de Feather bajo MIT, © 2013-present Cole Bemis **verificado** | Incluir los dos avisos en THIRD-PARTY | — |
| `@fontsource-variable/inter` | 5.3.0 (2026-07-19) **verificado** | 5.3.0 | OFL-1.1 **verificado** (npm); © 2016 The Inter Project Authors **verificado** | Cada copia debe llevar el copyright y la licencia; no venderla sola; no usar Reserved Font Names en versiones modificadas (Inter no declara ninguna) **verificado** | Google Fonts CSS → npm, woff2 en el bundle |
| `@fontsource-variable/rubik` | 5.3.0 (2026-07-19) **verificado** | 5.3.0 | OFL-1.1 **verificado**; © 2015 The Rubik Project Authors, sin RFN **verificado** | Ídem | Ídem |
| Alternativa estática: `@fontsource/inter` y `@fontsource/rubik` | 5.3.0 (2026-07-19) **verificado** | Solo si no se usa la variable | OFL-1.1 **verificado** | Ídem | Ídem |

Notas:
- Que el paquete Fontsource incluya el archivo LICENSE/OFL dentro del tarball: **pendiente** (comprobar en `node_modules` en S01).
- Que d3 7.9.1/7.9.2 y sus módulos 3.x.1 de noviembre de 2026 no cambien la API: **pendiente**. Hay que revisar el changelog y los releases de GitHub antes de fijarlas; si hay dudas, fijar 3.1.1/3.0.0 (las anteriores, también **pendiente**).

## 3. Nominatim (geocodificación pública)

### 3.1 Política de uso (resumen fiel, **verificado** en https://operations.osmfoundation.org/policies/nominatim/)
- **Frecuencia:** «an absolute maximum of 1 request per second». El límite es por aplicación, **no por usuario**. Los scripts de más de un día o periódicos tienen un límite de 4 peticiones/min.
- **Identificación:** un «valid HTTP Referer or User-Agent identifying the application». No valen los User-Agent por defecto de las librerías.
- **Caché:** los resultados «must be cached» en el lado del cliente. Se recomienda un proxy con caché.
- **Autocompletado / búsqueda al teclear:** prohibido. No se puede implementar en el cliente usando la API.
- **Uso masivo/comercial:** el bulk está desaconsejado (solo trabajos puntuales, de un hilo y una máquina). Prohibido revender resultados. Un servicio cuya función principal sea geocodificar debe montar su propia instancia. La política puede cambiar sin aviso.
- **Otros:**
  - la aplicación debe poder **desactivarse a petición de la OSMF sin actualizar el software**;
  - prohibidas las consultas sistemáticas y el scraping de páginas de detalle;
  - **no enviar datos personales ni confidenciales**;
  - el código generado por LLM debe cumplir la política, y quien sugiera el servicio debe enlazar la política.
  - El incumplimiento supone baneo.
- **Atribución:** se debe mostrar de forma clara y adaptada al medio. Los datos son ODbL.

### 3.2 Atribución OSM/ODbL (**verificado**)
- Licencia ODbL 1.0 (https://www.openstreetmap.org/copyright).
- En mapas, la atribución va a «OpenStreetMap». Se admiten «© OpenStreetMap contributors» y «© OpenStreetMap». Debe quedar claro que es ODbL, por ejemplo enlazando a `https://www.openstreetmap.org/copyright`; si la atribución se colapsa, tiene que poder encontrarse (botón «(i)» o «Acerca de»). Fuente: Attribution Guidelines.
- «Geocoders that use OpenStreetMap data must credit OpenStreetMap», y también las apps que incorporan un geocodificador. No hace falta atribuir cada resultado si no se forma una base derivada.
- Texto exacto de la Geocoding Guideline específica: **pendiente**.

### 3.3 Cumplimiento del legacy (contraste con 02 §4.2)
| Requisito | Legacy | Estado |
|---|---|---|
| ≤ 1 petición/s | Sin throttle ni debounce | **No cumple** (puede superarse con Enter repetido) |
| Identificación | `fetch` sin cabeceras; el navegador envía el Referer según su política por defecto | Probable cumplimiento solo por el origen del Referer (interpretación, **pendiente** de captura de red) |
| Caché | Ninguna | **No cumple** |
| Sin búsqueda al teclear | Solo al pulsar Buscar/Enter; al teclear filtra `POPULAR_CITIES` en local | **Cumple** |
| Atribución visible | Ninguna («OpenStreetMap» solo en un `title` y en un mensaje vacío) | **No cumple** |
| Desactivable sin actualizar | No | **No cumple** |
| Sin datos personales | Envía la consulta libre (destinos) | Riesgo bajo; requiere el aviso de privacidad de ADR-015 |

### 3.4 Requisitos para `NominatimGeocoder` (V1, alineado con ADR-015)
1. **Throttle global** de ≤ 1 petición/s por pestaña. Como el límite es por aplicación, el volumen total de usuarios importa; ver la pregunta abierta P3.
2. **Caché obligatoria**: memoria + IndexedDB, con clave en la consulta normalizada + `accept-language`. TTL propuesto: 30 días (**pendiente** de que lo decida el PO).
3. **Sin búsqueda al teclear**: solo con acción explícita. Al teclear, únicamente `PopularCitiesGeocoder` local.
4. **Identificación**: el navegador no permite fijar `User-Agent` en `fetch` (interpretación, **pendiente**). Se usa el Referer: `Referrer-Policy: strict-origin-when-cross-origin` (ADR-016) envía el **origen** de la app, que la identifica. Opcional: el parámetro `email=` de la API, pero ADR-015 lo descarta para no enviar identificadores personales.
5. **Kill switch remoto**: una flag en un JSON estático del propio origen (`/config/features.json`, sin caché del SW o con revalidación) que desactive Nominatim sin publicar una versión nueva.
6. **Atribución** «© OpenStreetMap contributors», enlazada a `https://www.openstreetmap.org/copyright`, junto al buscador y en «Acerca de».
7. `AbortController`, timeout, comprobación de `res.ok`, `limit` ≤ 6, `accept-language=es`; los resultados se pintan solo con plantillas de Angular (cierra el XSS l. 7439).
8. CSP `connect-src 'self' https://nominatim.openstreetmap.org`.

## 4. Atribuciones obligatorias en la UI / «Acerca de»
| Qué | Dónde | Texto | Estado |
|---|---|---|---|
| OSM (Nominatim) | Junto al buscador de ciudades + «Acerca de» | «Búsqueda: © OpenStreetMap contributors (ODbL)» con enlace a `/copyright` | **Obligatorio**, verificado |
| Natural Earth | «Acerca de» (opcional) | «Made with Natural Earth» | Recomendado, no obligatorio, verificado |
| Licencias de software (ISC, MIT, BSD-3, OFL) | «Acerca de → Licencias de terceros» + archivo `3rdpartylicenses.txt` | Aviso de copyright + licencia de cada paquete | Obligatorio por cada licencia, verificado |
| Fuentes Inter y Rubik | Ídem | Copyright + texto OFL-1.1 | Obligatorio, verificado |
| Lucide / Feather | Ídem | ISC (Lucide) + MIT (Feather) | Obligatorio, verificado |
| Carto/OSM en teselas | Solo si algún día hay mapa base (ADR nuevo) | — | Fuera de V1 |

## 5. Plan de empaquetado (V1)
1. **S01**:
   - fijar versiones exactas en `package.json` (`save-exact`) y commitear el lockfile;
   - instalar `@fontsource-variable/inter`, `@fontsource-variable/rubik`, `@ng-icons/core` y `@ng-icons/lucide`;
   - quitar Google Fonts, cdnjs y jsDelivr;
   - fuentes con `font-display: swap`, solo el subset `latin` + `latin-ext`.
2. **S04** (mapa, tras el spike de ADR-004): `d3-geo`, `d3-selection`, `d3-zoom`, `d3-drag` y `topojson-client` como imports ES en el chunk lazy de planning.
   - `world-atlas/countries-110m.json` se copia a `assets` con `angular.json > assets` (glob desde `node_modules/world-atlas`) y se precachea en el SW.
   - Al ir como asset, Angular **no** incluye `world-atlas` en `3rdpartylicenses.txt` (solo recoge los paquetes del grafo JS). Su aviso ISC se añade a mano en la pantalla de licencias de S07 o con un paso de build (second review de S04, m3).
   - Si gana Zard Map: `maplibre-gl` y `ng-mapcn` con versión exacta, más el worker CSP copiado a `assets`.
3. **Licencias**: build con `extractLicenses: true` (Angular genera `3rdpartylicenses.txt`; **pendiente** de verificar que incluye las fuentes y el JSON copiado como asset). Generar además una página «Licencias» a partir de él.
4. **CI**:
   - `license-checker` o equivalente con lista permitida: MIT, ISC, BSD-2/3-Clause, OFL-1.1, CC-BY-4.0, 0BSD, Apache-2.0;
   - fallar si aparece GPL/AGPL/SSPL o una licencia desconocida;
   - Renovate/Dependabot con `minimumReleaseAge` de 14 días.
5. **Iconos de transporte** en mapa y PNG: `<path>` SVG de Lucide inline en el SVG del mapa, nunca glyphs de fuente (corrige los recuadros vacíos del PNG, 02 §5.4).

## 6. Exportadores del legacy (sin dependencias externas: confirmado por 02 §5.4)
| Exportador | Técnica | Riesgo en V1 |
|---|---|---|
| Word (`.doc`) | HTML + BOM, `application/msword` | No es DOCX. Word muestra un aviso de formato y extensión (interpretación, **pendiente** de probar). Con plantilla con escape no hay XSS. Sin dependencias |
| PDF | `window.open` + `document.write` + script inline con `window.print()` | **Choca con ADR-016**: `document.write` está prohibido por lint, y en una ventana `about:blank` heredada la CSP `script-src 'self'` bloquearía el script inline (interpretación, **pendiente** de probar). Sustituir por una ruta interna `/report/print` con CSS `@media print` |
| HTML | Descarga del mismo HTML | Contiene datos personales; el HTML debe salir escapado. Si se abre fuera de la app no aplica la CSP |
| PNG del mapa | SVG → `XMLSerializer` → `Image` → canvas | Los glyphs de Font Awesome no se rasterizan → hay que usar paths. Fondo fijo `#020617`. Con MapLibre haría falta `preserveDrawingBuffer` (ADR-004 S6) |

## 7. Riesgos
1. **d3 7.9.1/7.9.2 y módulos x.y.1** publicados el 3-nov-2026, tras 2,5 años sin versiones: posible cambio de build o exports. Revisar antes de fijar.
2. **Angular ≥ 22** obligatorio para `ng-mapcn` y `@ng-icons/*` 36.x. Si el proyecto arranca en Angular 20/21, hay que usar una major anterior de `@ng-icons` (compatibilidad **pendiente**) o subir Angular.
3. `ng-mapcn` solo publica **beta**: riesgo de cambios incompatibles o abandono (ya está en ADR-004).
4. `topojson-client` y `world-atlas` sin versiones desde 2019. Son estables, pero sus datos son Natural Earth 4.1.0: fronteras o nombres desactualizados o disputados (impacto **pendiente**).
5. Nominatim: el límite es **por aplicación**. Con muchos usuarios, cada pestaña puede respetar 1/s y aun así la app en conjunto superarlo → riesgo de baneo. La caché y el kill switch lo mitigan; el proxy queda para V2.
6. `lucide` publica a diario: hay que fijar la versión de `@ng-icons/lucide` y no depender de `lucide` directo.
7. Font Awesome Free: si se mantuviera, CC BY 4.0 exige conservar la atribución embebida, y los iconos de marca tienen restricciones de marca registrada.

## 8. Preguntas abiertas para el PO
- P1. ¿En qué versión de Angular arranca V1? Si es menor que 22, no son compatibles ni `ng-mapcn` ni `@ng-icons` 36.
- P2. ¿Se acepta Nominatim público directo desde el cliente en V1 (T-Q10), con throttle, caché, kill switch y atribución? ¿O se adelanta el proxy?
- P3. Volumen esperado de usuarios y búsquedas al día. ¿Es Traveler un producto comercial? (afecta a Nominatim y a Carto).
- P4. TTL de la caché de geocodificación (propuesto: 30 días) y texto del aviso de privacidad.
- P5. ¿Se mantiene la exportación «Word» como HTML `.doc`, o se pide DOCX real (lo que añadiría una dependencia)?
- P6. ¿Se acepta Natural Earth 4.1.0 (world-atlas 2.0.2), o se pide generar un atlas con Natural Earth reciente (nuevo pipeline de build)?
- P7. ¿Fuentes variables (`@fontsource-variable`) o estáticas con pesos limitados (400–700 / 500–800)?

## Pendientes / no verificado
- Fechas y cambios de las transitivas de D3. Licencia de `commander@2`.
- Versión de Lucide incluida en `@ng-icons/lucide` 36.1.0.
- Que los tarballs de Fontsource incluyan el OFL.
- Build CSP de `maplibre-gl` 6.x.
- Texto de la Geocoding Guideline de la OSMF.
- Comportamiento real de `.doc`, del PDF bajo CSP y del Referer enviado (no se ejecutó la app).
- Las páginas fontawesome.com/license/free y Google Fonts/Rubik no devolvieron contenido.
