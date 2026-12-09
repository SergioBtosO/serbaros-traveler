# ADR-008: V1 local-first sin backend, PWA y matriz offline

- **Estado:** Aceptado por el PO el 25-nov-2026, decisión D-08 (PWA instalable y offline). Ver `docs/agent-work/S00-decisiones-po.md`.

## Contexto
Producción no es PWA: manifest 404, sin service worker, y D3 y el atlas vienen de CDN (02 §6). La guía incluye una PWA en S07 (TV1-038). La única red funcional es Nominatim.

## Decisión
- V1 funciona sin backend, con IndexedDB como fuente de verdad.
- PWA con Angular Service Worker: precaché del shell, las librerías (incluido el motor de mapa elegido en ADR-004), el atlas, las fuentes y los iconos (todo autoalojado). El mapa no depende de teselas remotas. Los datos del usuario no se guardan en Cache API.
- Manifest desplegado y alineado con la marca (`theme_color`).
- Matriz offline por feature:
  - todo funciona offline, salvo la búsqueda de Nominatim, que se degrada a la búsqueda local de ciudades populares;
  - la exportación y la impresión funcionan sin red.
- Pruebas de Playwright con el navegador desconectado.

## Alternativas
1. Web sin service worker, como producción: no funciona offline.
2. Workbox personalizado: más control, pero más mantenimiento.

## Consecuencias
- (+) Uso real sin conexión y base para V3.
- (−) Hay que gestionar las actualizaciones del SW y las versiones de la caché.

## Requiere aprobación del PO
**Sí**:
- confirmar PWA instalable y offline en V1 (T-Q9);
- aceptar que la búsqueda online requiere red (T-Q10).

## Implementación en V1 (S07, TV1-038a, 02-dic-2026)

- **Service Worker (`@angular/service-worker` `22.3.0`):** `app/ngsw-config.json` precachea el shell (`app-shell`), el atlas `countries-110m.json`, las fuentes autoalojadas y los iconos de marca (`app-assets`), y deja los chunks diferidos en `lazy` con actualización `prefetch` (`lazy-chunks`). **Cero `dataGroups`**: ni datos de usuario (IndexedDB) ni Nominatim (IndexedDB en `TV1-038b`) ni `/config/features.json` entran en Cache API.
- **Manifest e iconos:** `app/public/manifest.webmanifest` y `/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` copiados del paquete de marca (`docs/brand/assets/web/`), con `display: standalone`, `start_url: "/"`, `scope: "/"`, `background_color: "#09090B"` y `theme_color: "#16233F"`.
- **Actualización (`D-57`):** puerto `AppUpdatePort` y adaptador `SwUpdateAdapter` en `app/src/app/core/app-update/`, conectados al banner `AppUpdateBannerComponent` («Hay una versión nueva disponible · Recargar» y recuperación ante `unrecoverable`). Ninguna capa `domain` o `application` importa `@angular/service-worker`.
- **Marca 2027 (`D-64`, 10-dic-2026):** `app-assets` añade `/brand/**` (dos isotipos PNG, 80,5 KB en total) para que la cabecera y el onboarding se vean sin red tras la primera carga. Son estáticos y no llevan datos del usuario.
- **Matriz offline por funcionalidad:** [`docs/architecture/offline-matrix.md`](../offline-matrix.md).
- **Verificación:** `e2e/pwa.spec.ts` (escritorio y móvil) comprueba el manifest, `navigator.serviceWorker.controller !== null`, ausencia de Nominatim/features en Cache API y navegación completa con `context.setOffline(true)`.
