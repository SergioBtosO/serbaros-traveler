# Segunda opinión · S05 PR #45 y PR #46 · Traveler by Serbaros

- **Fecha:** 2026-11-29
- **Rol ejecutado (modo solo lectura sobre clon aislado):** `second-reviewer`
- **Referencias auditadas:**
  - **PR #45** en `main`: merge `4e7497b` (`Merge #45: S05 arranque técnico de Reservas y Agenda`, commit `0b53998`, base `34baec8`).
  - **PR #46** en `origin/feature/S05-fotos`: HEAD `28df1af` (`fix(TV1-034): QA, accesibilidad, fugas de blob: y E2E sin Buffer`) sobre base `4e7497b`.

---

## 1. Alcance: commits, PR y archivos revisados

- **PR #45 (`34baec8..4e7497b`):** **89 archivos**, `+2054 / -120` líneas.
  - Infraestructura y kernel S05: `domain-event.ts`, `domain-event-publisher.ts`, `in-process-event-publisher.ts`, `file-storage.ts`, `image-compressor.ts`, `unavailable-file-storage.ts`, `shared-infrastructure.providers.ts`, `ids.ts` (`BookingItemId`, `AgendaEntryId`), `traveler-db.ts` (v5), `bookings-tables.ts`, `agenda-tables.ts`, `files-tables.ts`, `dexie-trip-scoped-data-eraser.ts`.
  - Planning / Trips / Data Portability / Notifications: `route.use-cases.ts` (`SetAgendaRoute`, `DeleteRoute` publicando `AgendaRouteChanged`), `trip-plan.ts`, `agenda-route-plan.query.ts`, `agenda-route-work.ts`, `bookings-agenda-route-work.ts`, `feature-trip-dependents.ts`, `bookings-member-references.ts`, `pending-trip-payload.query.ts`, `pending-payload.providers.ts`, `trips-alert-source.ts`.
  - Esqueletos de `bookings` y `agenda` (`bookings.providers.ts`, `bookings.routes.ts`, `bookings.page.ts`, `agenda.providers.ts`, `agenda.routes.ts`, `agenda.page.ts`, `schedule-item-key.ts`, adaptadores nulos en `infrastructure/null/`, suscriptor `agenda-route-changed.subscriber.ts`) y rutas en `shell.routes.ts` / `trip-workspace.routes.ts`.
  - Documentación: `docs/agent-work/S05-decisiones-po.md`, `docs/agent-work/S05-arranque.md`, `docs/architecture/{architecture-overview,domain-model,hexagonal-architecture}.md`, `docs/functional-specification/parity-matrix.md`.
- **PR #46 (`4e7497b..28df1af`):** **30 archivos**, `+2539 / -75` líneas (**0 documentos** modificados).
  - Adjuntos e imágenes: `shared/infrastructure/files/{file-limits,file-errors,mime-sniffer,image-dimensions,image-codec,canvas-image-compressor,indexed-db-file-storage,storage-estimator}.ts`, contrato y specs (`file-storage-contract.ts`, `indexed-db-file-storage.spec.ts`, `canvas-image-compressor.spec.ts`, `image-dimensions.spec.ts`, `mime-sniffer.spec.ts`), `files-tables.ts`, `shared-infrastructure.providers.ts:48-49` (sustituye `unavailable-file-storage.*`).
  - Visor reutilizable (`shared/ui/lightbox/`): `lightbox.component.{ts,html,css,spec.ts}`, `object-urls.ts`, `safe-image-url.ts`.
  - Portada del viaje (`M02`, `RN-07`): `features/trips/application/set-trip-cover.use-case.{ts,spec.ts}`, `features/trips/presentation/trip-form-dialog.component.{ts,html}`, `app/e2e/photos.spec.ts`.

---

## 2. Checklist de verificación (PR #45 y PR #46)

