# ADR-025: La versión actual es la Beta (0.x); la V1 llega con el backend completo

- **Estado:** Aceptado por el PO el 21-dic-2026 (`D-78`).
- **Relacionado con:** ADR-019 (versionado y preparación para sync), ADR-022 (estructura `app/` y `api/`).

## Contexto

La aplicación local-first (web/PWA, sin servidor) se venía llamando «V1» y su candidata estaba numerada `1.0.0`, sin tag ni GitHub Release. El PO decide reservar la V1 para cuando el producto tenga el backend completo.

## Decisión

1. La versión actual se llama **Beta**. Su primer tag es `v0.1.0`.
2. La **V1** (`1.0.0`) es la versión con el backend completo.
3. Numeración en `0.x` (SemVer):
   - `0.1.x`: correcciones.
   - `0.2.0`, `0.3.0`…: funciones nuevas o cambios que afecten a los datos.
   - La versión sube al publicar en producción, no en cada paso a `development` o `staging`.

## No cambia

- Los identificadores `TV1-…` y `TVA-…`: son históricos y se leen como «historias de la Beta».
- Las versiones del esquema local, del formato de respaldo y de los datos heredados.
- El nombre de los archivos y decisiones ya registrados que dicen «V1».

## Equivalencia con la documentación anterior

Donde la documentación anterior dice «V1», se refiere a la Beta. «V2» y «V2.x» designan el trabajo de backend y sincronización previsto.

## Pendiente de decidir

- Si la V1 (`1.0.0`) incluye la sincronización entre dispositivos (lo que antes era «V2.x»).
- Qué número recibe la app móvil (antes «V3»).
- Renombrar las fases en `AGENTS.md`, el roadmap y el backlog.
