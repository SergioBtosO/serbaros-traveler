# ADR-001: Traveler es el único producto; las capacidades de Tracker viven en Planning

- **Estado:** Aceptado por el PO el 25-nov-2026 (decisión D-19). Ver `docs/agent-work/S00-decisiones-po.md`.
- **Fecha:** 2026-11-25

## Contexto
La documentación del 14-nov trataba "Serbaros Tracker" como un producto aparte. La fuente vigente (`legacy/index.html`, `5279957d…`) es una sola SPA. Sus claves y archivos aún llevan el prefijo `tracker` (`serbaros_tracker_multitrip_v4`, `serbaros-tracker-<slug>.json`), y el mapa, los países pintados y las rutas (las capacidades históricas de Tracker) están dentro del Planificador.

## Decisión
- Hay un único producto, **Traveler by Serbaros**, en un único repositorio y una única app Angular.
- Las capacidades de Tracker (países pintados, rutas, km y estadísticas de países) pertenecen al contexto **Planning**, y las agregadas al módulo **Reporting**.
- Los nombres legacy con "tracker" solo se usan en el ACL de lectura (ADR-005/014). Los archivos nuevos se llaman `traveler-…`.

## Alternativas
1. Producto Tracker separado: duplica dominio y datos, y contradice AGENTS.md.
2. Módulo Tracker independiente dentro de la app: crea un límite artificial que no tiene un lenguaje distinto.

## Consecuencias
- (+) Un solo modelo de viaje y un solo backup.
- (−) El nombre de los archivos exportados cambia. El lector acepta los dos prefijos.

## Requiere aprobación del PO
**Sí**: ratificar. También decidir si el preset "Eurotrip" (herencia de Tracker) forma parte del producto (F-Q16, T-Q6).
