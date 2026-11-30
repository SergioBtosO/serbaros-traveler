# ADR-017: Adjuntos binarios (portadas, fotos, recibos) como Blob tras `FileStorage`

- **Estado:** Aceptado por el PO el 25-nov-2026 (decisión D-19). Ver `docs/agent-work/S00-decisiones-po.md`.
- **Implementado:** S05, TV1-034 (PR #46, 29-nov-2026). El PO aprobó los límites y la exclusión del respaldo en D-27 (S03, `docs/agent-work/S03-decisiones-po.md`). Ver «Implementación (S05, TV1-034)».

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
**Sí**: límites, tipos, retención e inclusión en el respaldo (F-Q12, T-Q5). Resuelto en D-27 (S03): entrada de portadas y fotos ≤ 15 MB, recibos ≤ 5 MB (`image/jpeg|png|webp|application/pdf`, por magic bytes) y respaldo sin adjuntos por defecto, con casilla para incluirlos.

## Implementación (S05, TV1-034)
Las rutas son relativas a `app/src/app/`. Las firmas de los puertos `FileStorage` e `ImageCompressor` no cambiaron respecto al arranque de S05.

### `FileStorage` → `IndexedDbFileStorage` (`shared/infrastructure/files/`)
- Guarda el `Blob` en la tabla `files` (`id`, `tripId`, `mimeType`, `sizeBytes`, `blob`, `createdAt`). Las entidades guardan solo el `FileRef`.
- Tipo real por magic bytes (`mime-sniffer.ts`: JPEG, PNG, WebP, PDF). El MIME declarado tiene que coincidir con el real: si no, `FILE_MIME_MISMATCH`.
- Topes de D-27 en `file-limits.ts`: 15 MB para imágenes y 5 MB para PDF (`FILE_TOO_LARGE`).
- Cuota (D1c-1):
  - Antes de escribir consulta `navigator.storage.estimate()` y deja 1 MB de margen.
  - Llama a `persist()` una vez.
  - Traduce el `QuotaExceededError`, tanto el directo como el que Dexie envuelve en `inner` al confirmar la transacción.
  - En los tres casos el error es `FILE_QUOTA_EXCEEDED`. **Nunca borra nada para hacer sitio.**
- Errores tipados: `FileStorageError` con `code` estable (`FILE_MIME_NOT_ALLOWED`, `FILE_MIME_MISMATCH`, `FILE_TOO_LARGE`, `FILE_QUOTA_EXCEEDED`, `FILE_STORAGE_UNAVAILABLE`, `IMAGE_TOO_MANY_PIXELS`, `IMAGE_DECODE_FAILED`). Application los lee por `code`, sin importar infrastructure.
- El mensaje de cuota de la portada dice «No se ha borrado nada» y propone exportar un respaldo o quitar adjuntos grandes.
- `put` y `delete` pueden ir dentro de `TransactionRunner.run`: lo que no es de IndexedDB (leer la cabecera, `navigator.storage`) se espera con `Dexie.waitFor` (`awaitOutsideIndexedDb`, en `shared/infrastructure/db/files-tables.ts`). Si la transacción se deshace, el binario también.
- Contrato reutilizable en `shared/infrastructure/files/testing/file-storage-contract.ts`. Lo pasan `IndexedDbFileStorage` (fake-indexeddb) e `InMemoryFileStorage`.

### `ImageCompressor` → `CanvasImageCompressor` + `BrowserImageCodec`
- Perfiles de `IMAGE_PROFILES`:
  - portada: 1280×800 con calidad 0,8, el formato legacy (3000×2000 queda en 1200×800);
  - foto: 960 px de lado largo con calidad 0,72 (RN-50).
- Decodifica con `createImageBitmap` (`imageOrientation: 'from-image'`) y codifica con `OffscreenCanvas` o `<canvas>`. Solo recurre a `<img>` si no existe `createImageBitmap`.
- **Siempre recomprime a JPEG**, así que quita EXIF y GPS. Rellena la transparencia de blanco y no amplía.
- Antes de decodificar lee el ancho y el alto de la cabecera (PNG, JPEG y WebP) y rechaza más de 50 MP (`IMAGE_TOO_MANY_PIXELS`). Lo vuelve a comprobar después de decodificar.
- Si no puede decodificar o codificar, el error es `IMAGE_DECODE_FAILED`.
- Los PDF no pasan por el compresor. Los recibos (S06) usarán `FileStorage` directamente, con el tope de 5 MB.

### Pintar adjuntos (ADR-016)
- `shared/ui/lightbox/`:
  - `LightboxComponent` sobre `<z-dialog>`: foco atrapado, Esc y devolución del foco, navegación con ← → Inicio Fin, `alt` obligatorio y anuncio de la posición.
  - `BlobImageComponent`, la imagen decorativa de tarjetas y cabeceras.
- `ObjectUrls` (un proveedor por componente) crea las URL `blob:` y las revoca al cambiar de imagen y al destruirse el componente. Una URL creada después de destruirlo se revoca en el acto.
- `isSafeImageUrl` solo admite `blob:` del propio origen y recursos `http(s)` del propio origen. Nunca `data:` importadas, `javascript:` ni hosts ajenos. Sin `[innerHTML]`.
- CSP: `img-src` ya tenía `blob:`. En S05 se añadió `blob:` a `connect-src`, porque Chrome lo usa al fallar un `<img>` con URL `blob:` dañada (ADR-016, «Ajuste en S05»).

### Portada del viaje (RN-07)
- `SetTripCover` (`features/trips/application/set-trip-cover.use-case.ts`):
  - `prepare` comprime al elegir la imagen, fuera de la transacción.
  - `execute` guarda en una transacción el binario, el `FileRef`, la versión del viaje (O2) y el borrado de la portada anterior.
  - No borra una portada que otro viaje siga usando.
- `GetTripCoverQuery` (`execute(trip)` y `byId`) se exporta en la public-api de trips.
- La portada se ve en el formulario M02 (con el lightbox), en la cabecera de la tarjeta de Mis viajes (puerto `TripCoverSource` de reporting) y como banner del espacio del viaje.
- Cascada: `DexieTripScopedDataEraser` borra `files` por `tripId`. `DuplicateTrip` copia el binario con `fileId` y `tripId` nuevos, así que el duplicado conserva su portada al borrar el original.

### Respaldo
- El export V1 sale sin adjuntos por defecto (`cover: null` / `coverImage: ''`, D-27).
- Casilla «Incluir portadas, fotos y recibos» (S05-export, PR #50, D-46; detalle en la adenda S05 de ADR-005):
  - Las fotos de las experiencias de V1 van incrustadas como data URL (`photoData`) en el respaldo nativo v6.
  - Al importar pasan por `FileStorage` con los topes de D-27. Una foto que no los cumple se omite con `ATTACHMENT_DROPPED` y el resto se importa.
  - Los snapshots locales llevan solo la referencia; al restaurarlos se vuelve a guardar el blob del dispositivo.
  - /respaldo avisa del tamaño con la casilla marcada y alerta si el archivo pasa de los 50 MB que admite la importación.
- La portada de V1 (`Trip.cover`) sigue el mismo patrón desde S06 (M2; detalle en la adenda S06 de ADR-005):
  - Va como `v1.cover` (la referencia) y, con la casilla, `v1.coverData` (la imagen incrustada).
  - Al importar pasa los topes de D-27. Si no los cumple, se omite con `ATTACHMENT_DROPPED` y el viaje se importa igual.
  - Restaurar o reemplazar el viaje vuelve a guardar el blob después de `DeleteTrip`, así que ya no la pierde si el blob sigue en el dispositivo o viene incrustado.
  - Límite: los snapshots llevan solo la referencia (D-46). Si después la portada se cambia, o el viaje se borra o reemplaza, el blob desaparece y restaurar ese snapshot deja el viaje sin portada. /respaldo lo avisa tras restaurar (`ATTACHMENT_DROPPED`). El PO lo aceptó así (**D-52**, 30-nov-2026; ver la adenda S06 de ADR-005).
  - El formulario M02 dice que la portada va en el respaldo si se marca la casilla.
- Si falta cuota al importar con adjuntos incrustados, /respaldo ofrece «Importar sin adjuntos» (S06, m8).

### Mensajes de error (S06)
- Los textos de `FileStorageError` están en un solo módulo del kernel: `shared/kernel/application/file-storage-errors.ts`.
- Por tipo de adjunto (`cover`, `photo`, `receipt`) cambian el nombre, los tipos admitidos y el tope de D-27.
- Busca el código o el `QuotaExceededError` también dentro de los errores que Dexie envuelve (`inner`/`cause`).
- Lo usan `SetTripCover`, la agenda (`photo-errors.ts`, `agenda-labels.ts`) y `ApplyImport`. Finance lo usará para los recibos.

### Evidencia
- Unitarios y de contrato:
  - `shared/infrastructure/files/*.spec.ts`: `indexed-db-file-storage`, `mime-sniffer`, `image-dimensions` y `canvas-image-compressor`;
  - `shared/ui/lightbox/*.spec.ts`;
  - `features/trips/application/set-trip-cover.use-case.spec.ts` y `duplicate-trip.use-case.spec.ts`;
  - `features/reporting/presentation/trip-card.component.spec.ts`.
- E2E: `e2e/photos.spec.ts`, con canvas real y la CSP de producción. Cubre el Blob en IndexedDB, 1200×800, la transparencia en blanco, el lightbox con teclado y foco, los rechazos, el aviso de cuota, la copia del duplicado, la portada en la tarjeta y en la cabecera, y que el `blob:` dañado no viola la CSP.
- Cierre de S05 (rama `chore/S05-cierre`):
  - `SetExperiencePhoto` delega tipo, tamaño y píxeles en `ImageCompressor` y devuelve el código de cada fallo de adjuntos (y `FILE_QUOTA_EXCEEDED` si la cuota llega al confirmar), con mensaje recuperable en `agenda-labels.ts` (M3). Tests en `agenda-use-cases.spec.ts` y `agenda-labels.spec.ts`.
  - La agenda abre sus fotos en `shared/ui/lightbox` con `ObjectUrls` (`AgendaPhotoLightboxComponent`, m4); ya no hay visor propio. Spec `agenda-photo-lightbox.component.spec.ts`.
  - E2E en `e2e/photos.spec.ts`: foto de la experiencia rechazada por magic bytes, guardada, vista en el lightbox con teclado y foco, URL revocada al cerrar, y aviso de cuota conservando la foto anterior.
- Cierre de PR #46: lint, typecheck, arch, 730 unitarios, build (inicial 528,05 kB raw / 131,55 kB transferidos, dentro de ADR-023) y E2E. El CI «App web» del PR salió en verde.

### Pendiente
- Los recibos de finance (S06, RN-64), con el patrón de D-46 y los mensajes del kernel.
- Una vista para revisar los adjuntos grandes cuando falta cuota.
