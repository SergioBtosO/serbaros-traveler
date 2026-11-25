# ADR-016: Renderizado seguro, saneamiento, CSP y dependencias autoalojadas

- **Estado:** Aceptado por el PO el 25-nov-2026 (decisión D-19). Ver `docs/agent-work/S00-decisiones-po.md`.

## Contexto
El informe 02 §7.1 describe:
- XSS almacenado por `innerHTML` y atributos (l. 7119, 7439, 9224, 12062, 13005);
- XSS reflejado (l. 7497);
- `escapeHtml` sin `'`;
- URLs de reserva sin validar el esquema;
- impresión con `document.write` en una ventana que hereda el origen;
- sin CSP ni SRI, con tres CDN.

## Decisión
- Solo plantillas de Angular. Prohibido por lint (DR-12): `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `bypassSecurityTrust*`. Las excepciones requieren revisión.
- Las URLs de usuario se modelan como VO `SafeUrl` (solo `http(s):`) en el dominio, en la importación y en los formularios.
- Las imágenes se sirven siempre como `blob:` desde `FileStorage`. Nunca se usa una dataURL importada dentro de `style`.
- Informes: builder HTML con escape obligatorio y tests de inyección. La impresión se hace desde una ruta interna con CSS de impresión.
- CSP mínima: `default-src 'self'; script-src 'self'; style-src 'self'` (más lo que exija Angular o Zard, verificado en S01); `img-src 'self' blob: data:`; `connect-src 'self' https://nominatim.openstreetmap.org`; `worker-src 'self'` (si se adopta MapLibre, su build CSP con el worker autoalojado; sin `blob:`); sin hosts de teselas; `object-src 'none'`; `base-uri 'self'`; `frame-ancestors 'none'`. Se configura en las cabeceras del hosting.
- Las dependencias (motor de mapa según ADR-004: D3 + topojson-client, o `ng-mapcn` + `maplibre-gl` con versión exacta; atlas; fuentes Inter/Rubik; iconos `@ng-icons/lucide`) van por npm con lockfile y se autoalojan. No hay CDN, así que el SRI no aplica.

## Alternativas
1. Portar `escapeHtml` corregido: frágil.
2. DOMPurify sobre `innerHTML`: solo si en el futuro hiciera falta HTML enriquecido.

## Consecuencias
- (+) Se cierran todas las rutas XSS conocidas y desaparecen los terceros pasivos.
- (−) Algunas cosas de Angular y Zard pueden exigir ajustar la CSP (por ejemplo los estilos inline); se verifica en S01.

## Requiere aprobación del PO
**No**.
