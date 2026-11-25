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
