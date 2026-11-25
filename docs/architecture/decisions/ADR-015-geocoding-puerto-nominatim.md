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

## Alternativas
1. Proxy propio: queda para V2 como adaptador nuevo.
2. Proveedor comercial: coste y claves en el cliente.
3. Solo catálogo local: pierde funcionalidad.

## Consecuencias
- (+) Cumplimiento de la política, intercambiable y testeable.
- (−) La búsqueda online no funciona offline.

## Requiere aprobación del PO
**Sí**: si se acepta Nominatim público directo desde el cliente en V1 (T-Q10) y el texto del aviso de privacidad.
