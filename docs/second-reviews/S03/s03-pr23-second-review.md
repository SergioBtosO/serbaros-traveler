# PR #23 (`feature/S03-migracion-adaptadores`): revisión independiente y segunda opinión (`second-reviewer`)

> **Archivo:** segunda opinión emitida por Gemini CLI (rol `second-reviewer`) sobre el PR #23 y comprobada por el coordinador. M1, M2 y M3 se reprodujeron en la rama antes de aplicarlos. Una corrección: el binario de Chromium de Playwright sí está instalado en el equipo (`%LOCALAPPDATA%\ms-playwright\chromium-1255`), así que la imposibilidad de lanzar las E2E era del entorno de Gemini. La evidencia de la CI que cita es correcta. Se archiva el 26-nov-2026.

> **Agente:** `second-reviewer`, en modo solo lectura sobre el repositorio (sin modificaciones en código, documentación, ADR, fixtures ni `legacy/`, y sin commits, pushes, merges ni comentarios en GitHub).
> **Fecha:** 26-nov-2026.
> **Base:** `main` en `4775493a786d89ba319e0a9c9a058816f4bbab58` (`4775493`, tras fusionar #20, #22 y #21).
> **PR revisado:** #23 «S03: migración legacy e import/export, PR 2 de 2 · adaptadores, B1, m8, m9, m11 y D-30 (TV1-022/023/024)».
> **Rama / HEAD:** `origin/feature/S03-migracion-adaptadores` en `eba719f14851254c570179eeec1fc0d31bda16a1` (`eba719f`, 10 commits sobre `main`).
> **Skills de referencia:** `code-review`, `hexagonal-architecture` y `ddd-light-modeling`.

---

## 1. Alcance (rama, commit, archivos revisados)

- **Diff completo:** `git diff --stat main...origin/feature/S03-migracion-adaptadores` → **65 archivos modificados** (`+2797 / -950`).
- **Commits en la rama (10):** `8bc0fe2`, `c79f880`, `cfc7cf6`, `b5cd6a4`, `8d261e5`, `23e7e83`, `37169d4`, `1bbd99e`, `1186a47`, `eba719f`.
- **Documentación y reglas contrastadas:**
  - `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.claude/agents/second-reviewer.md`.
  - `docs/agent-work/S03-decisiones-po.md` (`D-24` a `D-30`).
  - `planning/borradores/S03-second-review.md` y `planning/borradores/S03-resolucion.md`.
  - `docs/architecture/hexagonal-architecture.md` (§1, §3, §4, §6, §7, §8.1, §9, §11), `feature-template.md`, `domain-model.md` §7.
  - ADR-005, ADR-007, ADR-009, ADR-014, ADR-017, ADR-018, ADR-019 y ADR-023.
  - `docs/functional-specification/parity-matrix.md` y `docs/testing/fixtures/legacy/` (README y lista completa de fixtures y edge-cases).
- **Código inspeccionado en la copia de la rama (`origin/feature/S03-migracion-adaptadores`):**
  - Raíz y shell: `app/src/app/app.ts`, `app.config.ts`, `app.routes.ts`, `app.spec.ts`, `core/shell/shell.routes.ts`, `core/shell/shell.component.{ts,html}`.
  - Kernel e infraestructura compartida: `shared/kernel/application/local-data-eraser.ts`, `shared/infrastructure/shared-infrastructure.providers.ts`, `shared/infrastructure/db/{traveler-db.ts, traveler-db.spec.ts, data-portability-tables.ts, dexie-local-data-eraser.ts, dexie-local-data-eraser.spec.ts, dexie-trip-scoped-data-eraser.ts, dexie-trip-scoped-data-eraser.spec.ts}`, `shared/ui/confirm-dialog.component.ts`, `shared/components/alert-dialog/alert-dialog.component.ts`.
  - `profile`: `public-api.ts`, `profile.providers.ts`, `application/{restore-traveler-profile.use-case.ts, restore-traveler-profile.spec.ts}`, `infrastructure/dexie/dexie-traveler-profile-repository.ts`, `presentation/profile.page.ts`.
  - `trips` y `planning` (puertas de entrada): `trips/application/{import-trip.use-case.ts, delete-trip.use-case.ts}`, `trips/domain/trip.ts`, `trips/infrastructure/dexie/{dexie-trip-repository.ts, trip-record-mapper.ts}`, `planning/application/trip-plan.use-cases.ts`, `planning/domain/trip-plan.ts`, `planning/infrastructure/dexie/dexie-trip-plan-repository.ts`.
  - `data-portability` completo: `data-portability.{providers,routes}.ts`, `legacy-notice.providers.ts`, `ui.ts`, `domain/{backup-format, backup-retention, id-remap, import-limits, import-plan, legacy-dump, pending-trip-payload, portable-trip}.ts`, `domain/{backup-retention,pending-trip-payload}.spec.ts`, `application/{apply-import.use-case, backup-store, data-portability-errors, export-backup.use-case, legacy-data.use-cases, legacy-format-reader, legacy-notice-state, legacy-storage-reader, migration-log, pending-trip-payload-store, portability.queries, preview-import.use-case, profile-gateway, restore-backup.use-case, trip-data-gateway, trip-preparation, verify-applied}.ts`, `infrastructure/dexie/{dexie-backup-store, dexie-legacy-notice-state, dexie-migration-log, dexie-pending-trip-payload-store, dexie-trip-data-gateway}.ts`, `infrastructure/trips/portable-trip-mapper.ts`, `infrastructure/legacy-format/{json-legacy-format-reader, normalize-legacy-trip}.ts`, `infrastructure/file/browser-file-exporter.ts`, `infrastructure/legacy-storage/browser-legacy-storage-reader.ts`, `infrastructure/profile/profile-query-gateway.ts`, `presentation/{backup.page, legacy-data-notice.component, legacy-export-dialog.component, portability-messages, portability.store}.ts`, `testing/{in-memory-portability-doubles, legacy-fixtures, portability-harness}.ts`, y sus specs unitarios, de integración (`data-portability.integration.spec.ts`, `legacy-data.integration.spec.ts`, `import-export.integration.spec.ts`, `portable-trip-mapper.spec.ts`, `dexie-portability-stores.spec.ts`) y E2E (`e2e/{data-portability, smoke, trips}.spec.ts`).
  - Configuración y guardarraíles: `app/eslint.config.js`, `app/.dependency-cruiser.cjs`, `app/playwright.config.ts`, `app/tools/serve-dist.mjs`.

---

## 2. Comprobaciones con evidencia (hechos verificados)

> **Entorno de comprobación:** copia limpia extraída con `git archive origin/feature/S03-migracion-adaptadores` en `%TEMP%\pr23-review`, con `npm ci --offline` dentro de `app/` (eliminada por completo tras la verificación; `Test-Path` = `False` y `git status -s` en el repositorio = vacío).

| Comprobación | Fuente / comando | Resultado verificado |
|---|---|---|
| CI del PR #23 | `gh pr view 23 --json statusCheckRollup` y `gh run view 45843524807 --log` | **OK.** «Guardarraíles del repositorio» y «App web» en `SUCCESS`. |
| Fuente legacy intacta | `Get-FileHash -Algorithm SHA256` frente a `legacy/SHA256SUMS` *(nota: `sha256sum.exe` falló en sandbox por `NtCreateDirectoryObject` de MSYS2)* | **OK.** `legacy/index.html` = `5279957d444f335b423baef5505614f165c748113024bbb80c02faf40b228001` y `reference/index-diseno.html` = `d6e2e52ba3e0521e6840f2b19360ffe035cffe5aac0b039ae3b0fc0685e2acb4`. |
| Lint | `npm run lint` (copia) | **OK.** `All files pass linting.` |
| Formato | `npm run format:check` (copia) | **OK.** `All matched files use Prettier code style!` |
| Typecheck | `npm run typecheck` (copia) | **OK.** `tsc` de `app`, `spec` y `e2e` con código 0. |
| Fronteras de arquitectura | `npm run arch` (copia) | **OK.** `0` violaciones (**408 módulos**, 1679 dependencias). Coincide con el PR. |
| Autoprueba de arquitectura | `npm run arch:selftest` (copia) | **OK.** **61 infracciones** sembradas detectadas en **27 reglas**, 0 falsos positivos. |
| Casos financieros | `npm run check:cases` (copia) | **OK.** 18 casos válidos; 17 bloques `net` suman `0.00`. |
| Tests unitarios e integración | `npm run test:ci` (copia) | **OK.** **48 archivos, 373 tests pasados** (8,98 s). Coincide exactamente con el PR. |
| Build de producción | `npm run build` (copia) | **OK.** **Inicial total: 504.43 kB** raw (**126.87 kB** transferidos): `main` 412.40 kB + `styles` 92.03 kB. Chunks lazy: `data-portability-routes` 49.54 kB, `backup-page` 15.12 kB, `shell-routes` 77.80 kB. Coincide exactamente con el PR (`504,43 kB`). *(El primer intento encadenado falló al escribir `dist/` con `EPERM` transitorio en Windows sandbox; la reejecución directa terminó con código 0.)* |
| E2E Playwright (`--workers=1`) | Ejecución local en copia vs. log CI `45843524807` | **No ejecutable localmente** porque `C:\Users\serba\AppData\Local\ms-playwright` no existe en este equipo (`Executable doesn't exist at ...\chromium_headless_shell-1255\...`). **Verificado en el log de CI (`45843524807`):** `Running 36 tests using 1 worker` → **34 passed, 2 skipped** (53,3 s). Los 2 omitidos corresponden a `smoke.spec.ts:139` (`test.skip(isMobile)`) y `smoke.spec.ts:261` (`test.skip(!isMobile)`). |
| Código muerto / logs / PII | Búsqueda recursiva en `app/src/app` y `docs/testing` | **OK con notas.** `MigrateLegacyStorage` eliminado del flujo. Único `console.*` propio: `theme.store.ts:37` (solo código). Sin PII real; único correo real en código es el destinatario explícito de D-30 `sergio.barrientos@serbaros.com` (`legacy-dump.ts:11` y sus tests). |
| Comportamientos prohibidos (`AGENTS.md`) | Revisión de código y specs | **OK.** No sobrescribe por título (`import-plan.ts:144-169`, `apply-import.use-case.ts`), no reemplaza todo sin backup (`resolveStrategy` exige `requiresBackup: true`, `apply-import.use-case.ts:68-82`), `BrowserLegacyStorageReader` solo llama a `getItem` (`browser-legacy-storage-reader.ts:18-27`), `EraseAllData` no toca `localStorage` (`dexie-local-data-eraser.ts:10-14`), y las portadas se conservan en `legacyPayloads` sin borrado silencioso. |

---

## 3. Validación de historias (TV1-022, TV1-023, TV1-024) y DoD de S03

### Historias de data-portability

| ID | Alcance (incl. D-30) | Estado | Evidencia y matices |
|---|---|---|---|
| `TV1-022` | Migración / volcado manual sin pérdida de v4 y v3/v2, `legacyPayloads` (B1 opción A), round-trip, idempotencia y origen intacto | **Cumplida con observaciones** | **Hecho verificado:** `LegacyDataNoticeComponent` (`app.ts:17-19`) avisa si existen claves de datos (`DATA_KEYS` en `legacy-data.use-cases.ts:17-22`) y no está cerrado; `ExportLegacyData` genera `serbaros-traveler-legacy-dump` v1 literal con PII tras confirmar el aviso; `DismissLegacyNotice` guarda `legacyNotice.dismissedAt` en `meta` (TravelerDb v3) sin tocar `localStorage`. `DexieTripDataGateway` + `portable-trip-mapper.ts` traducen a `Trip`/`TripPlan` + `legacyPayloads` en `TransactionRunner.run(...)` y `portable-trip-mapper.spec.ts:36-61` verifica **todos** los fixtures de archivo contra `ImportTrip`/`ImportTripPlan` reales y `countTrip` sin pérdida. **Gap menor:** falta test de subida `v2 → v3` en `traveler-db.spec.ts` (ver M2). |
| `TV1-023` | Tema y perfil con PII minimizada | **Cumplida** | Tema intacto en `localStorage` (`serbaros_traveler_theme_v1`) y excluido como disparador de aviso (`legacy-data.use-cases.ts:17-22`). Por D-30 no hay migración automática del perfil legacy. `RestoreTravelerProfile` en `profile/public-api.ts:12-15` restaura el perfil dentro de la transacción de `RestoreBackup` (`dexie-trip-data-gateway.ts:116`), sin guardar `legacyId` en `ProfileRecord` (`profile-gateway.ts:8-9`, C1). |
| `TV1-024` | Import/export versionado: límites, validación, vista previa, confirmación, backup previo, retención (m8), borrado local (m11) y `/respaldo` diferido | **Cumplida con cambios** | `PreviewImport`, `ApplyImport`, `ExportBackup` (excluye PII y adjuntos por defecto), `RestoreBackup`, retención de 5 por motivo (`backup-retention.ts`), `EraseAllData` (D-26), carga diferida en `shell.routes.ts:45-51` (`data-portability.routes.ts`) y E2E en `e2e/data-portability.spec.ts`. **Hallazgo mayor (M1):** `BackupPage` no muestra `lastImport().warnings`, por lo que los avisos emitidos durante `conform()` (`AMOUNT_ROUNDED`, `STOP_NOT_FOUND`, `AMBIGUOUS_STOP_NAME`, `STOP_WITHOUT_COORDINATES`) quedan ocultos al usuario. |

### Checklist de la DoD de S03 (guía consolidada §5 S03 y resolución de S03)

| Criterio DoD S03 | Estado | Evidencia |
|---|---|---|
| **Migración repetible sin pérdida** | **Cumplida (bajo D-30)** | Bajo D-30 la migración es exportación literal de claves + importación manual repetible (como copia o reemplazo por id/legacyId con `Trip`/`TripPlan` + `legacyPayloads`). Probado sin pérdida de `countTrip` para todos los fixtures contra `ImportTrip`/`ImportTripPlan` reales (`portable-trip-mapper.spec.ts:49-61`), en integración Dexie (`data-portability.integration.spec.ts:51-64`), en round-trip v5 (`import-export.integration.spec.ts:279-297`, `legacy-data.integration.spec.ts:58-86`) y en E2E (`e2e/data-portability.spec.ts:94-153`). |
| **Backup restaurable** | **Cumplida** | `snapshotCurrentData` guarda snapshot v5 completo (`includePersonalData: true, includeAttachments: true`) antes de reemplazar/restaurar; `RestoreBackup` exige confirmación (D-21), verifica SHA-256, guarda `pre-restore`, revoca `MigrationRecord` posteriores (M3) y restaura viajes, `legacyPayloads` y perfil en una transacción. Probado en integración (`import-export.integration.spec.ts:147-161, 193-215, 306-319`). |
| **Los componentes no conocen Dexie** | **Cumplida** | `npm run arch` (408 módulos, 0 violaciones) y `npm run arch:selftest` (61 infracciones en 27 reglas). `DR-05`, `DR-13b`, `DR-13c` y `DR-15c` verificados. |
| **Dominio sin framework** | **Cumplida** | `DR-01`, `DR-01b`, `DR-02`, `DR-02b` y `DR-03` verificados por `depcruise` y ESLint. `LegacyDump`, `backup-retention` y `PendingTripPayload` son TypeScript puro. |
| **Documentación de cierre de S03** | **Parcial (pendiente fuera de este PR)** | Este PR actualiza `S03-decisiones-po.md` (D-30), `ADR-005`, `ADR-007` y `parity-matrix.md` (`P01`, `P07`, `RN-68`, `D1c-2/3/4`, `D-30`). Sigue pendiente de actualizar `hexagonal-architecture.md` (§3, §4, §8.1; ver M3), decidir `m2`/`m4`/`O3`/`O4` y generar `docs/agent-work/S03-informe.md` y `docs/reports/S03/` para cerrar formalmente el sprint. |

---

## 4. Seguimiento de B1, m8, m9, m11 y D-30

| Elemento | Compromiso | Estado | Evidencia exacta |
|---|---|---|---|
| **B1 (opción A)** | `DexieTripDataGateway` escribe `Trip`/`TripPlan`, `legacyPayloads` y perfil en una sola transacción; `verifyApplied` cuenta todo; importes con `moneyFromDecimal` + aviso (ADR-018); `joinCity`/`leaveCity` → `StopId` (C11) | **Cumplido en núcleo/persistencia; gap en UI (M1)** | `dexie-trip-data-gateway.ts:25-40, 70-118`, `pending-trip-payload.ts:53-92`, `portable-trip-mapper.ts:136-146, 340-348, 501-502, 559-560`, `dexie-trip-scoped-data-eraser.ts:14-16`, `data-portability.integration.spec.ts:51-110`. `verifyApplied` (`verify-applied.ts:11-36`) valida recuentos sobre `exportAll()`, que recombina `Trip`/`TripPlan` + `legacyPayloads`. Falta mostrar `lastImport().warnings` en `BackupPage` (M1). |
| **m8** | Retención de los 5 últimos backups por motivo, con aviso antes de podar | **Cumplido** | `backup-retention.ts:7, 16-43`, `trip-preparation.ts:127-129`, `backup.page.ts:209-212, 222-224, 356-362`, `backup-retention.spec.ts:9-33`, `import-export.integration.spec.ts:163-174`, `backup.page.spec.ts:97-101`. |
| **m9** | `RestoreTravelerProfile` en `profile/public-api.ts`, dentro de la transacción; `legacyId` no se guarda (C1) | **Cumplido** | `profile/public-api.ts:12-15`, `restore-traveler-profile.use-case.ts:26-41`, `dexie-trip-data-gateway.ts:116`, `profile-gateway.ts:8-9`, `restore-traveler-profile.spec.ts`, `data-portability.integration.spec.ts:100-110`. |
| **m11 (D-26)** | `EraseAllData` borra solo IndexedDB, con confirmación y opción de exportar antes, sin tocar `localStorage` | **Cumplido** | `local-data-eraser.ts`, `dexie-local-data-eraser.ts:10-14`, `legacy-data.use-cases.ts:117-131`, `backup.page.ts:279-312, 330-336, 415-417`, `dexie-local-data-eraser.spec.ts`, `legacy-data.integration.spec.ts:113-122`, `e2e/data-portability.spec.ts:135-146`. |
| **D-30** | Migración manual: aviso en raíz (también en portada) con «Exportar mis datos» (volcado completo + aviso PII + correo `sergio.barrientos@serbaros.com`) y «Empezar de cero» (confirmación + `meta` en `TravelerDb` v3, sin borrar legacy); `/respaldo` exporta e importa el volcado; sin `MigrateLegacyStorage` automático | **Cumplido** | `app.ts:17-19`, `legacy-data-notice.component.ts`, `legacy-export-dialog.component.ts`, `legacy-dump.ts`, `legacy-data.use-cases.ts`, `dexie-legacy-notice-state.ts`, `traveler-db.ts:35, 52, 67`, `json-legacy-format-reader.ts:49, 189-200`, `backup.page.ts:249-277`, `e2e/data-portability.spec.ts:52-153`. |

---

## 5. Hallazgos por severidad

### Bloqueantes
Ninguno. Los requisitos de seguridad, atomicidad, no pérdida de datos, D-30, B1, m8, m9, m11 y presupuesto del bundle están implementados y verificados sin regresiones en las fronteras hexagonales ni en `legacy/`.

### Mayores

**[M1] `BackupPage` no muestra los avisos generados tras aplicar la importación (`ImportSummary.warnings`), ocultando `AMOUNT_ROUNDED`, `STOP_NOT_FOUND`, `AMBIGUOUS_STOP_NAME` y `STOP_WITHOUT_COORDINATES`.**
- **Evidencia (hecho verificado):**
  - `PreviewImport.execute` (`preview-import.use-case.ts:30-33`) solo ejecuta `reader.parseFile(...)` + `buildImportPlan(...)`; **no** llama a `gateway.conform(...)`.
  - `DexieTripDataGateway.conform(...)` se ejecuta en `ApplyImport.execute` (`apply-import.use-case.ts:116`) y sus avisos (`AMOUNT_ROUNDED` de ADR-018, `AMBIGUOUS_STOP_NAME` y `STOP_NOT_FOUND` de C11, `STOP_WITHOUT_COORDINATES` de `toRoute` y `VALUE_DEFAULTED` de `toDomain`) se devuelven en `ImportSummary.warnings` (`apply-import.use-case.ts:133`).
  - `PortabilityStore.apply` guarda ese resultado en `this.lastImport.set(result.value)` (`portability.store.ts:87`), pero la plantilla de `BackupPage` (`backup.page.ts:190-198`) solo renderiza `imported.written.length` y `imported.backupId`, sin leer `imported.warnings`.
  - `WARNING_TEXT` (`portability-messages.ts:43-51`) sí tiene los textos traducidos para todos esos códigos, pero la UI nunca los llega a mostrar para avisos emitidos en `conform()`.
- **Impacto:** El usuario (o el PO al cargar un volcado) no es informado del redondeo de importes (exigido por ADR-018 y D-30/B1), de paradas omitidas sin coordenadas (m2) ni de paradas no encontradas/ambiguas al mapear `joinCity`/`leaveCity` → `StopId` (C11).
- **Recomendación (antes de fusionar, ~20–30 min):**
  - Mostrar en `backup.page.ts:190-198` (dentro del bloque `@if (store.lastImport(); as imported)`) la lista deduplicada de avisos nuevos o de ajuste (`AMOUNT_ROUNDED`, `STOP_NOT_FOUND`, `AMBIGUOUS_STOP_NAME`, `STOP_WITHOUT_COORDINATES`, `VALUE_DEFAULTED`, `ORPHAN_REFERENCE`), o bien ejecutar `conform` ya en `PreviewImport` para que aparezcan antes de pulsar «Importar» (ideal: ambos, o al menos mostrarlos en `lastImport` antes del merge y añadir test en `backup.page.spec.ts`).

**[M2] `traveler-db.spec.ts` no prueba la subida de esquema `v2 → v3` conservando viajes ni datos de S03.**
- **Evidencia (hecho verificado):**
  - `traveler-db.ts:31`: «Versiones (nunca se edita una ya publicada; se añade otra con su `upgrade` y su test)». La versión 3 añade la tabla `meta` (`traveler-db.ts:67`).
  - `traveler-db.spec.ts:51-69` solo mantiene el test heredado `'actualizar de v1 a v2 conserva el perfil guardado en S02'`, que abre una BD Dexie `v1` únicamente con la tabla `profile` y la sube a `TravelerDb` (`v3`). No hay ningún test que cree una BD `v2` (con `profile`, `trips`, `tripPlans`, `backups`, `migrations` y `legacyPayloads`) y verifique que al abrir `TravelerDb` `v3` se conservan tanto el perfil como los viajes y payloads.
- **Impacto:** Falta la prueba explícita de migración de esquema `v2 → v3` sin pérdida para los usuarios/entornos que ya tengan datos de la versión 2 de IndexedDB.
- **Recomendación (antes de fusionar, ~15 min):** añadir un test en `traveler-db.spec.ts` que siembre una BD Dexie `v2` con `profile`, `trips`, `tripPlans`, `backups` y `legacyPayloads`, la cierre, abra `TravelerDb` (`v3`) y compruebe `db.verno === 3` y la integridad de todas las tablas.

**[M3] `docs/architecture/hexagonal-architecture.md` (§3, §4 y §8.1) queda desalineado respecto a D-30 y a los puertos reales introducidos en PR #23.**
- **Evidencia (hecho verificado):**
  - `hexagonal-architecture.md:70` (§3) sigue listando `MigrateLegacyStorage` y `GetMigrationStatusQuery` (eliminados en PR #23) y omite `GetLegacyDataStatusQuery`, `ExportLegacyData`, `DismissLegacyNotice` y `EraseAllData`.
  - `hexagonal-architecture.md:67` (§3) y `107` (§4) atribuyen `EraseAllData` / `DataEraser` (`DexieDataEraser`) a `profile` cuando en PR #23 `LocalDataEraser` / `DexieLocalDataEraser` viven en `shared/kernel` y `shared/infrastructure/db`, y `EraseAllData` vive en `data-portability`.
  - `hexagonal-architecture.md:103` (§4) no lista `LegacyNoticeState` (`DexieLegacyNoticeState`), `PendingTripPayloadStore` (`DexiePendingTripPayloadStore`) ni `MigrationLog` (`DexieMigrationLog`), y la línea `124` (`TripDataGateway`) aún no menciona `profile` (`RestoreTravelerProfile`, m9) ni `legacyPayloads` (B1).
  - `hexagonal-architecture.md:170-180` (§8.1 «Migración LocalStorage → IndexedDB») sigue describiendo la ejecución automática de `MigrateLegacyStorage` al arrancar, contradiciendo `D-30` y `ADR-005:56-60`.
- **Impacto:** Cualquier agente o desarrollador que lea `hexagonal-architecture.md` antes de S04/S05 recibirá instrucciones contradictorias sobre el flujo de arranque, los puertos de `data-portability` y la ubicación de `EraseAllData`.
- **Recomendación (antes de fusionar o en el PR de cierre documental de S03, ~20 min):** actualizar §3, §4 y §8.1 de `hexagonal-architecture.md` para reflejar D-30, `LocalDataEraser`, `LegacyNoticeState`, `PendingTripPayloadStore` y la ausencia de migración automática.

### Menores

**[m1] Concurrencia entre pestañas al restaurar un snapshot (`RestoreBackup`): un viaje creado entre `gateway.list()` y `gateway.apply()` sobrevive a la restauración.**
- **Evidencia:** `restore-backup.use-case.ts:67, 92` lee `current = await this.gateway.list()` **fuera** de la transacción de `DexieTripDataGateway.apply`, antes de crear el snapshot `pre-restore`, y calcula `delete: current.map((t) => t.id).filter((id) => !keep.has(id))`. `verifyApplied` (`verify-applied.ts:26-31`) solo comprueba que los `changes.delete` ya no están.
- **Impacto:** En condiciones normales no ocurre; si otra pestaña crea un viaje nuevo justo entre `list()` y `apply()`, ese viaje no entra en `changes.delete` y queda mezclado tras restaurar (aunque sí queda guardado en `pre-restore`).
- **Recomendación:** Añadir en `TripChanges` una opción `replaceAll?: boolean` (o calcular los viajes a borrar dentro de la transacción cuando `RestoreBackup` lo pida). Puede hacerse en S04/S05 si no se prioriza antes del merge.

**[m2] Un `legacy-dump` con `v4` ilegible y sin `v3/v2` devuelve `IMPORT_NOTHING_TO_IMPORT` ocultando la causa (`LEGACY_V4_UNREADABLE`).**
- **Evidencia:** `json-legacy-format-reader.ts:197-199` llama a `this.parseStorage(snapshot, now, { useOlderFormats: true })`; si `v4` está truncado y no hay `v3/v2`, `parsed.trips.length === 0` y la línea 198 devuelve `err(IMPORT_ERRORS.empty())` («El archivo no contiene viajes») descartando `parsed.warnings` (`LEGACY_V4_UNREADABLE`). Si sí hay `v3/v2`, funciona correctamente y muestra el aviso (`legacy-data.integration.spec.ts:88-99`).
- **Impacto:** Diagnóstico menos claro si un usuario exporta un volcado cuyo `serbaros_tracker_multitrip_v4` estaba corrupto y no tenía `v3/v2`.
- **Recomendación:** Si `parsed?.warnings` incluye `LEGACY_V4_UNREADABLE` y `trips.length === 0`, devolver un error o mensaje específico que indique que `v4` estaba dañado y no había datos `v3/v2` alternativos.

**[m3] `nextToPrune` y `backupsToPrune` pueden discrepar en desempate si dos respaldos del mismo motivo comparten el mismo `createdAt` exacto.**
- **Evidencia:** `backup-retention.ts:24` ordena descendente (`b.createdAt.localeCompare(a.createdAt)`) y corta desde `keep`, mientras `nextToPrune` (`backup-retention.ts:41`) ordena ascendente (`a.createdAt.localeCompare(b.createdAt)`) y toma `same[0]`. Si `backups` viene de `DexieBackupStore.list()` (`orderBy('createdAt').reverse()`) con dos filas de igual `createdAt` `[B, A]`, `backupsToPrune` podará `A` y `nextToPrune` marcará `B` (en JavaScript moderno `Array.prototype.sort` es estable, por lo que conserva el orden relativo en empates).
- **Impacto:** Muy bajo; solo ocurre si dos snapshots del mismo motivo se crean en el mismo milisegundo (`clock.now()` idéntico).
- **Recomendación:** Usar el mismo criterio determinista (por ejemplo desempatar por `id`) en ambos helpers de `backup-retention.ts`.

**[m4] Falta comprobación explícita de `isUnsafeKey` en `toPaintedCountries` y parámetro sin usar `legacySources` en `snapshotCurrentData`.**
- **Evidencia:**
  - `portable-trip-mapper.ts:443-456` asigna `out[clean] = ...` sobre `{}`. Aunque `JsonLegacyFormatReader` ya filtró claves inseguras con `isUnsafeKey`, `toDomain` es una función pública del módulo de mapper y no aplica defensa en profundidad para `clean === '__proto__'`.
  - `trip-preparation.ts:104, 114` mantiene `legacySources?: readonly LegacySourceSnapshot[]`, que ya no usa ningún llamador tras retirar `MigrateLegacyStorage` (solo queda usado como parámetro opcional sin consumidores).
- **Recomendación:** Añadir `if (!clean || isUnsafeKey(clean))` en `toPaintedCountries` y limpiar `legacySources` si ya no se prevé utilizarlo (o documentarlo si se reserva para S05/S06).

**[m5] Pendientes de S03 fuera de este PR (verificados como abiertos o anotados, no bloqueantes para #23).**
- **Pendientes del PO anotados correctamente en el PR:**
  - `m2` (paradas sin coordenadas válidas omitidas del modelo con `STOP_WITHOUT_COORDINATES`).
  - Borrado futuro de las claves legacy (`D-30` / `D-26`).
- **Otros pendientes de S03 para el cierre del sprint (de `S03-resolucion.md`):**
  - `m3`: `LinkedMemberRenamer` (`RN-65`, sigue «Parcial» en `parity-matrix.md:108`; `S03-resolucion.md` lo situó al cerrar S03 o inicio de S04).
  - `m4`, `O3`, `O4`: preguntas abiertas al PO en la ronda de cierre de S03.
  - `m10`: `TripSummary` en `trips/public-api.ts` (situado en inicio de S04).
  - Documentos finales de cierre de S03: `docs/agent-work/S03-informe.md` y `docs/reports/S03/`.

### Observaciones

- **O1 (Validación cruzada de `RestoreBackup`):** `verifyApplied` (`verify-applied.ts:11-36`) comprueba los viajes y sus recuentos en `exportAll()`, pero no verifica `profiles.current()` cuando `RestoreBackup` restaura un perfil (`m9`). Dado que `RestoreTravelerProfile` ejecuta `profiles.save(...)` dentro de la misma transacción Dexie y lanza `InvalidProfileError` si falla, el riesgo de escritura parcial está cubierto por la transacción; aun así, conviene tenerlo presente.
- **O2 (Accesibilidad del aviso y `/respaldo`):**
  - `LegacyDataNoticeComponent` usa `<section role="region" aria-labelledby="legacy-notice-title">` (`<h2>`), `role="status"` para confirmaciones y `tr-confirm-dialog` / `tr-legacy-export-dialog` (sobre `ZardAlertDialogComponent`, que guarda `previouslyFocused` en `alert-dialog.component.ts:161` y lo restaura al cerrar en `218-220`).
  - `BackupPage` etiqueta correctamente el selector de archivo (`for="import-file"`), agrupa los radios en `<fieldset><legend>`, usa `role="alert"` y `role="status"`, y etiqueta las listas con `aria-label`.
  - No hay verificación automatizada explícita en `e2e/data-portability.spec.ts` de retorno de foco al cerrar los diálogos de `/respaldo` o del aviso (aunque el componente subyacente `tr-confirm-dialog` sí lo implementa y está probado en `e2e/trips.spec.ts:98-105, 136-140`).
- **O3 (`ADR-014` y `ADR-023`):** Conviene añadir una línea en `ADR-014` mencionando el formato `legacy-dump` (`serbaros-traveler-legacy-dump` v1, D-30) y en `ADR-023` la medición actual del bundle tras S03 (`504,43 kB` raw / `126,87 kB` transferidos).

---

## 6. Mejoras priorizadas

| # | Mejora | Por qué | Esfuerzo / impacto | Cuándo |
|---|---|---|---|---|
| 1 | **M1:** Mostrar `lastImport().warnings` en `BackupPage` (y/o ejecutar `conform` en `PreviewImport`) + test en `backup.page.spec.ts` | Hoy `AMOUNT_ROUNDED` (ADR-018), `STOP_NOT_FOUND`/`AMBIGUOUS_STOP_NAME` (C11) y `STOP_WITHOUT_COORDINATES` (m2) se calculan en `ApplyImport` pero nunca se ven en la UI | Bajo (~25 min) / **Alto** | **Antes de fusionar #23** |
| 2 | **M2:** Añadir test de subida `v2 → v3` en `traveler-db.spec.ts` conservando `profile`, `trips`, `tripPlans`, `backups` y `legacyPayloads` | Verifica explícitamente la migración de esquema de S03 sin pérdida de datos | Muy bajo (~15 min) / **Medio-Alto** | **Antes de fusionar #23** |
| 3 | **M3:** Actualizar `docs/architecture/hexagonal-architecture.md` (§3, §4, §8.1) a D-30 y `LocalDataEraser` | Elimina referencias obsoletas a `MigrateLegacyStorage` y `DataEraser` en `profile` | Bajo (~20 min) / **Medio-Alto** | **Antes de fusionar #23** *(o inmediatamente en el PR de cierre de S03 si se prefiere no tocar más archivos fuera de `data-portability` en #23)* |
| 4 | **m1, m2, m3, m4:** `replaceAll` transaccional en `RestoreBackup`, error específico cuando `legacy-dump` tiene `v4` corrupto sin `v3/v2`, desempate por `id` en `backup-retention.ts` y `isUnsafeKey` en `toPaintedCountries` | Robustez de concurrencia, diagnóstico de archivos corruptos y defensa en profundidad | Bajo / Medio | **Siguiente PR / cierre S03 o inicio S04** |
| 5 | **m5 + O3:** Ronda de cierre del PO (`m2`, `m4`, `O3`/`O4`, borrado futuro de legacy), `LinkedMemberRenamer` (`m3`/RN-65), nota en `ADR-014`/`ADR-023`, `S03-informe.md` y `docs/reports/S03/` | Necesario para dar por cerrada la DoD documental y funcional de S03 | Medio / Alto | **PR de cierre de S03** |

---

## 7. Veredicto

- **Veredicto sobre el PR #23:** **APROBAR CON CAMBIOS** (acotados y rápidos: **M1** y **M2** antes de fusionar, más **M3** antes de fusionar o en el PR inmediato de cierre documental).
  - La arquitectura hexagonal, la transaccionalidad de `DexieTripDataGateway`, el almacenamiento de `legacyPayloads` (B1 opción A), la retención de backups (m8), la restauración transaccional del perfil (m9), el borrado exclusivo de IndexedDB (m11 / D-26), la migración manual con volcado completo y aviso de PII (D-30), las reglas de seguridad de importación, el bundle inicial (`504,43 kB`, muy por debajo de `650 kB`) y la CI en GitHub están sólidos y verificados.
- **¿Puede cerrarse S03 tras este PR?**
  - **En cuanto a código de `data-portability` (TV1-022, TV1-023, TV1-024): sí**, una vez atendidos **M1** y **M2**.
  - **Cierre formal del sprint S03: condicionado al PR de cierre documental** que incorpore:
    1. actualización de `hexagonal-architecture.md` (**M3**) si no se incluye en #23;
    2. resolución con el PO de las preguntas abiertas (`m2`, `m4`, `O3`, `O4` de S03 y el borrado futuro de claves legacy), más la decisión o ejecución de `m3` (`LinkedMemberRenamer`, `RN-65`);
    3. `docs/agent-work/S03-informe.md`, `docs/reports/S03/` y el archivo de las segundas opiniones y resolución en `docs/second-reviews/S03/`.

> *Nota de alcance de evidencia:* todas las comprobaciones de lint, formato, typecheck, arquitectura (`depcruise` y selftest), casos financieros, 373 tests unitarios/integración, build de producción y hashes de `legacy/` se ejecutaron y verificaron localmente sobre una copia de la rama (eliminada al terminar). Las pruebas E2E de Playwright no pudieron lanzarse localmente por ausencia de binarios de navegador en `%LOCALAPPDATA%\ms-playwright`; su resultado (34 pasados, 2 omitidos por proyecto móvil/escritorio) se constató directamente en el log del job de CI de GitHub Actions (`run 45843524807`).
