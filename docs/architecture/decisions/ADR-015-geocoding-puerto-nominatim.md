# ADR-015: Geocodificación tras el puerto `Geocoder` (Nominatim)

- **Estado:** Aceptado por el PO el 25-nov-2026, decisión D-12 (Nominatim directo cumpliendo la política; proxy en V2). Ver `docs/agent-work/S00-decisiones-po.md`.

## Contexto
El legacy llama a `nominatim.openstreetmap.org/search` con `fetch` directo: sin límite de frecuencia, caché, cancelación, comprobación de `res.ok` ni atribución "© OpenStreetMap contributors". El nombre del resultado entra sin escapar en `innerHTML` (02 §4.2, §7.1). Al escribir solo se filtra `POPULAR_CITIES`; Nominatim se consulta al pulsar Buscar.

## Decisión
- El puerto `Geocoder` (planning/application) devuelve `PlaceCandidate[]` y expone `attribution`.
- `CompositeGeocoder` combina:
  - `PopularCitiesGeocoder`: local, offline, al escribir;
  - `NominatimGeocoder`: solo bajo acción explícita (sin autocompletado), con cola de ≤1 petición/s, `AbortController`, timeout, comprobación de `ok`, caché por consulta normalizada (memoria + IndexedDB con TTL) y `accept-language=es`.
- No se envía correo ni otros identificadores personales.
- Atribución visible en el buscador y en el mapa.
- Aviso de privacidad: la búsqueda se envía a un tercero.
- CSP `connect-src` restringido a ese host. `Referrer-Policy: strict-origin-when-cross-origin`.
- El dominio nunca llama a `Geocoder`. Lo hace el caso de uso `SearchPlacesQuery`.
- Las condiciones de uso de Nominatim se verifican contra la política oficial vigente en S00 (TV1-006).

## Implementación (S04, TV1-027)
- `Geocoder.search(query, scope)` con `scope` `popular` (al escribir, sin red) o `world` (al pulsar «Buscar» o Enter). `SearchPlacesQuery` limpia y recorta la consulta a 120 caracteres y traduce el fallo a `GEOCODER_UNAVAILABLE`. El país del atlas lo resuelve la presentación del mapa (`locateCountry`): por nombre y, si no coincide, por geometría (`geoContains`, legacy `findCountryForCity`).
- `NominatimGeocoder`: cola de una petición por segundo por pestaña, `AbortController` con tiempo máximo de 10 s, comprobación de `ok` y de que la respuesta es una lista, `accept-language=es`, `limit=6`, `credentials: 'omit'` y caché en memoria de las últimas 50 consultas normalizadas.
- El buscador muestra la atribución «© colaboradores de OpenStreetMap» con los resultados del mundo y avisa de que la búsqueda se envía a OpenStreetMap. Los nombres se pintan con interpolación de Angular, nunca con `innerHTML`.
- Los E2E interceptan `nominatim.openstreetmap.org` con `page.route`: no dependen de la red ni mandan tráfico a OSMF.
- **Implementación de caché persistente e interruptor en S07 (`TV1-038b`, 02-dic-2026):**
  - `TravelerDb v7` añade la tabla `geocodeCache` (`queryKey`, índice `expiresAt`) en `PlanningDbTables`.
  - Puerto `GeocodingCache` (`planning/application/geocoding-cache.ts`) + adaptador `DexieGeocodingCache` con TTL de 30 días (`2_592_000_000` ms) medido con `Clock` y purga oportunista de entradas caducadas.
  - Interruptor remoto `app/public/config/features.json` (`{ "nominatimEnabled": true }`), excluido de `ngsw-config.json` y leído con `cache: 'no-store'` por `FetchNominatimFeatureGate`.
  - Si `nominatimEnabled === false` o no hay conexión en una consulta no cacheada, `PlannerStore` degrada a la búsqueda local (`PopularCitiesGeocoder`) con aviso explícito y atribución OSM visible (`e2e/geocoding-offline.spec.ts`).

## Alternativas
1. Proxy propio: queda para V2 como adaptador nuevo.
2. Proveedor comercial: coste y claves en el cliente.
3. Solo catálogo local: pierde funcionalidad.

## Consecuencias
- (+) Cumplimiento de la política, intercambiable y testeable.
- (−) La búsqueda online no funciona offline.

## Requiere aprobación del PO
**Sí**: si se acepta Nominatim público directo desde el cliente en V1 (T-Q10) y el texto del aviso de privacidad.