| Eje de revisión | Estado | Evidencia verificada |
|---|---|---|
| Decisiones PO `D-42..D-45` y `RN-45` | **Verificado** | `S05-decisiones-po.md:12-21`, `domain-model.md:120-166`, `hexagonal-architecture.md:149-174` y `parity-matrix.md:32,85,91-97` recogen `D-42` a `D-45` y dejan explícito que `RN-45` es paridad asumida pendiente del PO. |
| Contratos de arranque S05 (PR #45) | **Verificado** | `BookingsPage` y `AgendaPage` son esqueletos declarativos diferidos (`bookings.routes.ts:4-11`, `agenda.routes.ts:4-11`), compuestos con adaptadores nulos en `shell.routes.ts:30-32`; `SetAgendaRoute`/`DeleteRoute` publican `AgendaRouteChanged` dentro de `TransactionRunner`. |
| Límites hexagonales (`domain`/`application`/`presentation`) | **Verificado con observación (`m2`)** | `npm run arch` (`621` módulos, `2937` dependencias) y `arch:selftest` (`66` infracciones, `29` reglas) con `0` violaciones. `SetTripCover` y `GetTripCoverQuery` se componen temporalmente en `@Component({ providers })` de `TripFormDialogComponent` (`trip-form-dialog.component.ts:86,99-114`) y no en `trips.providers.ts` (`m2`). |
| Upgrade Dexie v4 → v5 sin pérdida (`ADR-005`) | **Verificado** | `traveler-db.ts:89-107` añade en `version(5)` solo las 5 tablas nuevas (`bookingGates`, `bookingItems`, `agendaEntries`, `experiences`, `files`) sin alterar ni transformar v1–v4; verificado en `traveler-db.spec.ts` (`11/11` tests). |
| Revocación de `blob:` y ciclo de vida | **Verificado** | `ObjectUrls` (`object-urls.ts:1-47`) revoca en `revoke()`, `revokeAll()` y `DestroyRef.onDestroy()`, y también si una carga asíncrona termina tras destruir el inyector (`object-urls.ts:27`). `BrowserImageCodec` revoca la URL temporal en `onload` y `onerror` en el respaldo `<img>` (`image-codec.ts:101-115`). |
| Límites de tamaño, dimensiones y MIME (`D-27`, `ADR-017`) | **Verificado** | `mime-sniffer.ts` valida magic bytes (`JPEG`, `PNG`, `WebP`, `PDF`) y rechaza desajuste (`FILE_MIME_MISMATCH`); `file-limits.ts:11-20` fija `15 MB` entrada imagen / `5 MB` recibos / `50 MP`; `readImageDimensions` corta imágenes `> 50 MP` por cabecera antes de decodificar; `CanvasImageCompressor` re-codifica a JPEG (`1280×800` a `0,8` portada, `960 px` a `0,72` foto) incluso en JPEGs pequeños para eliminar EXIF/GPS (`canvas-image-compressor.spec.ts:122-130`). |
| Cuota (`QuotaExceededError` / `D1c-1`) | **Verificado** | `IndexedDbFileStorage.ensureRoomFor` (`indexed-db-file-storage.ts:119-129`) verifica `StorageEstimator.estimate()` con margen de `1 MB`, solicita `persist()` una vez y traduce `QuotaExceededError` (propio o `.inner` de Dexie) en `SetTripCover` (`set-trip-cover.use-case.ts:42-55`) sin borrar ningún archivo ni duplicar el viaje (`e2e/photos.spec.ts:219-245`). |
| CSP `img-src` y XSS (`ADR-016`) | **Verificado** | `tools/csp.mjs` permite `'img-src': ["'self'", 'blob:', 'data:']`; `isSafeImageUrl` (`safe-image-url.ts:1-27`) admite solo `blob:` del mismo origen o `http(s):` del mismo origen y bloquea `data:` o externos; `BrowserImageCodec` omite el respaldo `<img>` tras fallo de `createImageBitmap` para evitar violaciones CSP de `connect-src` en Chrome (`image-codec.ts:33-36`). E2E sin errores CSP (`e2e/smoke.spec.ts:36`, `e2e/photos.spec.ts:121-245`). |
| Accesibilidad del Lightbox (`M11`) | **Verificado** | `<z-dialog>` declarativo con trampa de foco, `Esc` y retorno de foco; título oculto `<z-dialog-title class="sr-only" [zTitle]="label()" />`; `role="group"`, `aria-roledescription="carrusel"` solo si `hasMany()`, `aria-live="polite"`, navegación circular `ArrowLeft`/`ArrowRight`/`Home`/`End` (`lightbox.component.ts:30-98`, `lightbox.component.html:1-67`, `lightbox.component.spec.ts`). |
| Presupuesto de bundle (`ADR-023`) | **Verificado** | `ng build` en `28df1af`: inicial **`524,71 kB` raw / `131,21 kB` transferidos** (`main` `423,33 kB` + `styles` `101,38 kB`), `+7,39 kB` raw / `+2,16 kB` transferidos respecto a PR #45 (`517,32 kB` / `129,05 kB`, `S05-arranque.md:34`). Muy por debajo de `650 kB` aviso / `850 kB` error y `≤ 180 kB` transferidos. |
| Portadas con duplicación/borrado y respaldo JSON | **Con hallazgos (`M1`, `M2`)** | Ver `M1` (borrado de portada compartida en `DuplicateTrip` + `DeleteTrip`) y `M2` (portadas V1 ausentes en `ExportBackup`/`RestoreBackup`). |

---

## 3. Consistencia entre documentos y guardarraíles

### 3.1 Coherencia documental (hechos verificados)
- **Documentos actualizados en PR #45:** `S05-decisiones-po.md`, `S05-arranque.md`, `architecture-overview.md:153,164`, `domain-model.md:120-178`, `hexagonal-architecture.md:56-174,186` y `parity-matrix.md:32-45,56-63,85,91-99` son coherentes entre sí y con el código del arranque. Únicamente `hexagonal-architecture.md:200` no añadió aún `BookingItemId` y `AgendaEntryId` a la lista textual de IDs de §7.1 (sí documentados en `S05-arranque.md:14` y `ids.ts`).
- **Documentos pendientes tras PR #46 (`m1`):** `S05-arranque.md:76` asignó explícitamente a la sesión `fotos` actualizar `ADR-017` (estado de límites `D-27`) y `parity-matrix.md` filas `RN-07`, `RN-50` y `RN-64`, pero el PR #46 no incluye cambios documentales:
  - `ADR-017-adjuntos-blob-filestorage.md:11,27-28` sigue diciendo *"Límites propuestos, pendientes del PO"* y *"Requiere aprobación del PO: Sí"*, aunque `D-27` (`S03-decisiones-po.md:14`) ya los aprobó.
  - `parity-matrix.md:54,76,121` mantiene `M02`, `RN-07` y `D1c-1` sin reflejar que `IndexedDbFileStorage`, `CanvasImageCompressor`, `LightboxComponent`, el aviso de cuota y la portada en `M02` ya están implementados (quedando el visor/subida de fotos en `agenda` y recibos en `finance` para sus sesiones).
  - `ADR-023-presupuesto-bundle-inicial.md` llega hasta el cierre de S04 (`:83-85`) y no registra aún las cifras del arranque de S05 (`517,32 kB`) ni de TV1-034 (`524,71 kB`).

### 3.2 Guardarraíles verificados
- **GitHub Actions CI (`gh run list --limit 6`):** en verde para `chore/S05-arranque` (`46189989473`), `main` (`Merge #45`, `46190477439`) y `feature/S05-fotos` (`28df1af`, `46193147679`).
- **Integridad de `legacy/index.html`:** `Get-FileHash legacy/index.html -Algorithm SHA256` = `5279957D444F335B423BAEF5505614F165C748113024BBB80C02FAF40B228001` (idéntico a `legacy/SHA256SUMS:1`).
- **Suite estática y arquitectura (`28df1af`):** `format:check`, `lint`, `typecheck`, `arch` (`621` módulos / `2937` deps, `0` infracciones), `arch:selftest` (`66` infracciones en `29` reglas) y `check:cases` (`18` casos válidos, `17` bloques `net = 0.00`), todos con salida 0.
- **Privacidad (`ADR-007`):** las portadas pasan siempre por `CanvasImageCompressor`, que recomprime incluso JPEGs que ya caben en `1280×800` para eliminar metadatos EXIF/GPS (`canvas-image-compressor.spec.ts:122-130`).

---

## 4. Hallazgos clasificados (`M`, `m`, `O`)

### Mayores (`M`)

1. **[M1] Borrar un viaje original destruye la portada del viaje duplicado (y en orden inverso deja un `Blob` huérfano en `files`).**
   - **Dónde:** `app/src/app/features/trips/domain/trip.ts:541-545`, `app/src/app/features/trips/domain/trip-definition.ts:114`, `app/src/app/features/trips/application/set-trip-cover.use-case.ts:79,135-144`, `app/src/app/features/trips/application/delete-trip.use-case.ts:26-32` y `app/src/app/shared/infrastructure/db/dexie-trip-scoped-data-eraser.ts:15-22`.
   - **Escenario concreto de fallo:** `copyTrip` copia `definition.cover` conservando el mismo `FileRef` (`fileId: F1`), mientras que el registro en la tabla `files` de Dexie se indexa por el `tripId` del viaje que subió la imagen (`tripId: A`). `SetTripCover` sí protege referencias compartidas al *cambiar o quitar* la portada mediante `usedElsewhere(previous.fileId, current.id)`, pero `DexieTripScopedDataEraser.eraseTrip(tripId)` ejecuta sin comprobar referencias `await this.db.files.where('tripId').equals(tripId).delete()`, llamado por `DeleteTrip(tripId)`:
     - **Pérdida de datos:** si el usuario duplica el viaje **A** (con portada `F1`) en **B** y después borra **A** (`DeleteTrip(A)`), `eraseTrip(A)` elimina `F1` de `db.files` porque su `tripId` es `A`; el viaje **B** queda con `definition.cover.fileId = F1` roto (`GetTripCoverQuery` devuelve `null`).
     - **Fuga huérfana:** si primero cambia la portada de **A** a `F2` (`SetTripCover` deja `F1` con `tripId: A` por `usedElsewhere`) y luego borra **B**, `eraseTrip(B)` busca `tripId === B`, no encuentra `F1` y el binario `F1` queda huérfano permanentemente en IndexedDB aunque ningún viaje lo apunte.
   - **Propuesta:** elegir una estrategia única de propiedad por viaje (`ADR-019`/`ADR-017`): o bien `DuplicateTrip` / `FeatureTripDependents` clona el `Blob` de la portada con un `FileId` nuevo y `tripId: newId` (haciendo obsoleto el `usedElsewhere` entre viajes y aislando `DeleteTrip`, fallando limpiamente si no cabe por cuota), o bien `DeleteTrip` consulta qué `FileId` siguen referenciados en otros `Trip` antes de borrar sus filas en `files` (y reasigna o limpia huérfanos en `SetTripCover`). La primera opción mantiene la invariante de aislamiento total por `tripId`.

2. **[M2] Las portadas guardadas en `FileStorage` no se exportan en el respaldo nativo v5 ni se restauran con `RestoreBackup` (pérdida al restaurar).**
   - **Dónde:** `app/src/app/features/data-portability/infrastructure/trips/portable-trip-mapper.ts:207,241`, `app/src/app/features/data-portability/infrastructure/dexie/dexie-trip-data-gateway.ts:74-87`, `app/src/app/features/data-portability/domain/backup-format.ts:14-19,67-93` y `app/src/app/features/data-portability/application/restore-backup.use-case.ts:73-97`.
   - **Escenario concreto de fallo:** `fromDomain` fija `coverImage: ''` sin leer `trip.definition.cover` ni `FileStorage`, y `toDomain` fija siempre `cover: null`. Si un usuario añade una portada en M02 (`SetTripCover`), abre `/respaldo`, exporta un respaldo marcando la casilla explícita `includeAttachments: true` (`D-27`, `ADR-017:25`) —o bien ejecuta una importación/restauración que genera un snapshot automático `pre-import` / `pre-restore`—, al restaurar ese respaldo `DeleteTrip` borra `db.files` (`DexieTripScopedDataEraser`) y `ImportTrip` restaura `cover: null`: la portada desaparece tanto del archivo exportado como tras restaurar el snapshot automático. *(Hecho matizador verificado: la UI de M02 en `trip-form-dialog.component.html:244-245` avisa honestamente «se guarda solo en este navegador y no entra en el respaldo», y `S05-arranque.md:42` dejó abierto el ajuste de exportación de nuevas tablas entre sesiones).*
   - **Propuesta:** coordinar en la fase 2 de S05 (`data-portability`, junto con las fotos de `agenda`) la serialización/deserialización de los `Blob` de `FileStorage` cuando `includeAttachments` es `true` (y en snapshots internos si procede, o documentar explícitamente la exclusión temporal de adjuntos en `RestoreBackup` hasta cerrar TV1-033/034).

### Menores (`m`)

1. **[m1] Documentación de `fotos` sin actualizar tras completar TV1-034 (`ADR-017`, `parity-matrix.md`, `ADR-023` y §7.1 de `hexagonal-architecture.md`).**
   - **Dónde:** `docs/agent-work/S05-arranque.md:76`, `docs/architecture/decisions/ADR-017-adjuntos-blob-filestorage.md:11,27-28`, `docs/functional-specification/parity-matrix.md:54,76,121`, `docs/architecture/decisions/ADR-023-presupuesto-bundle-inicial.md:83-85` y `docs/architecture/hexagonal-architecture.md:200`.
   - **Escenario:** la ficha de fase 2 de `fotos` (`S05-arranque.md:76`) asignaba actualizar `ADR-017` y `parity-matrix.md`, pero PR #46 no tocó documentación, dejando contradicciones menores con el estado real (`ADR-017` figurando pendiente del PO pese a `D-27`, y `RN-07` / `D1c-1` figurando como `FileStorage pendiente`).
   - **Propuesta:** antes o inmediatamente al fusionar PR #46, actualizar `ADR-017` (referenciar `D-27`), `parity-matrix.md` (`M02`, `RN-07`, `D1c-1`, y nota parcial de `M11`/`RN-50`), `ADR-023` (medición de arranque S05 y TV1-034) y `hexagonal-architecture.md:200` (`BookingItemId`, `AgendaEntryId`).

2. **[m2] `SetTripCover` y `GetTripCoverQuery` se proveen dentro de `TripFormDialogComponent` y no en `trips.providers.ts`.**
   - **Dónde:** `app/src/app/features/trips/presentation/trip-form-dialog.component.ts:86,99-114` vs `docs/architecture/hexagonal-architecture.md:177,181`.
   - **Escenario:** para respetar la regla de no solapar archivos de `S05-arranque.md:74` durante la fase 2 en paralelo, el formulario declara `{ provide: SetTripCover, ... }` y `{ provide: GetTripCoverQuery, ... }` en su `@Component({ providers })`, contraviniendo la convención de §6 (`hexagonal-architecture.md:181`: composición fuera de `*.providers.ts`) y creando una instancia por apertura del diálogo.
   - **Propuesta:** mover ambos proveedores a `trips.providers.ts` cuando se integre S05 en `main` (o en el cierre de S05).

3. **[m3] Guardas asimétricas de concurrencia en `TripFormDialogComponent` cuando `coverBusy()` está activo.**
   - **Dónde:** `app/src/app/features/trips/presentation/trip-form-dialog.component.ts:238,256-266` y `app/src/app/features/trips/presentation/trip-form-dialog.component.html:285`.
   - **Escenario:** el botón de envío sí tiene `[disabled]="busy() || coverBusy()"` en la plantilla (`:285`), pero el manejador `submit(event)` (`:266`) solo comprueba `if (this.busy()) return;` (sin `this.coverBusy()`), y `onCoverSelected` (`:238`) solo comprueba `this.coverBusy()` (sin `this.busy()`). Si se dispara un envío con `Enter` en un campo mientras se comprime una imagen grande, o un evento `change` programático durante el guardado, la operación podría solaparse antes de terminar `prepare()`.
   - **Propuesta:** unificar la guarda `if (this.busy() || this.coverBusy()) return;` en `onCoverSelected`, `removeCover` y `submit`.

### Oportunidades (`O`)

1. **[O1] Mostrar la portada del viaje en las tarjetas de `Inicio` (`P02`) y `Mis viajes` (`P03`).**
   - **Por qué:** hoy la portada solo es visible dentro del modal de edición (`trip-form-dialog.component.html:206`), y no en las tarjetas del dashboard o lista de viajes donde aporta valor visual inmediato al Viajero (cuidando la política `ObjectUrls` por tarjeta para revocar `blob:` al paginar/destruir).
   - **Cuándo / Coste:** S05 cierre o S06, bajo-medio; no requiere ADR ni decisión PO nueva.

2. **[O2] Mantener vigilancia de `main` sobre utilidades de imagen y mover `CanvasImageCompressor` a carga diferida si vuelve a crecer el inicial.**
   - **Por qué:** `provideSharedInfrastructure()` en `app.config.ts:30` registra `IndexedDbFileStorage` y `CanvasImageCompressor` en el bundle raíz (+7,39 kB raw hasta `524,71 kB`, `131,21 kB` transferidos). Hoy hay ~125 kB de margen hasta `650 kB`, pero en S06 (`finance`, recibos PDF) o S07 conviene evitar arrastrar código de edición de UI al arranque; `IndexedDbFileStorage` solo lee en rutas autenticadas tras el shell salvo si en el futuro las tarjetas iniciales lo usan.
   - **Cuándo / Coste:** S07 (rendimiento y PWA, `ADR-023`), sin impacto funcional ahora.

3. **[O3] Cerrar en S05 las dos cuestiones abiertas en documentación (`RN-45` y exportación de `BookingItem` / `Experience` ya consumidos).**
   - **Por qué:** `S05-decisiones-po.md:21` mantiene `RN-45` asumida sin validación del PO y `S05-arranque.md:42` señala que el contrato de `ExportBackup` para tablas nuevas (`bookingGates`, `bookingItems`, `agendaEntries`, `experiences`, `files`) sin duplicar el `legacyPayloads` queda pendiente de resolver antes de cerrar las fases 2 de `bookings` y `agenda` (y se solapa con `[M2]`).
   - **Cuándo / Coste:** coordinar antes de fusionar las PR de fase 2 de `bookings` y `agenda`; requiere confirmación del PO solo para `RN-45`.

---

## 5. Recomendaciones priorizadas

| # | Qué y por qué | Esfuerzo / Impacto | Cuándo | Requiere PO / ADR |
|---|---|---|---|---|
| 1 | Resolver **`[M1]`**: clonar el `Blob` de la portada con un `FileId` nuevo en `DuplicateTrip` (`FeatureTripDependents`) o proteger `files` frente a borrados compartidos en `DeleteTrip`/`SetTripCover`, evitando destruir la portada del duplicado o dejar binarios huérfanos. | Bajo / **Alto** | **Antes de fusionar #46 o inmediato en S05** | No |
| 2 | Alinear **`[m1]`** (`ADR-017`, `parity-matrix.md`, `ADR-023`, `hexagonal-architecture.md:200`) y **`[m3]`** (guarda `busy() || coverBusy()` en `TripFormDialogComponent`). | Muy bajo / **Medio** | **En PR #46 o cierre de `fotos`** | No |
| 3 | Resolver **`[M2]`** junto con `S05-arranque.md:42`: definir e implementar la exportación/restauración de adjuntos (`FileStorage`, `includeAttachments: true`) en `data-portability` aprovechando la coordinación de `bookings` + `agenda` en S05. | Medio / **Alto** | **Fase 2 / cierre de S05** | No (ya decidido en `D-27` / `ADR-017`) |
| 4 | Limpiar **`[m2]`** moviendo `SetTripCover` y `GetTripCoverQuery` a `trips.providers.ts` cuando `trips.providers.ts` quede libre de solapes de S05, y validar **`RN-45`** (`[O3]`) con el PO. | Muy bajo / **Bajo-Medio** | **Cierre de S05** | Solo **`RN-45`** con el PO |

---

## 6. Veredicto

- **PR #45 (en `main`, `4e7497b`):** **APROBADO / SÓLIDO.** Cumple los límites hexagonales, fija contratos claros para las tres sesiones paralelas de fase 2, migra Dexie v4 → v5 sin pérdida y mantiene la suite y el CI en verde.
- **PR #46 (`feature/S05-fotos`, `28df1af`):** **LISTO CON OBSERVACIONES** (requiere atender `[M1]` —y decidir momento de `[M2]`— más la actualización documental `[m1]`). La implementación de `IndexedDbFileStorage`, `CanvasImageCompressor`, `ObjectUrls`, `isSafeImageUrl`, accesibilidad del `LightboxComponent`, manejo de cuota (`D1c-1`), CSP (`ADR-016`), pruebas unitarias/contrato y E2E (`photos.spec.ts`) es sólida y pasa íntegramente `test:ci` (`718/718`), `build` (`524,71 kB`) y `e2e` (`76/76` activos). Conviene corregir `[M1]` y completar `[m1]` antes o inmediatamente tras el merge para no introducir pérdida silenciosa de portadas al duplicar y borrar viajes.

---

## 7. Registro de comandos ejecutados (en el clon aislado de Gemini sobre `28df1af`)

| Paso / Entorno | Comando | Resultado real observado |
|---|---|---|
| Estado Git y remotos | `git fetch --all --prune; git checkout 28df1af; git diff --stat ...` | Exit 0 · PR #45 (`34baec8..4e7497b`): `89 archivos`, `+2054 / -120`; PR #46 (`origin/main..origin/feature/S05-fotos`, `28df1af`): `30 archivos`, `+2539 / -75` |
| Guardarraíl legacy | `Get-FileHash legacy/index.html -Algorithm SHA256` | Exit 0 · `5279957D444F335B423BAEF5505614F165C748113024BBB80C02FAF40B228001` (idéntico a `legacy/SHA256SUMS`) |
| CI GitHub Actions *(unsandboxed)* | `gh run list --limit 6` | Exit 0 · `46193147679` (`feature/S05-fotos`), `46190477439` (`main` Merge #45) y `46189989473` (`chore/S05-arranque`): todos `completed success` |
| Formato, lint, tipos, arch, casos | `npm run format:check && npm run lint && npm run typecheck && npm run arch && npm run arch:selftest && npm run check:cases` | Exit 0 · Prettier OK; ESLint OK; `tsc` (app/spec/e2e) OK; `depcruise` `621` módulos / `2937` deps `0` violaciones; `arch:selftest` `66` infracciones (`29` reglas); `check:cases` `18` casos (`17` bloques `net = 0.00`) |
| Tests unitarios e integración | `npm run test:ci` | Exit 0 (`33.42s`) · `Test Files 95 passed (95)`, `Tests 718 passed (718)` |
| Build producción | `npm run build` | Exit 0 (`9.205s`) · Inicial **`524.71 kB`** (`131.21 kB` transf.: `main` `423.33 kB` / `117.47 kB` + `styles` `101.38 kB` / `13.75 kB`); `trip-form-dialog-component` lazy `52.07 kB` (`14.55 kB` transf.) |
| E2E Playwright *(unsandboxed, `E2E_PORT=4311`)* | `npm run e2e` (8 workers) | Exit 0 (`2.1m`) · `76 passed`, `4 skipped` (`escritorio` + `movil`, incluidas las 6 pruebas de `e2e/photos.spec.ts` en `:121`, `:189` y `:219`) |

---

## Ampliación: #47, agenda y cierre

- **Fecha de ampliación:** 2026-11-29
- **Ramas inspeccionadas con `git` (sobre clon aislado, sin tocar worktrees ajenos):**
  - **PR #46 (`origin/feature/S05-fotos`, delta `28df1af..591a60c`):** `8 archivos`, `+139 / -12` líneas (`9b6e5ae` y `591a60c`).
  - **PR #47 (`origin/feature/S05-bookings`, `origin/main...99185be`):** `67 archivos`, `+6093 / -144` líneas (`13` commits desde `main`).
  - **Agenda local (`feature/S05-agenda`, `origin/main...5151f63`):** `58 archivos`, `+5937 / -87` líneas (`6` commits hasta `5151f63`).

---

### A. Estado de los hallazgos previos (`#45` y `#46`)

| ID | Estado actual | Evidencia tras `28df1af..591a60c` |
|---|---|---|
| **`[M1]`** | **Resuelto** | En `9b6e5ae`, `DuplicateTrip` (`duplicate-trip.use-case.ts:57-83`, `trips.providers.ts:154-156`) clona la portada en `FileStorage` con un `FileId` nuevo y `tripId: newId`; cubierto en `duplicate-trip.use-case.spec.ts:77-103` y `e2e/photos.spec.ts:247-273`. *(Nota: `SetTripCover` conserva `usedElsewhere` para portadas compartidas heredadas o importadas).* |
| **`[M2]`** | **Pendiente (ampliado a `[M4]`)** | Ni `#46` (`591a60c`), ni `#47`, ni `agenda` serializan `FileStorage` (`cover` / `Experience.photo`) en `ExportBackup` ni en `RestoreBackup`. |
| **`[m1]`** | **Pendiente** | `591a60c` actualizó `ADR-016:35,41-42` (`connect-src blob:`), pero siguen sin actualizar `ADR-017` (`D-27`), `parity-matrix.md` (`M02`, `RN-07`, `D1c-1`), `ADR-023` y `hexagonal-architecture.md:200`. |
| **`[m2]`** | **Pendiente** | `SetTripCover` y `GetTripCoverQuery` siguen en `@Component({ providers })` de `TripFormDialogComponent`. |
| **`[m3]`** | **Pendiente** | `onCoverSelected`, `removeCover` y `submit` de `TripFormDialogComponent` mantienen la guarda asimétrica entre `busy()` y `coverBusy()`. |
| **`[O1]`–`[O3]`** | **Vigentes** | `[O3]` avanza en lectura/consumo parcial de `legacyPayloads`, pero `RN-45` y la exportación de datos nuevos siguen abiertos (`[M4]`). |

**Novedad en `#46` (`591a60c`):** `tools/csp.mjs:15-17` y `ADR-016:35,41-42` añaden `blob:` a `connect-src`, con test en `e2e/photos.spec.ts:275-296` (una imagen `blob:` dañada falla sin violar CSP). Es seguro porque las URLs `blob:` solo apuntan a memoria del propio origen.

---

### B. Revisión funcional, entre contextos, integración y DoD (`TV1-031..034`)

#### 1. Cumplimiento de reglas (`D-42..D-45`, `D-01`, `D-14`, `D-16`, `D-18`, `D-21`)
- **`D-42`:** `GatePanelComponent.approve()` (`gate-panel.component.ts:65-68`) abre `ConfirmDialogComponent` listando qué checks faltan (`missingText`); `ApproveBookingGate` (`booking.use-cases.ts:52-80`) llama a `approveGate` (`booking-gate.ts:76-82`, marca los 3 checks `true` y `approved = true`) y genera partidas si `items.length === 0`.
- **`D-43`:** `RouteBarComponent` y `PlannerStore.agendaHasWork()` (`planner.store.ts:519-522`) consultan `HasAgendaRouteWorkQuery` (`BookingGate.approved || items > 0` o `entries > 0 || experiences > 0`) y piden confirmación al cambiar o borrar la ruta de agenda; `AgendaRouteChanged` dispara de forma perezosa `WorkspaceInvalidateRouteApproval` (`bookings.queries.ts:285-296`), que aplica `invalidateRoute` (`booking-gate.ts:91-92`: solo `routeApproved = false`).
- **`D-44`:** `buildSchedule` (`schedule-builder.ts`) suma noches sin recortar el calendario por `tripEnd` y emite warning `'past-return'` con `extraDays`, mostrado en `agenda.page.html:60-68`.
- **`D-45` y `RN-40`:** `isRecalculable` (`booking-item.ts:204-205`) exige `source !== null && status === 'pending' && !manuallyEdited`; `updateBookingItem` (`booking-item.ts:173-188`) marca `manuallyEdited = true` si cambian coste o reparto. `BookingsStore.open` (`bookings.store.ts:104-112`) ejecuta `syncRoute.execute({ tripId, addMissing: false })` al abrir con puerta aprobada, y `SyncRouteBookings` (`addMissing: true`) evita duplicar `sourceKey` (incluidas partidas legacy remapeadas).
- **`RN-42`, `D-18`, `D-01`, `D-14`, `D-16`, `D-21`:** verificados en dominio y UI: `candidates` (`route-to-booking-sync.ts`) genera alojamiento solo con `nights > 0` y presentes; coste y reparto usan las mismas personas (`D-18`, casos `RES-02` y `PER-01` en `route-to-booking-sync.spec.ts:88-145`); `isActualExpense` (`booking-progress.ts:34-35`) exige `status !== 'pending' && payer.kind !== 'none'` (`D-14`, caso `RES-01` en `booking-progress.spec.ts:35-75`); `resolveParticipants` (`booking-people.ts`) y `SaveBookingItem.checkAssignments` (`booking.use-cases.ts`) protegen las bajas (`D-16`); `ConfirmDialogComponent` confirma todo borrado (`RN-52`, `RN-63`, `D-21`).

#### 2. Coherencia entre contextos e integración (`S05-arranque.md §4`)
- **Cruce `bookings` ↔ `agenda`:** `WorkspaceScheduleBookingItemsQuery` (`bookings.queries.ts:266-277`, commit `f724b4a`) expone `routeStopRef` y `legacyId: string | null`. `BookingsBookingItemsReader` (`agenda`) los consume y `ConsumeLegacyAgendaPayload` (`consume-legacy-agenda.use-case.ts:127-131`) resuelve claves `bk_<id>` aunque se abra Agenda antes que Reservas.
- **Suscriptor perezoso y cascadas:** `subscribeBookingsToAgendaRouteChanged` (`agenda-route-changed.subscriber.ts:11-18`) resuelve `InvalidateRouteApproval` con `injector.get(...)` al recibir evento y limpia con `DestroyRef`; `bookings.providers.ts:59` marca `ActivityLog` `[new Optional(), ActivityLog]`. `WorkspaceCopyTripBookings`/`RepositoryRemoveTripBookings` y `CopyTripAgendaWithRepositories` (que también clona `Experience.photo` en `FileStorage`) / `RemoveTripAgendaWithRepositories` están conectados.
- **Orden de merge (`#46 → #47 → agenda`) y archivos fuera del reparto §4:**
  - `app/src/app/app.spec.ts` (tocado por las 3 ramas fuera de §4): `git merge-tree` auto-fusiona sin conflicto textual pero produce **duplicación semántica silenciosa** entre `#46` (`FileStorage`/`InMemoryFileStorage` en `:19,:24,:47`) y `agenda` (los mismos imports y proveedor en `:27,:29,:65`), que fallará al compilar hasta deduplicar.
  - `app/src/app/data-portability.integration.spec.ts` (tocado por `#47` fuera de §4.1 para añadir `providePendingTripPayloads()`): necesario para que `agenda` y `bookings` resuelvan el lector de payloads en integración si entra antes `#47`.
  - `docs/functional-specification/parity-matrix.md`: **conflicto de contenido real** entre `#47` y `agenda` en filas adyacentes (`P20`–`P21`, `RN-46`–`RN-47`).
  - `agenda-tables.ts`: añade `migrations` (`AgendaDbTables`) más allá de *"solo comentarios o tipos de registro"* (`S05-arranque.md:62`), aunque sin alterar el esquema Dexie (`traveler-db.ts` intacto).
- **Arquitectura, `DR-16`, `ADR-016`, a11y y bundle (`ADR-023`):** `format:check`, `lint` (`DR-12`, `DR-16`), `typecheck` y `arch` (`640` módulos en `#47`, `638` en `agenda`, `0` violaciones) pasan en todas las ramas. `MonthGridComponent` implementa `role="grid"` con `aria-live="polite"`, `tabindex` móvil y navegación completa por teclado. Bundles iniciales (`ng build`): `#46` `524.71 kB` (`131.31 kB` transf.), `#47` `518.95 kB` (`129.37 kB` transf., `bookings-page` `51.03 kB` lazy), `agenda` `519.24 kB` (`129.35 kB` transf., `agenda-page` `49.24 kB` lazy).

#### 3. Estado `TV1-031..034` y matriz de paridad

| Historia / Ítem | Estado | Evidencia verificada | Qué falta para cerrar S05 |
|---|---|---|---|
| `TV1-031` · Puerta y resumen Reservas (`P15`, `P16`, `D-42`, `D-14`, `D-43`) | **Hecho** *(en rama `#47`)* | `booking-gate.ts`, `booking-progress.ts` (`RES-01`), `gate-panel.component.*`, `booking-summary.component.*`, `route-bar.component.*`, `e2e/bookings.spec.ts` (`2/2`), `test:ci` (`705/705`). | Fusionar `#47`; actualizar `RN-36` y `RN-54` en `parity-matrix.md`. |
| `TV1-032` · Partidas y sync Reservas (`P17`–`P20`, `M04`, `D-45`, `D-18`, `D-21`) | **Hecho** *(con observaciones de cierre)* | `booking-item.ts`, `booking-people.ts`, `route-to-booking-sync.ts` (`RES-02`, `PER-01`), `by-destination.ts`, `booking-item-dialog.component.*`, `bookings.queries.ts` (`legacyId`). | Actualizar `M04`, `RN-36`, `RN-54` en `parity-matrix.md`; resolver exportación (`[M4]`) y confirmar `RN-45` con el PO. |
| `TV1-033` · Agenda y experiencias (`P21`–`P24`, `M09`–`M11`, `D-44`, `RN-52`) | **Parcial** *(funcional sin integrar `#46`/`#47`)* | `schedule-builder.ts`, `agenda-progress.ts`, `agenda.page.*`, `day-timeline`, `week-grid`, `month-grid`, `reviews-panel`, `e2e/agenda.spec.ts` (`2/2`), `test:ci` (`727/727`). | Hacer push/PR; integrar `LightboxComponent` (`[m4]`); devolver errores recuperables/cuota en `SetExperiencePhoto` (`[M3]`); exportación (`[M4]`); `ActivityLog` (`[m6]`); actualizar `RN-48–51` en `parity-matrix.md`. |
| `TV1-034` · `FileStorage`, compresión, lightbox y portada (`M02`, `M11`, `RN-07`, `D-27`, `D1c-1`) | **Hecho en rama `#46`** *(pendiente docs/export)* | `indexed-db-file-storage.ts`, `canvas-image-compressor.ts`, `lightbox.component.*`, `duplicate-trip.use-case.ts` (`9b6e5ae`), `tools/csp.mjs` (`591a60c`), `e2e/photos.spec.ts` (`10/10`), `test:ci` (`721/721`). | Merge a `main`; `[m1]`, `[m2]`, `[m3]`; exportación de adjuntos (`[M2]`/`[M4]`). |

**Filas desactualizadas detectadas en `parity-matrix.md`:**
- En `#47` (`origin/feature/S05-bookings`): `M04` sigue `Pendiente` (ya existe `BookingItemDialogComponent` con `SafeUrl`); `RN-36` sigue `Reservas (S05) y Balance (S06) pendientes` (Reservas ya usa `D-01`/`D-18`); `RN-54` sigue `Pendiente` (el cálculo `D-03`/`D-14` en `P16` ya está hecho, quedando `finance` para S06).
- En `agenda` (`5151f63`): `RN-48–51` dice «Valoraciones legacy `bk_` pendientes de que bookings publique `legacyId`» (ya resuelto en `#47` `f724b4a`).
- En `#46` (`591a60c`): `M02`, `RN-07` y `D1c-1` siguen sin reflejar lo implementado en portada y `FileStorage`.

---

### C. Nuevos hallazgos (`M3`–`M4`, `m4`–`m7`, `O4`–`O5`)

#### Mayores (`M`)

1. **[M3] `SetExperiencePhoto` oculta `FILE_QUOTA_EXCEEDED`, `IMAGE_TOO_MANY_PIXELS` y errores de formato tras un error genérico (viola `D1c-1` y `ADR-017`).**
   - **Dónde:** `app/src/app/features/agenda/application/experience.use-cases.ts:24-34,107-145` y `app/src/app/features/agenda/presentation/agenda-labels.ts:111-123`.
   - **Escenario concreto de fallo:** `SetExperiencePhoto` filtra antes de comprimir por `image.type` (confía en el MIME declarado, rechazando archivos válidos sin `type`) y envuelve tanto `this.compressor.compress(...)` como `this.tx.run(...)` en bloques `try/catch` que devuelven indistintamente `PHOTO_NOT_STORED` («No se pudo guardar la foto en el dispositivo») cuando `stage === 'file'`, o `AGENDA_NOT_PERSISTED` en `stage === 'record'`. Si el navegador alcanza la cuota (`FILE_QUOTA_EXCEEDED` o `QuotaExceededError` al confirmar), o la imagen supera 50 MP (`IMAGE_TOO_MANY_PIXELS`), el usuario no recibe el aviso de cuota ni orientación para exportar/liberar adjuntos (`D1c-1`, `ADR-017:15`), a diferencia de `SetTripCover` (`set-trip-cover.use-case.ts:21-56`).
   - **Propuesta:** delegar la validación MIME/tamaño/píxeles en `ImageCompressor` y mapear explícitamente `FileStorageError.code` y `QuotaExceededError` (propio o `.inner`) en `SetExperiencePhoto` y `agenda-labels.ts`, alineado con `SetTripCover`.

2. **[M4] Riesgo abierto de exportación sin resolver en S05: `bookingGates`, `bookingItems`, `agendaEntries`, `experiences` y `files` quedan fuera de `ExportBackup` y `RestoreBackup`.**
   - **Dónde:** `app/src/app/features/data-portability/infrastructure/dexie/dexie-trip-data-gateway.ts:74-87`, `app/src/app/features/data-portability/infrastructure/trips/portable-trip-mapper.ts:207,241,281-294` y `docs/agent-work/S05-arranque.md:42`.
   - **Escenario concreto de fallo:** ninguna rama de fase 2 amplió `data-portability`: `fromDomain` emite `booking` y `agenda` vacíos (`coverImage: ''`, `booking.items: []`, `agenda.entries: []`, `agenda.meta: {}`) y los mezcla solo con `legacyPayloads`. Todo dato creado o editado en V1 durante S05 (puerta, partidas, entradas de agenda, calificaciones y fotos/portadas) desaparece al exportar un respaldo v5 o al restaurar un snapshot automático `pre-import`/`pre-restore` (`DeleteTrip` borra las tablas reales y `ApplyImport` restaura solo `legacyPayloads`).
   - **Propuesta de diseño sin duplicación (a integrar en `data-portability`):**
     1. **Consultas de exportación en `public-api.ts`:** exponer desde `bookings` el estado real cuando `stored === true` (`BookingGate` + `BookingItem[]`), y desde `agenda` sus `AgendaEntry[]`, `Experience[]` y si `AgendaMigrationLog` consumió `localStorage#agenda-v1`.
     2. **Fuente de verdad en `DexieTripDataGateway.exportAll()`:**
        - **Reservas:** si `bookings` tiene puerta persistida (`stored`), reemplazar `portable.booking` con las tablas V1 (`checklist`, flags y `items` mapeados a `PortableBookingItem`, aplicando `includePersonalData` sobre `code`); si no (`!stored`), conservar `pending.booking`. Nunca sumar ambos (evita duplicados cuando el payload ya se consumió).
        - **Agenda:** si existen registros V1 o `MigrationRecord` (`localStorage#agenda-v1`), reconstruir `portable.agenda` desde `agendaEntries` y `experiences` (generando claves `hotel_`/`leg_`/`bk_`/`ent_` con los ids exportados, más solo las claves `unresolved` de `pending.agenda.meta` que no se mapearon al consumir para no perderlas); si no se consumió, usar `pending.agenda`.
        - **Adjuntos (`files`, `D-27`):** con `includeAttachments: true`, leer `cover` y `Experience.photo` desde `FileStorage` a dataURL base64 (y preservarlos en snapshots `pre-restore` o excluirlos documentadamente con aviso claro). Con `false`, contarlos en `ExportExclusions.attachments`.
     3. **Restauración e importación (`ApplyImport` / `RestoreBackup`):** al aplicar con `replaceAll` (o borrar viaje previo), `DeleteTrip` ya limpia `bookingGates`, `bookingItems`, `agendaEntries`, `experiences`, `files` y el `MigrationRecord` de agenda, de modo que volver a guardar el `PortableTrip` en `legacyPayloads` permite que la primera apertura consuma exactamente lo exportado (verificar con round-trip completo en `data-portability.integration.spec.ts`: crear datos en V1 + consumir legacy → `ExportBackup` → `EraseAllData` → `ApplyImport`/`RestoreBackup`).

#### Menores (`m`)

4. **[m4] `PhotoViewerComponent` provisional no sustituido aún por `shared/ui/lightbox` (`M11`) y con posible fuga `blob:` al destruir durante la lectura.**
   - **Dónde:** `app/src/app/features/agenda/presentation/photo-viewer.component.ts:17-21,61-80` y `docs/agent-work/S05-arranque.md:73`.
   - **Escenario:** `PhotoViewerComponent` quedó como sustituto temporal de `LightboxComponent` y llama directamente a `URL.createObjectURL(blob)` dentro de `store.photo(fileId).then(...)` comprobando `!this.visible()`, pero sin bandera `destroyed` (si se navega fuera con el visor abierto mientras carga el `Blob`, la URL creada tras `onDestroy` no se revoca) ni validación `isSafeImageUrl`.
   - **Propuesta:** sustituir `PhotoViewerComponent` por `<tr-lightbox>` + `ObjectUrls` de `shared/ui/lightbox` al integrar `agenda` tras `#46`.

5. **[m5] Colisiones de integración en `app.spec.ts` y `parity-matrix.md` al unir `#46 → #47 → agenda`.**
   - **Dónde:** `app/src/app/app.spec.ts` (`591a60c:19,24,47` vs `5151f63:27,29,65`) y `docs/functional-specification/parity-matrix.md` (`99185be` vs `5151f63` y filas omitidas de `#46`).
   - **Escenario:** `git merge-tree` confirma conflicto de contenido en `parity-matrix.md` entre `#47` y `agenda`, y auto-fusión con **doble import e inyección de `FileStorage`/`InMemoryFileStorage`** en `app.spec.ts` entre `#46` y `agenda`.
   - **Propuesta:** resolver el orden `#46 → #47 → agenda` limpiando `app.spec.ts` al integrar `agenda` y consolidando todas las filas de `parity-matrix.md`.

6. **[m6] Agenda no escribe en la bitácora del viaje (`RN-10`) y `CountAgendaSummaries` ignora payloads legacy sin consumir (`D-43`).**
   - **Dónde:** `app/src/app/features/agenda/agenda.providers.ts:44-190`, `app/src/app/features/agenda/application/agenda-summaries.query.ts:18-33`, `docs/functional-specification/parity-matrix.md:78` y `docs/architecture/hexagonal-architecture.md:92`.
   - **Escenario:** `bookings` registra altas, ediciones, cambios de estado, borrados y aprobación en `ActivityLog`, mientras `agenda` no inyecta ni registra en `ActivityLog`. Además, si un viaje importado del legacy aún no abrió Agenda, `CountAgendaSummaries` devuelve `0` aunque `pending.agenda` tenga entradas o valoraciones.
   - **Propuesta:** inyectar `ActivityLog` (opcional, best-effort como `BookingsWorkspace`) en los casos de uso de `agenda`; evaluar si `CountAgendaSummaries` debe contar también `LegacyAgendaPayloadReader` sin consumir (como hace `WorkspaceBookingSummariesQuery`).

7. **[m7] Detalles menores entre contextos en cascadas (`source.routeId` al duplicar y `Experience` huérfana al borrar reserva).**
   - **Dónde:** `app/src/app/features/bookings/application/bookings.queries.ts:313-348` (`WorkspaceCopyTripBookings`) y `app/src/app/features/bookings/application/booking.use-cases.ts:238-256` (`DeleteBookingItem`).
   - **Escenario:** al duplicar un viaje, `WorkspaceCopyTripBookings` mantiene en `BookingItem.source.routeId` el `RouteId` del viaje original porque `CopyTripBookings` solo recibe el mapa de `StopId`; y al borrar una `BookingItem` ya calificada en Agenda, su `Experience` (`booking:<id>`) y su foto quedan en Dexie sin mostrarse (`agendaProgress` la excluye) hasta que se borre el viaje completo.
   - **Propuesta:** asumirlo o ampliar `TripDependents` en un refactor futuro si algún caso de uso pasa a leer `source.routeId`, y valorar limpieza periódica o por evento en S06 si hiciera falta.

#### Oportunidades (`O`)

4. **[O4] Trayectos propios `ownleg_*` en `RouteToBookingSync` (`parity-matrix.md:92` en `#47`).**
   - **Por qué:** hoy `GetAgendaRoutePlanQuery` expone únicamente los tramos principales entre paradas, por lo que los trayectos propios de orígenes/integrantes no se autogeneran al aprobar la puerta (los importados legacy sí se conservan). Conviene decidir si se generan en un ajuste de `planning` + `bookings` o se documenta como exclusión explícita.
   - **Cuándo / Coste:** S06 o parche posterior de `planning`; bajo-medio.

5. **[O5] Homogeneizar la traza de consumo legacy entre `bookings` (`BookingGate.legacyImport`) y `agenda` (`migrations`), y usar `baseCurrency` en `fallbackCurrency`.**
   - **Por qué:** `agenda` lee y escribe la tabla compartida `migrations` ampliando `AgendaDbTables`, mientras `bookings` guarda `legacyImport` en `bookingGates` para no tocar tablas ajenas; además `BookingsWorkspace.read` (`bookings-workspace.ts:58`) usa `'EUR'` como moneda de respaldo ante legacy inválido en lugar de `baseCurrency` del viaje.
   - **Cuándo / Coste:** S06 (cuando entre `finance` con el mismo patrón B1); muy bajo.

---

### D. Lista priorizada «Para cerrar S05»

#### Bloqueantes antes de fusionar / cerrar S05
1. **Aplicar orden de merge `#46 → #47 → agenda`** resolviendo en la integración:
   - Deduplicar `FileStorage` / `InMemoryFileStorage` en `app/src/app/app.spec.ts` (`[m5]`).
   - Consolidar `docs/functional-specification/parity-matrix.md` (`M02`, `M04`, `M11`, `RN-07`, `RN-36`, `RN-48–51`, `RN-54`, `D1c-1`) (`[m1]`, `[m5]`).
2. **Sustituir `PhotoViewerComponent` por `<tr-lightbox>` + `ObjectUrls` (`[m4]`)** al abrir PR de `agenda` tras `#46`.
3. **Corregir `[M3]` en `SetExperiencePhoto`** para propagar errores de cuota (`FILE_QUOTA_EXCEEDED` / `QuotaExceededError`) y validación de píxeles/MIME conforme a `D1c-1` y `ADR-017`.
4. **Resolver `[M4]` / `[M2]` (exportación e importación sin duplicados de `bookingGates`, `bookingItems`, `agendaEntries`, `experiences` y `files`)** siguiendo el diseño propuesto en `[M4]` y probando round-trip completo en `data-portability.integration.spec.ts`. *(Si el PO decide diferir la serialización binaria `includeAttachments` a S06, las tablas de negocio de Reservas y Agenda sí deberían exportarse antes de dar S05 por cerrado sin pérdida de datos).*
5. **Reunir la validación completa en `main` tras los merges** (`format:check`, `lint`, `typecheck`, `arch`, `arch:selftest`, `check:cases`, `test:ci`, `build` y `npm run e2e` en escritorio + móvil) y registrar las mediciones finales en `ADR-023`.

#### No bloqueantes (pueden ir en el cierre de S05 o pasar al arranque de S06)
6. **Validar `RN-45` con el PO (`[O3]`)** (visibilidad de comida y otros solo en Resumen/Balance vs pestañas).
7. **Limpiar `[m2]` y `[m3]` en `trips`** (`SetTripCover`/`GetTripCoverQuery` a `trips.providers.ts` y guarda `busy() || coverBusy()` en `TripFormDialogComponent`) y actualizar `ADR-017` y `hexagonal-architecture.md:200` (`[m1]`).
8. **Completar `[m6]` en `agenda`** (`ActivityLog` best-effort en operaciones de agenda y lectura de payload legacy en `CountAgendaSummaries`).
9. **Dejar para S06 (`finance`):** `[O1]` (portadas en tarjetas `P02`/`P03`), `[O2]` (vigilancia de `main`), `[O4]` (`ownleg_*`), `[O5]` (unificación B1 / `fallbackCurrency`) y `[m7]` (limpieza cruzada de `Experience` huérfana y `source.routeId`).

---

### E. Registro de comandos ejecutados en la ampliación (clon aislado de Gemini)

| Rama / Commit | Comando | Resultado real observado |
|---|---|---|
| `origin/feature/S05-fotos` (`591a60c`) | `npm run format:check && npm run lint && npm run typecheck && npm run arch && npm run test:ci && npm run build` | Exit 0 · Prettier/ESLint/`tsc` OK; `depcruise` `621` módulos / `2944` deps `0` violaciones; `test:ci` **95 archivos / 721 tests OK** (`36.49s`); `build` inicial **`524.71 kB`** (`131.31 kB` transf.) |
| `origin/feature/S05-fotos` (`591a60c`) | `npx playwright test e2e/photos.spec.ts` *(unsandboxed, `E2E_PORT=4311`)* | Exit 0 (`11.9s`) · **10 passed** (`escritorio` + `movil`, incluye duplicado de portada y prueba CSP `blob:` en `connect-src`) |
| `origin/feature/S05-bookings` (`99185be`) | `npm run format:check && npm run lint && npm run typecheck && npm run arch && npm run test:ci && npm run build` | Exit 0 · Prettier/ESLint/`tsc` OK; `depcruise` `640` módulos / `3190` deps `0` violaciones; `test:ci` **100 archivos / 705 tests OK** (`35.99s`); `build` inicial **`518.95 kB`** (`129.37 kB` transf.), `bookings-page` `51.03 kB` lazy |
| `origin/feature/S05-bookings` (`99185be`) | `npx playwright test e2e/bookings.spec.ts` *(unsandboxed, `E2E_PORT=4311`)* | Exit 0 (`6.7s`) · **2 passed** (`escritorio` + `movil`) |
| `local/S05-agenda` (`5151f63`) | `npm run format:check && npm run lint && npm run typecheck && npm run arch && npm run test:ci && npm run build` | Exit 0 · Prettier/ESLint/`tsc` OK; `depcruise` `638` módulos / `3189` deps `0` violaciones; `test:ci` **99 archivos / 727 tests OK** (`19.99s`); `build` inicial **`519.24 kB`** (`129.35 kB` transf.), `agenda-page` `49.24 kB` lazy |
| `local/S05-agenda` (`5151f63`) | `npx playwright test e2e/agenda.spec.ts` *(unsandboxed, `E2E_PORT=4311`)* | Exit 0 (`5.6s`) · **2 passed** (`escritorio` + `movil`) |
| Simulación de merges | `git merge-tree --write-tree` (`#46+#47`, `#46+agenda`, `#47+agenda`) | `#46+#47` auto-merge en `app.spec.ts`; `#46+agenda` auto-merge en `app.spec.ts` con colisión semántica en `FileStorage`; `#47+agenda` **CONFLICT (content)** en `docs/functional-specification/parity-matrix.md` |
