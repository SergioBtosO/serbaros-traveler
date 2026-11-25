# ADR-017: Adjuntos binarios (portadas, fotos, recibos) como Blob tras `FileStorage`

- **Estado:** Aceptado por el PO el 25-nov-2026 (decisión D-19). Ver `docs/agent-work/S00-decisiones-po.md`.

## Contexto
Portadas (1280×800, JPEG 0,8), fotos (960 px, 0,72) y recibos (`image/*`, `.pdf`, sin límite ni compresión) se guardan como dataURL dentro del almacén JSON. Si se llena la cuota, se borran portadas en silencio (01 RN-07/50/64, 02 §5.3).

## Decisión
- El puerto `FileStorage` (`put`, `get`, `delete`, `usage`) se implementa sobre la tabla `files` de IndexedDB, que guarda Blobs. Las entidades solo guardan `FileRef`.
- El puerto `ImageCompressor` usa canvas u `OffscreenCanvas`. Los parámetros de partida son los del legacy (1280×800 / 0,8 y 960 / 0,72) y son configurables.
- Límites propuestos, pendientes del PO:
  - portada y foto: entrada ≤ 15 MB, salida comprimida;
  - recibo: `image/jpeg|png|webp|application/pdf`, ≤ 5 MB; las imágenes se comprimen y los PDF no.
- MIME verificado por magic bytes.
- Error de cuota: mensaje visible con opciones (exportar, revisar adjuntos grandes). **Nunca hay borrado automático.** Se usa `navigator.storage.persist()` y `estimate()` desde el adaptador.
- Al borrar una entidad se borran sus blobs en la misma transacción (cascada por `tripId`).
- Los recibos ahora sí se pueden ver (el legacy los escribía sin mostrarlos).

## Alternativas
1. Mantener las dataURL en los registros: inflan cada lectura y escritura.
2. OPFS: menos maduro en Safari y en WebView.

## Consecuencias
- (+) Sin pérdida silenciosa y con menos memoria.
- (−) El export tiene que serializar los blobs (base64) si el usuario incluye los adjuntos.

## Requiere aprobación del PO
**Sí**: límites, tipos, retención e inclusión en el respaldo (F-Q12, T-Q5).
