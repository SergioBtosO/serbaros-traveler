# ADR-016: Renderizado seguro, saneamiento, CSP y dependencias autoalojadas

- **Estado:** Aceptado por el PO el 25-nov-2026 (decisión D-19; motor de mapa D3 en V1 fijado en D-10). Ver `docs/agent-work/S00-decisiones-po.md`.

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
- CSP mínima: `default-src 'self'; script-src 'self'; style-src 'self'` (más lo que exija Angular o Zard, verificado en S01); `img-src 'self' blob: data:`; `connect-src 'self' https://nominatim.openstreetmap.org`; `worker-src 'self'`; sin hosts de teselas; `object-src 'none'`; `base-uri 'self'`; `frame-ancestors 'none'`. Se configura en las cabeceras del hosting.
- Las dependencias (D3 + topojson-client según ADR-004/D-10; world-atlas; fuentes Inter/Rubik; iconos `@ng-icons/lucide`) van por npm con lockfile y se autoalojan. No hay CDN, así que el SRI no aplica.

## Alternativas
1. Portar `escapeHtml` corregido: frágil.
2. DOMPurify sobre `innerHTML`: solo si en el futuro hiciera falta HTML enriquecido.

## Consecuencias
- (+) Se cierran todas las rutas XSS conocidas y desaparecen los terceros pasivos.
- (−) Algunas cosas de Angular y Zard pueden exigir ajustar la CSP (por ejemplo los estilos inline); se verifica en S01.

## Verificación en S01 (25-nov-2026)
Se comprobó con Playwright contra el build de producción servido con la CSP (`e2e/smoke.spec.ts`, `tools/serve-dist.mjs`). Hay una sola fuente de la política: `tools/csp.mjs`, que se reutilizará para las cabeceras del hosting en S07.
- **`script-src 'self'` se mantiene.** El CSS crítico incrustado de Angular (`inlineCritical`) añadía un `<script>` y un `<style>` en línea, así que se desactiva en `angular.json` (ADR-021). El tema se aplica antes del primer pintado con un script **externo**, `theme-boot.js`, que vive en `profile/infrastructure/theme` (DR-13).
- **`style-src` necesita `'unsafe-inline'`.** Angular (estilos de componentes), `@angular/cdk` (overlay) y Zard inyectan elementos `<style>` y atributos `style` en tiempo de ejecución. Un nonce exigiría un servidor que lo genere en cada petición, lo que no encaja con un hosting estático. Además, los nonces no cubren los atributos `style`.
- **Riesgo aceptado:** con `'unsafe-inline'` solo en estilos, alguien podría inyectar CSS, pero no ejecutar scripts. La mitigación principal sigue siendo DR-12: no hay HTML de usuario en el DOM.
- Política resultante: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' blob: https://nominatim.openstreetmap.org; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`.
- La E2E falla si aparece cualquier violación de CSP o un error de consola.

## Requiere aprobación del PO
**No**.

## Ajuste en S05 (TV1-034, 29-nov-2026)
- **`connect-src` añade `blob:`.** Cuando un `<img>` con una URL `blob:` de `FileStorage` no se puede decodificar (adjunto dañado), Chrome hace una petición a esa URL que cuenta como `connect-src` y la CSP la bloqueaba con un error en consola (lo detectó `e2e/photos.spec.ts`). Una URL `blob:` solo puede apuntar a datos creados por el propio origen, así que no abre ningún host externo. El compresor, además, ya no usa `<img>` como alternativa si existe `createImageBitmap`.

## Cierre en S07 (TV1-040b, D-59, 03-dic-2026)
- Configurado `netlify.toml` en la raíz con `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Cache-Control: no-cache, no-store, must-revalidate` en `/index.html`, `/ngsw.json`, `/ngsw-worker.js`, `/manifest.webmanifest` y `/config/features.json`, y fallback SPA `/* -> /index.html`.
- Añadido `app/tools/check-netlify-csp.mjs` para verificar la coincidencia exacta entre `netlify.toml` y `app/tools/csp.mjs`.
