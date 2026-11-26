# S03: revisión independiente y segunda opinión (`second-reviewer`)

> **Archivo:** segunda opinión de Claude Code (subagente `second-reviewer`) sobre los PR #20, #22 y #21 y el #18. Su resolución está en `s03-resolucion.md`. Se archiva tal cual el 26-nov-2026.

> **Agente:** `second-reviewer`, en modo solo lectura. Los builds, la E2E y las sondas se hicieron en copias del scratchpad (`git archive` de cada rama, más un árbol combinado #22+#21 sacado con `git merge-tree`). Cada copia tenía una unión NTFS hacia `app/node_modules`, que se retiró con `rmdir`. Al terminar, `git status` del repo da 0 cambios, `app/node_modules` está intacto (316 entradas) y no queda `app/.arch-selftest/`. `git merge-tree --write-tree` solo dejó objetos sueltos en `.git/objects`, sin refs ni cambios en el árbol de trabajo.
> **Fecha:** 26-nov-2026. **Base:** `main` en `c517e57`.
> **Alcance:**
> - PR #20 `feature/S03-dominio-viajes`, HEAD `562c3a2`, 4 commits.
> - PR #22 `feature/S03-persistencia-viajes`, HEAD `0ab14ef`, 14 commits (4 de #20 y 10 propios).
> - PR #21 `feature/S03-migracion-import-export`, HEAD `d030b8c`, 3 commits.
> - PR #18 ya fusionado: `95fcb5c..5ffaecf`, 5 commits.
>
> **Skills de referencia:** `code-review`, `hexagonal-architecture` y `ddd-light-modeling`.

---

## 1. Resumen ejecutivo

**Veredicto general: APROBAR CON CAMBIOS.** No hay ningún bloqueante para fusionar #20, #22 o #21 tal como están. Hay **un bloqueante de diseño (B1) para el PR 2 de migración y para cerrar TV1-022 y S03**.

| PR | Veredicto | Qué hacer antes de fusionar |
|---|---|---|
| #20 dominio | **Aprobar** | M5 se puede cerrar con un registro documental, antes de dar TVA-006 por Hecho |
| #22 persistencia | **Aprobar con cambios** | M1 (bundle a 0,55 kB del aviso), M4 (rehidratación sin validar enumerados ni UUID) y m5 (commit `wip`) |
| #21 migración, PR 1 | **Aprobar con cambios** | M2 (v4 ilegible → migra v3 en silencio), M3 (restaurar el snapshot previo a migrar impide volver a migrar) y m1 (claves `__proto__`) |
| #18 (fusionado) | **Cumplido** | Las sondas confirman M4, m11, DR-08c y DR-13c. Queda O5 abierto |

Lo bueno:
- **Dominio puro y bien modelado.** Es inmutable, devuelve `Result` con códigos estables y los comandos no tocan `meta`. Las invariantes RN-01–RN-37, D-01, D-16 y D-25 están probadas contra el fixture v4. C7 se resuelve con `StopId` nuevos por ruta.
- **Persistencia correcta.**
  - El esquema v2 solo añade tablas y tiene un test de subida v1 → v2 que conserva el perfil.
  - El control optimista por `version` funciona también dentro de una transacción exterior.
  - `TransactionRunner` tiene probados el rollback y el anidamiento.
  - Los avisos O4 (`outdated` y `blocked`) tienen test.
  - Las tablas por feature (DR-13c) se hacen cumplir.
- **ACL reales de reporting y notifications**, y TV1-017 y TV1-019 cerrados con E2E en escritorio y móvil.
- **El migrador evita los tres comportamientos prohibidos por AGENTS.md:**
  - nunca sobrescribe por título;
  - siempre guarda un snapshot antes de reemplazar;
  - no escribe ni borra ninguna clave legacy.
- Remapeo determinista `vjr_…` → UUID v8 con D-24/O1 resuelto, y claves de `seenNotifications` traducidas.

Lo que hay que corregir o decidir:
1. **El modelo de V1 de S03 no puede recibir todo lo que el migrador lee (B1).** Faltan reservas, pagos, aportes, agenda, bitácora y adjuntos. Además, `verifyApplied` compara esos recuentos. Así, el PR 2 o pierde datos o falla siempre en la verificación, y la idempotencia por checksum impediría completar la migración en S05 y S06.
2. **El bundle inicial queda en 649,45 kB** frente al aviso de 650 kB (ADR-023). Las features se registran en `app.config.ts`, en contra de la disciplina «lazy» que el ADR exige.
3. **Tres huecos verificados con sondas en la importación y la rehidratación:** v4 ilegible, `__proto__` y enumerados o ids inválidos.
4. **Desviaciones de ADR sin registrar:** `deviceId` y `createdBy` de ADR-019, UUID v8, zod en ADR-014, y documentación de PR #22 sin actualizar.

---

## 2. Comprobaciones realizadas (evidencia verificada)

Entorno: Windows 11, Node 24.22.3 y Git 2.56.0. La E2E se lanzó con `CI=1 npx playwright test --workers=1`.

| Comprobación | Comando / archivo | Resultado |
|---|---|---|
| Árbol y ramas | `git status`, `git log main..<rama>`, `git rev-parse` local frente a `origin` | **OK.** Limpio, y las ramas locales coinciden con `origin`. #22 contiene los 4 commits de #20. #21 sale de `main` |
| CI de los PR | `gh pr view 20/21/22 --json statusCheckRollup` | **OK.** «Guardarraíles» y «App web» en `SUCCESS` en los tres. `MERGEABLE/CLEAN` |
| Legacy intacto | `sha256sum -c SHA256SUMS` en la copia combinada; diff sin `legacy/` | **OK.** `index.html: OK` y `reference/index-diseno.html: OK` |
| Dependencias | `git diff main...<rama> -- package*.json angular.json` | Ningún PR cambia dependencias. `dialog` y `select` se generan con zard-cli y no añaden paquetes |
| **#20** verify (sin E2E) | lint, format, typecheck, arch, selftest, cases, test:ci, build | **OK.** arch 0 violaciones (246 módulos, 874 dependencias). Selftest 59 en 27 reglas. 18 casos y 17 `net` = 0,00. **24 archivos y 188 tests.** Inicial **616,33 kB** (153,34 kB transferidos; `main` 530,09 kB). Coincide con el PR (184 + 4) |
| **#20** E2E | Playwright | **OK.** 20 pasan y 2 se omiten (19,1 s) |
| **#22** verify (sin E2E) | ídem | **OK.** arch 0 (323 módulos, 1283 dependencias). Selftest **61** en 27 reglas. **34 archivos y 261 tests** (el PR dice 260 en `f164616` y +1 en `0ab14ef`). Inicial **649,45 kB** (160,95 kB). `main` pasa de 530,09 a **557,50 kB** y `styles` de 86,2 a 91,95 kB. Chunk lazy `trip-form-dialog`: 49,45 kB. **El PR no menciona el tamaño del bundle** |
| **#22** E2E | Playwright | **OK.** **26 pasan y 2 se omiten** (32,6 s). `trips.spec.ts` da 3 tests × 2 proyectos, todos OK |
| **#21** verify (sin E2E) | ídem | **OK.** arch 0 (271 módulos, 952 dependencias). Selftest 59. **26 archivos y 184 tests** (coincide). Inicial 616,44 kB (153,25 kB) |
| **#21** E2E | Playwright | **OK.** 20 pasan y 2 se omiten (18,7 s). No hay E2E de migración, como el PR anuncia |
| Árbol combinado #22+#21 | `git merge-tree --write-tree` → `ae48083`, y luego typecheck, arch, test:ci y build | **OK.** Sin conflictos textuales. arch 0 (375 módulos, 1500 dependencias). **39 archivos y 333 tests.** Inicial **649,53 kB**. #20 + #21 también se combinan sin conflicto (`95857e4`) |
| PII | grep de correos y DNI de la CI sobre `docs/testing/**`, `app/src/**/testing/**` y `e2e/*.ts` (copia combinada) | **OK.** Sin coincidencias. El fixture nuevo `formato-v30-origenes.json` es sintético |
| JSON de fixtures | `JSON.parse` de cada `docs/testing/**/*.json` | **OK.** Todos válidos |
| Logs | grep de `console.*` en `app/src` fuera de Zard y de los spec | **OK.** Solo `theme.store.ts:37`, que registra el código sin PII. Los avisos del migrador solo llevan posiciones y nombres de campo |
| DR-12 | grep de `innerHTML` en `shared/components` | **OK.** Solo `alert-dialog-container:110` y `dialog-container:121`, ambos excluidos y prohibidos por DR-12b y ESLint. `select` no lo usa. M02 usa `<z-dialog>` declarativo (`ZardDialogImports`), que no pasa por el servicio |
| **Sondas de arquitectura** (copia combinada) | 6 archivos sembrados más `depcruise` y `eslint` con la configuración del repo | **Las 8 detecciones esperadas.** DR-13c ×2 (reporting → `trips-tables`; ruta relativa → `TravelerDb`). DR-12b (import relativo de `dialog.service`). DR-05 + DR-10 (presentation → `data-portability-tables`). DR-01 + DR-07b (domain → public-api de trips). ESLint DR-13 ×2 (`globalThis.localStorage` y `window['localStorage']` en presentation) |
| **Sondas de ejecución** (spec temporal, ya borrado) | `ng test --include zz-probe.spec.ts` | **3 hallazgos confirmados** (M2, M4 y m1). Ver §5 |

---

## 3. Validación por historia y DoD

| ID | Criterio | Estado verificado | Evidencia |
|---|---|---|---|
| `TVA-006` | IDs, timestamps y versiones sincronizables, sin sync | **Parcial** | Están los ids con marca, `LegacyId`, `EntityMetadata` (`newMetadata`/`touch`), el control optimista y la ausencia de tombstones (`hexagonal-architecture.md §7.1`). **Faltan `meta.deviceId` («se genera una vez») y `createdBy?`, que exige ADR-019 (l. 11-12), sin ninguna decisión registrada** (M5) |
| `TV1-020` | Trip, Route, Stop, Traveler, Group, Origin y CountrySelection contrastados con fixtures | **Cumplido con notas** | `trip.spec.ts` (31 tests, fixture v4) y `trip-plan.spec.ts`. `validateTrip` no valida enumerados ni UUID (M4). Hay 4 preguntas al PO abiertas (O3) |
| `TV1-021` | Repositorios y esquema Dexie; CRUD, transacciones y versionado probados | **Cumplido con notas** | `traveler-db.spec.ts` (v1 → v2, runner, O4), contratos memoria/Dexie y E2E. Notas: bundle (M1), rehidratación (M4) y documentación (m6) |
| `TV1-017` (de S02) | Crear, abrir y editar; estados | **Cumplido** | M02 en el outlet `modal`, tarjeta con editar, duplicar y eliminar, y E2E «crear…» y «editar, duplicar y eliminar…» |
| `TV1-019` (de S02) | Destino correcto | **Cumplido** | E2E «las notificaciones de un viaje real llevan a su destino». `TripsAlertSource` es real. Las reservas pendientes siguen a 0 hasta S05, y está declarado |
| `TV1-022` | v4 y v3/v2 sin pérdida: idempotente, round-trip, backup y origen intacto | **Parcial (PR 1 de 2)** | Lógica y tests con dobles. **El round-trip «sin pérdida» se prueba sobre `PortableTrip`, no sobre `Trip`/`TripPlan`** (B1). Huecos en M2 y M3 |
| `TV1-023` | Tema y perfil con PII minimizada | **Parcial** | Perfil con UUID determinista y D-24 probado con dobles. El tema no se migra (misma clave), y hay test. Falta `ProfileGateway`. `ProfileRecord` no puede guardar `legacyId` (m9) |
| `TV1-024` | Import/export versionado: validación, confirmación, backup y round-trip | **Parcial** | `PreviewImport`, `ApplyImport` (copia por defecto, snapshot obligatorio), `ExportBackup` (D-07 y D-27 por defecto) y `RestoreBackup`. Página `/respaldo` sin registrar. Adaptadores en el PR 2. Hueco m1 |

### Checklist de la DoD de S03 (guía consolidada §5 S03 y §3.5)

- [~] **Migración repetible sin pérdida:** la idempotencia por checksum y el determinismo están probados con dobles. La pérdida real depende del PR 2 (B1), y M2 permite una migración incompleta sin aviso.
- [~] **Backup restaurable:** el snapshot previo con los valores crudos de las claves es restaurable con dobles. Pero restaurar el `pre-migration` bloquea volver a migrar (M3).
- [x] **Los componentes no conocen Dexie:** lo hacen cumplir DR-05, DR-13b y DR-13c, verificado con sondas.
- [x] **Dominio sin framework:** lo hacen cumplir DR-01, DR-01b, DR-02 y DR-02b, verificado con sondas. `copyTrip` y `copyTripPlan` reciben `newId`; no hay `Date.now` ni `Math.random`.
- [x] Application depende de puertos (DR-04b y DR-04c).
- [x] Tests puros de dominio y de casos de uso, y tests de contrato de los adaptadores (trips y planning, memoria y fake-indexeddb).
- [ ] **Documentación pendiente:**
  - no existen `docs/agent-work/S03-informe.md` ni `docs/reports/S03/`;
  - `parity-matrix.md` sigue con RN-01–03, RN-05 (D-25), RN-65, RN-68 (D-26) y D1c-1/2/3 en «Pendiente»;
  - no se ha registrado en ADR nada de M5.

### Decisiones del PO

| ID | Estado | Evidencia |
|---|---|---|
| D-24 | **Cumplido en la lógica (PR 1)** | `trip-preparation.ts:32-55` y `migrate-legacy-storage.use-case.ts:142-183`, con tests «D-24/O1» y «D-24 perfil V1 existente». Pendiente: `ProfileGateway` y la persistencia de `legacyId` (m9) |
| D-25 | **Cumplido** | `updateTripDefinition` devuelve `baseCurrencyChanged`. El aviso de M02 tiene E2E. La conversión de la meta queda abierta (O3) |
| D-26 | **No implementado en S03** | No hay `EraseAllData` ni `DexieDataEraser` en ningún PR (`profile.page.ts:16` dice «Pendiente de S03»). La parte de «no tocar claves legacy» sí se cumple en el migrador (m11) |
| D-27 | **Cumplido en la lógica** | `import-limits.ts`: 50/15/5 MB, MIME por magic bytes y tamaño decodificado. El límite de 50 MB se comprueba antes de leer (`portability.store.ts:61`). Los adjuntos se excluyen por defecto (`backup-format.ts:21-24`) |
| D-28 | **Cumplido, pero en el límite** | `angular.json` 650/850 kB. Con #22, 649,45 kB (M1) |
| D-29 | N/A (marca, fusionado en #19) | — |
| D-21 | **Cumplido** | `trips.page.ts:96-103` (`tr-confirm-dialog` nombra el viaje), con E2E de cancelar y confirmar. `/respaldo` también usa `tr-confirm-dialog` |
| D-07 | **Cumplido** | `stripTrip` vacía los 6 campos PII y los localizadores. Hay test de exportación sin PII |

---

## 4. Seguimiento de lo planificado desde S02 (`s02-resolucion.md`)

| Compromiso | Estado | Evidencia |
|---|---|---|
| **M4** (lista blanca de application y kernel; features → core) | **Cumplido** (#18) | DR-04b, DR-04c, DR-15d y DR-08c en `.dependency-cruiser.cjs`, más fixtures de la autoprueba. Las sondas de esta revisión lo confirman |
| **m11** (tablas por feature) | **Cumplido** (#18, ampliado en #22) | `*-tables.ts` con clases abstractas por feature y DR-13c desde toda la feature. Sondas: reporting → `trips-tables` y → `TravelerDb` detectadas |
| m1 «Hola, {nombre}» | **Cumplido** (#18) | `home.page.ts:29,46` mediante el ACL `TravelerNameSource` |
| m2 foco «Empezar» | **Cumplido** (#18) | Resto de la portada aplazado a S07, como se acordó |
| m3 badge #E11D48 y fecha relativa | **Cumplido** (#18) | `notification-bell.component.ts`, `shell.component.html` (badge móvil con `aria-label`) y `relative-time.ts` con test |
| m4 `getInitials` | **Cumplido** (#18) | `traveler-profile.ts`, con test |
| **m5** (`TripMetrics` y tarjeta) | **Cumplido** (#22) | Moneda, rango de integrantes, personas efectivas (D-01), «Fechas por definir», €/p, Agenda y Abrir viaje (`trip-card.component.ts:19-61`) |
| m6 títulos y accesibilidad | **Cumplido** (#18) | `h1` visible en móvil, `h3` en tarjetas y `aria-label` «Traveler by Serbaros» |
| **m7** (bundle) | **Cumplido como decisión**, en riesgo | ADR-023. Ver M1 |
| m8 (tests pendientes) | **Cumplido** (#18) | `notifications.store.spec`, `profile-seen-notifications-store.spec`, `dashboard.store.spec`, `profile.store.spec` y `confirm-dialog.component.spec` |
| m10 (`tabs` y log de `SetTheme`) | **Cumplido** (#18) | `tabs` retirado y `theme.store.ts:35-38` |
| **O1** (`vjr_…`, `viajeroId` y conflicto de perfiles) | **Cumplido en la lógica** (#21, D-24) | Ver D-24. `seenNotifications` se traduce (`migrate-legacy-storage.use-case.ts:274-292`) |
| **O2** (`TransactionRunner` y escrituras parciales) | **Cumplido** (#22) | Runner con rollback y anidamiento probados. Control optimista |
| O3 (código muerto en `ProfileStore`) | **Cumplido** (#18) | — |
| **O4** (`versionchange` y bloqueo) | **Cumplido** (#22) | `traveler-db.ts:54-60`, `dexie-local-store-status.ts` y el banner del shell, con 2 tests. Nota: el banner solo existe dentro del shell (§5, observaciones) |
| **O5** (foco al cerrar el diálogo desde un menú) | **No cumplido** | Ni `trips.spec.ts` ni `confirm-dialog.component.spec.ts` comprueban el foco al cerrar (m7) |
| O6 (regex `.spec.ts`) | **Cumplido** (#18) | `'\\.spec\\.ts$'` en todas las reglas |
| O7 (PII en `app/src/**/testing`) | **Cumplido** (#18) | `ci.yml`, paso «Sin PII evidente…» |

---

## 5. Hallazgos por severidad

### Bloqueantes

**[B1] El modelo de V1 en S03 no puede recibir todo lo que lee el migrador: el PR 2 o pierde datos o no pasa la verificación.** (Afecta al PR 2, a TV1-022 y a la DoD de S03. **No bloquea fusionar #21**, porque no conecta nada.)
- **Evidencia:**
  - `PortableTrip` lleva reservas, pagos, aportes, subgrupos, checklist, agenda con `meta`, bitácora y adjuntos en data URL (`portable-trip.ts:144-230`).
  - El esquema v2 (#22, `traveler-db.ts:47-52`) solo tiene `trips`, `tripPlans`, `backups` y `migrations`. Además, `Trip.definition.cover` es un `FileRef` (ADR-017) y en S03 no existe `FileStorage`.
  - `verifyApplied` (`verify-applied.ts:18-25`) compara `countTrip` (`portable-trip.ts:310-326`: `bookingItems`, `payments`, `contributions`, `agendaEntries`, `experiences`, `history` y `attachments`) entre lo preparado y `gateway.exportAll()`. Cualquier viaje con reservas, agenda o portada fallará con `verificationFailed`, o el PR 2 tendrá que quitar esos recuentos, y entonces la pérdida pasa sin que nadie lo vea.
  - La idempotencia por checksum (`migrate-legacy-storage.use-case.ts:221-223`) hace que, una vez migrado en S03, la misma fuente no vuelva a migrarse en S05 y S06. Además, «fuente cambiada → solo viajes nuevos por `legacyId`» (l. 144-145) excluye los viajes ya migrados.
  - Los tests de «round-trip v4 → modelo V1 → v4 sin pérdida» (`migrate-legacy-storage.integration.spec.ts:184`) usan `PortableTrip` y dobles en memoria. El paso con pérdida (`PortableTrip` → `Trip`/`TripPlan`) no está cubierto.
- **Impacto:** TV1-022 («sin pérdida») y la DoD no se pueden cumplir con el diseño actual. Si un usuario migra en S03, en S05 y S06 nunca recibe sus reservas, pagos ni agenda, salvo restauración manual desde el snapshot. Es el riesgo O1 de S02 en otra forma.
- **Recomendación (decisión técnica, y del PO si cambia el alcance), antes de empezar el PR 2:**
  - **Opción A (recomendada):** tabla `legacyPayloads` (o `pendingImports`) en un Dexie v3 que guarde por viaje, en la misma transacción, la parte del `PortableTrip` que V1 aún no modela. `verifyApplied` contaría Trip/TripPlan más ese payload. S05 y S06 la consumen con un `MigrationRecord` de versión (`sourceKey: 'localStorage#booking-v1'`). Coste: unas 4–6 h.
  - **Opción B:** no activar la migración automática hasta S06 y dejar en S03 solo la importación y restauración de Trip/TripPlan, con aviso explícito de lo que no se importa.
  - **Opción C:** registrar como aceptada la migración parcial con aviso, y que el checksum incluya una «versión del migrador» para volver a ejecutarla en S05 y S06 (exige aprobación del PO, porque ADR-005 dice «sin pérdida»).
  - En cualquier caso, en `FileStorage` (ADR-017) las portadas deben pasar a Blob o quedar en el payload pendiente; hoy no tienen destino.

### Mayores

**[M1] (#22) El bundle inicial queda en 649,45 kB, a 0,55 kB del aviso de ADR-023, porque las features se registran en `app.config.ts`.**
- **Evidencia:**
  - El build de la copia da `main` de 530,09 a **557,50 kB** (+27,4 kB) e inicial **649,45 kB**. El árbol combinado con #21 da 649,53 kB.
  - `app.config.ts:32-35` registra `provideTripsFeature()`, `providePlanningFeature()`, `provideReportingFeature()` y `provideNotificationsFeature()` en el inyector raíz, y arrastra dominio, casos de uso y adaptadores de trips y planning a `main`.
  - ADR-023 §Decisión: «las nuevas features de S03–S06 (`trips`, `planning`…, `data-portability`) se cargan mediante rutas lazy».
  - La descripción de #22 no da la cifra del bundle.
- **Impacto:** el próximo PR (el PR 2 de migración, con `normalize-legacy-trip`, `id-remap` y los proveedores de `data-portability`, o S04) dará el aviso, que es justo lo que ADR-023 quería evitar. La «disciplina obligatoria» no se cumple desde el primer PR que la aplica.
- **Recomendación (antes de fusionar, 1–2 h):** mover los proveedores de las features que solo se usan dentro del shell a una ruta con `loadChildren: () => import('./core/shell/shell.routes')` que declare `providers: [provideTripsFeature(), …]`. Es un import dinámico; un `providers` estático en `app.routes.ts` no basta, porque el import seguiría en `main`. Medir con `--stats-json` y anotar la cifra en el PR. Si no se hace, registrar en ADR-023 la excepción y un nuevo margen.

**[M2] (#21) Si la clave v4 está corrupta o truncada, el migrador lee v3/v2 sin avisar y registra la migración como hecha.**
- **Evidencia:**
  - `json-legacy-format-reader.ts:78-86`: `safeParse` devuelve `null` sin aviso y se pasa a la rama v3/v2.
  - Sonda: v4 = `'{"trips":[{"id":"trip_1"'` con v3 presente → `format: saved-map-v3`, 1 viaje, y solo el aviso `ROUTES_MISSING`.
  - El checksum (`migrate-legacy-storage.use-case.ts:255-257`) incluye el valor crudo de v4, así que la ejecución queda marcada como `already-migrated`.
- **Impacto:** un almacén v4 dañado (por ejemplo, cortado por la cuota, el mismo escenario de D1c-1) produce una migración parcial y silenciosa de un solo viaje v3, que puede ser antiguo, y se da por completa. Va contra ADR-005 («vista previa con recuentos y avisos») y contra «sin pérdida».
- **Recomendación (antes de fusionar, unos 30 min):**
  - Aviso `LEGACY_V4_UNREADABLE`, que bloquee o exija confirmación en la vista previa.
  - No migrar v3/v2 cuando v4 existe pero es ilegible, salvo que el usuario lo elija.
  - Test con v4 truncado.

**[M3] (#21) Restaurar el snapshot `pre-migration` borra lo migrado, pero deja el `MigrationRecord`: no se puede volver a migrar.**
- **Evidencia:**
  - `restore-backup.use-case.ts:76-82` solo aplica `put` y `delete` de viajes y el perfil. `TripChanges` (`trip-data-gateway.ts:6-16`) no tiene forma de revocar migraciones.
  - Con la fuente legacy sin cambios, `MigrateLegacyStorage.read()` (l. 221-223) devuelve `already-migrated` y no escribe nada.
- **Impacto:** la vía de recuperación que ADR-005 promete («reintentable») se cierra justo en el caso en que el usuario deshace una migración que salió mal. Los datos siguen en `localStorage`, pero la UI no los vuelve a ofrecer.
- **Recomendación (antes de fusionar, unos 45 min):**
  - `TripChanges.revokeMigrations?: string[]`. `RestoreBackup` revoca los registros con `backupId` igual al snapshot restaurado (o posteriores), en la misma transacción.
  - Alternativa: que la idempotencia compruebe además que siguen existiendo viajes con los `legacyId` del registro.
  - Test: migrar, restaurar `pre-migration` y volver a migrar.

**[M4] (#22, sobre el dominio de #20) La rehidratación acepta enumerados e ids inválidos.**
- **Evidencia:**
  - `trip-record-mapper.ts:36-58` hace `id: record.id as TripId` (l. 44) y copia `data.members` tal cual (l. 47). `validateTrip` (`trip.ts:531-583`) no comprueba `status`, `role`, `livesIn`, tipos de grupo, colores ni `parseId` de ningún id.
  - Sonda: un registro con `status: 'zzz'`, `role: 'admin'` e `id: 'not-a-uuid'` → `toTrip` devuelve el viaje (`true zzz not-a-uuid`).
  - En S02, el repositorio del perfil sí rechazaba ids que no fueran UUID (`dexie-traveler-profile-repository.ts:46`).
  - `ImportTrip` (`import-trip.use-case.ts`) también se apoya solo en `validateTrip` para lo que llegue del importador.
- **Impacto:** datos importados o corruptos con valores fuera de dominio llegan a la UI y a las políticas (D-01 cuenta `status`), y se pueden volver a guardar. El PR 2 escribirá a través de esta puerta lo que llegue de archivos de usuarios (ADR-014: «validación»).
- **Recomendación (antes de fusionar, unos 45 min):** añadir a `validateTrip` y `validateTripPlan` la comprobación de pertenencia a `MEMBER_ROLES`, `MEMBER_STATUSES`, `GROUP_TYPES` y `TransportMode`, y `isUuid` en todos los ids (también `travelerProfileId` y `StopId` del itinerario). Añadir casos al contrato del repositorio y a `trip.spec`.

**[M5] (#20, #22 y #21) Desviaciones de ADR aceptados sin registrar.**
- **Evidencia:**
  - ADR-019 l. 11-12 exige `createdBy?` y «`meta.deviceId` se genera una vez». `entity-metadata.ts` y `hexagonal-architecture.md §7.1` (#20) no los mencionan. La descripción de #22 dice «No hay `createdBy` ni tombstones (ADR-019)», como si ADR-019 lo excluyera.
  - #21 usa UUID v8 deterministas (`id-remap.ts:296-310`). ADR-019 dice `crypto.randomUUID()` (la desviación está justificada por D-24, pero no figura en el ADR).
  - #21 hace su propia validación sin zod, cuando ADR-014 cita zod.
  - `hexagonal-architecture.md §4` llama `TripSnapshotStore` a lo que el código llama `TripDataGateway`.
- **Impacto:** TVA-006 constaría como Hecho sin una convención aceptada. AGENTS.md: «registrar toda modificación».
- **Recomendación (30 min):**
  - Generar `deviceId` (un registro en `profile` o en `settings`, con `IdGenerator`) o registrar el aplazamiento en ADR-019, igual con `createdBy`.
  - Anotar en ADR-019 el UUID v8 para la migración y en ADR-014 la validación propia.

### Menores

**[m1] (#21) Una clave `__proto__` en los objetos importados se traga en silencio.**
- **Evidencia:** `normalize-legacy-trip.ts:333-342` (`selectedCountries[key] = …`) e `id-remap.ts:190` (`meta[next ?? key] = value`) asignan claves dinámicas sobre `{}`. Sonda: un país `"__proto__"` cambia el prototipo de ese objeto, desaparece de las claves propias y no genera aviso. No contamina `Object.prototype` global.
- **Recomendación:** usar `Object.create(null)` o descartar `__proto__`, `constructor` y `prototype` con un aviso `UNSAFE_KEY_DROPPED`, y añadir un test. Unos 20 min, antes de fusionar.

**[m2] (#21) Las paradas sin coordenadas se omiten del modelo** (`normalize-legacy-trip.ts:269`), con aviso. El snapshot crudo las conserva, pero es una pérdida en V1 que ADR-005 solo admite con decisión. Es la pregunta 6 del PR para el PO: hay que decidirla y registrarla.

**[m3] (#22) RN-65 sin conectar.** `CreateTrip` mete al Viajero como integrante con su nombre, pero `RenameTraveler` no propaga el nuevo nombre (no hay adaptador `LinkedMemberRenamer`). `renameLinkedMembers` existe en el dominio (`trip.ts:270`) y no se usa. La matriz lo asignaba a S03. Hacerlo en el PR 2 o en el primer PR de S04.

**[m4] (#22) Las fechas no son obligatorias en M02.** El legacy marca `required` en inicio y regreso (RN-02, l. 4127 y 4134). `trip-form-dialog.component.ts` solo exige el título (l. 87). El dominio admite «Fechas por definir» (RN-08). Hay que registrar el cambio o poner `required`.

**[m5] (#22) El commit `9990410 wip(TV1-021)` deja un estado no funcional:** la ruta del modal existe sin proveedores (lo dice el propio mensaje). Si se fusiona con merge commit, queda en el historial de `main` y rompe `git bisect`. Reescribirlo o fusionarlo con el siguiente commit exige reescribir la rama y forzar el push, así que requiere aprobación humana. Si no se hace, anotarlo en la descripción del PR.

**[m6] Documentación sin actualizar.**
- #22 no cambia ningún documento propio. Faltan en `hexagonal-architecture.md §3/§4/§9` y en `feature-template.md`:
  - `TransactionRunner`, `LocalStoreStatus`, `TripDependents`, `CurrentTravelerReader` y `TripCatalog`;
  - el outlet `modal`;
  - DR-12b ampliada a `dialog`.
- `parity-matrix.md` sigue con RN-01–03, RN-05 (D-25), RN-65, RN-68 y D1c-1/2/3 en «Pendiente».
- El README de fixtures (l. 245-246) mantiene como pendiente el fixture V30 que #21 ya añade.

**[m7] O5 sin comprobar:** ninguna prueba verifica a qué elemento vuelve el foco tras cerrar el diálogo de eliminar ni M02. Basta con un `toBeFocused()` en `trips.spec.ts`.

**[m8] (#21) Sin retención en `backups`.** Cada snapshot `pre-*` guarda una copia completa, con PII y adjuntos (`backup-store.ts:47`). No hay límite ni poda. Es el mismo riesgo de cuota que originó D1c-1, y va contra ADR-007 y AGENTS.md («retención»). Proponer conservar los N últimos por motivo, con aviso antes de podar.

**[m9] (#21) El perfil se escribe fuera de la transacción de los viajes.**
- `migrate-legacy-storage.use-case.ts:163-182` crea el perfil antes de `gateway.apply`, y `restore-backup.use-case.ts:80-82` hace `profiles.replace` después.
- Es reintentable gracias al UUID determinista, pero no es atómico.
- Además, `ProfileRecord` (S02) no tiene `legacyId`: D-24 («conserva `legacyId`») solo queda en `MigrationRecord.idMap`.
- Documentarlo, o meter el perfil en la transacción del PR 2.

**[m10] (#22) Las public-api exportan los agregados completos.** `trips/public-api.ts` exporta `Trip` y `Member`, y reporting, notifications y el shell leen `trip.members`, `trip.meta` y `trip.definition` (`trips-metrics-source.ts:22-43`, `trips-alert-source.ts:122-135`). Conviene un modelo de lectura publicado (`TripSummary`) antes de que S04 haga crecer el agregado.

**[m11] D-26 «Borrar todos los datos» no está en ninguno de los tres PR**, aunque la consecuencia de D-26 lo sitúa en S03 (`DexieDataEraser`). Asignarlo al PR 2 o registrar el aplazamiento.

### Observaciones

- **O1:** los UUID deterministas hacen que dos dispositivos que migran los mismos datos legacy produzcan el **mismo** `TripId`. En V2.x serán el mismo agregado, con conflicto por agregado si ambos se editaron antes de sincronizar. Es deseable, pero debe quedar escrito en ADR-019 y ADR-005.
- **O2:** el aviso de D-25 en M02 dice «se recalculan… los importes», pero en S03 todavía no hay importes que recalcular. Hay que ajustar el texto cuando llegue S04.
- **O3:** preguntas de #20 pendientes del PO, que no deben quedar implícitas: tope de 99 en RN-03, reactivar una baja (D-16), convertir la meta al cambiar la moneda (D-25) y 2 noches en la 1.ª parada (RN-28). Registrarlas como D-30 y siguientes.
- **O4:** preguntas de #21 para el PO: «Viaje recuperado», `viajeroId` al importar, forma de v5, data URL frente a Blob, zod y paradas sin coordenadas.
- **O5:** `DeleteTrip` no comprueba la versión, así que borrar desde otra pestaña gana a una edición concurrente. Es razonable con D-21, pero conviene documentarlo.
- **O6:** el banner de O4 (`tr-local-store-banner`) solo vive dentro del shell. En `/bienvenida`, un `versionchange` cierra la conexión sin aviso visible.
- **O7:** cifras de las descripciones. Todas coinciden con lo medido, salvo dos puntos: #22 no da el bundle, y el «72 tests de data-portability» de #21 no lo pude cuadrar uno a uno (67 llamadas `it(` estáticas en 5 archivos, más casos parametrizados). El total de 184 tests en 26 archivos sí coincide.

---

## 6. Segunda opinión: mejoras priorizadas

| # | Mejora | Por qué | Impacto / esfuerzo | Cuándo |
|---|---|---|---|---|
| 1 | M4: enumerados y UUID en `validateTrip` y `validateTripPlan`, con tests de contrato | Es la puerta de entrada del importador y de Dexie | Alto / bajo (45 min) | **Antes de fusionar #22** (el código es de #20; puede ir en #20 o en #22) |
| 2 | M1: proveedores de las features en una ruta `loadChildren` del shell; medir y anotar el bundle | ADR-023 y margen de 0,55 kB | Alto / bajo-medio (1–2 h) | **Antes de fusionar #22** |
| 3 | M2: aviso y bloqueo con v4 ilegible, y test | Evita una migración parcial silenciosa y bloqueada | Alto / bajo (30 min) | **Antes de fusionar #21** |
| 4 | M3: revocar el `MigrationRecord` al restaurar `pre-migration`, y test de migrar → restaurar → migrar | Recuperación reintentable (ADR-005) | Alto / bajo (45 min) | **Antes de fusionar #21** |
| 5 | m1: claves `__proto__` y similares | Validación de JSON (ADR-014) | Medio / muy bajo (20 min) | **Antes de fusionar #21** |
| 6 | **B1:** decidir el destino de reservas, agenda, finanzas, bitácora y portadas (opción A, B o C) y ajustar `verifyApplied` | Sin esto, TV1-022 no es «sin pérdida» | Muy alto / medio (4–6 h más la decisión) | **Antes de empezar el PR 2** |
| 7 | M5: `deviceId` y `createdBy` en ADR-019 (implementar o aplazar); UUID v8; ADR-014 sin zod | Trazabilidad de TVA-006 | Medio / muy bajo | Antes de dar TVA-006 por Hecho |
| 8 | m5: commit `wip` (reescribir con aprobación o anotar) | Historial bisecable | Bajo / muy bajo | Antes de fusionar #22 |
| 9 | m3, m11: `LinkedMemberRenamer` (RN-65) y `EraseAllData` (D-26) | Paridad y decisión del PO de S03 | Medio / bajo | PR 2 o cierre de S03 |
| 10 | m6, m7: documentación (§3/§4/§9, matriz, README de fixtures), `S03-informe.md`, `docs/reports/S03/` y foco de O5 | Cierre documental y accesibilidad | Medio / bajo | Al cerrar S03 |
| 11 | m8, m9: retención de `backups` y perfil dentro de la transacción | Cuota, privacidad y atomicidad | Medio / bajo | PR 2 |
| 12 | m10: modelo de lectura `TripSummary` en la public-api de trips | Desacopla reporting y notifications del agregado | Medio / medio | Inicio de S04 |
| 13 | m2, m4, O3, O4: decisiones del PO (paradas sin coordenadas, fechas obligatorias y preguntas de #20 y #21) | Evita reglas implícitas | Medio / bajo | Ronda PO de cierre de S03 |

Requieren al PO: B1 si se elige la opción B o la C, m2, m4, O3 y O4. El resto son decisiones técnicas.

---

## 7. Orden de fusión recomendado

1. **#20** (dominio), con merge commit, **no squash**: #22 contiene sus 4 commits y un squash duplicaría la historia. M4 se puede corregir aquí o en #22.
2. **#22** (persistencia), tras M1, M4 y m5. Rebasarlo sobre `main` después de fusionar #20 para que el diff quede solo en sus 10 commits.
3. **#21** (migración, PR 1), tras M2, M3 y m1. Verificado: #22+#21 y #20+#21 se combinan sin conflictos, y el árbol combinado pasa typecheck, arch (375 módulos), 333 tests y build. #21 no depende del código de #22, así que el orden 2–3 se podría invertir, pero se mantiene el acordado.
4. **PR 2 de migración**, solo con B1 decidido.

Contratos compartidos verificados:
- `BackupRecord` (#22) = `StoredBackup` (#21), campo a campo.
- `MigrationRecord` es idéntico en los dos.
- `TripChanges.migration` va en la misma transacción.

### Qué falta para el PR 2

- `DexieBackupStore` y `DexieMigrationLog` sobre `DataPortabilityDbTables`.
- `TripDataGateway`: `PortableTrip` ↔ `Trip`/`TripPlan` dentro de `TransactionRunner.run`. Debe:
  - tener resuelto B1;
  - reemplazar con `DeleteTrip` + `ImportTrip`, porque `ImportTrip` exige `meta.version = 1` para registros nuevos (`dexie-trip-repository.ts:28-37`) y, al restaurar o reemplazar, hay que reiniciar la versión respetando `isValidMetadata`;
  - convertir importes con `moneyFromDecimal` e informar del redondeo (ADR-018);
  - mapear `joinCity`/`leaveCity` → `StopId` (C11);
  - convertir los códigos legacy a inglés.
- `ProfileGateway` en `profile/public-api.ts`, más la decisión sobre `legacyId` (m9).
- `FileStorage` o el destino de las portadas.
- Proveedores en carga diferida (M1).
- Ruta `/respaldo` y E2E con `localStorage` sembrado, migración repetida y restauración.
- Ningún `await` ajeno a Dexie dentro del runner. Hoy se cumple: los hash se calculan antes.

---

## 8. Riesgos para S04

1. **Bundle (M1):** S04 añade D3 y TopoJSON. Con 0,55 kB de margen, cualquier import accidental pasa el aviso, y la señal de ADR-023 pierde valor si no se corrige ahora.
2. **Migración incompleta (B1):** si el PR 2 se aplaza, el Planner de S04 trabajará sin los viajes reales de producción. Si se fusiona sin B1, el riesgo es pérdida o bloqueo de reintentos.
3. **Crecimiento del agregado `Trip` consumido directamente por otras features (m10):** S04 añade integrantes, orígenes y grupos en la UI, y los ACL de reporting y notifications se romperán con cada cambio.
4. **RN-65 y D-26 (m3, m11):** con la pestaña «Integrantes» de S04, el nombre desfasado del organizador se hará visible.
5. **Preguntas del PO sin cerrar (O3):** RN-03, D-16 y D-25 afectan directamente a «Integrantes» y «Presupuesto» de S04.
6. **Rehidratación permisiva (M4):** S04 empezará a escribir planes con más estructura (paradas, tarifas). Sin validar los enumerados, los datos corruptos se propagan.

---

## 9. Recomendación final

- **#20 se puede fusionar ya.** M4 puede ir aquí o en #22, y M5 es documental.
- **#22 se puede fusionar tras M1, M4 y m5**, con la CI en verde y la cifra del bundle anotada.
- **#21 se puede fusionar tras M2, M3 y m1**, que son cambios acotados con test.
- **El PR 2 no debe empezar sin una decisión sobre B1.** S03 no cumple su DoD («migración repetible sin pérdida», «backup restaurable») hasta que el PR 2 esté fusionado con B1 y M3 resueltos y con la documentación de m6 cerrada (informe, matriz, ADR y `docs/reports/S03/`).
- **Preparación para S04: Ready with observations.** S04 puede empezar sobre #20 y #22 fusionados. El cierre formal de S03 queda condicionado a B1 y al PR 2.

---

### Anexo A: archivos inspeccionados

- `AGENTS.md`, `CLAUDE.md`. Guía consolidada §3.4–§3.8 y §5 S03. `docs/agent-work/{S00,S02,S03}-decisiones-po.md`. `docs/second-reviews/S02/{s02-second-review.md, s02-resolucion.md}`. ADR-005, 014, 018, 019 y 023, y la lista completa de ADR. `docs/architecture/{domain-model.md, hexagonal-architecture.md §4/§7/§8.1}`. `docs/analysis/01-functional-inventory.md` (RN-01–37 y 65–70). `docs/functional-specification/parity-matrix.md`. `docs/testing/fixtures/legacy/{README.md, *.json, edge-cases/*}`.
- **#20:** `shared/kernel/domain/{ids, id, entity-metadata, currency, money, date-range, file-ref, geo-point, text}.ts`, `trips/domain/{trip, trip-definition, member, headcount-policy}.ts` y `planning/domain/{trip-plan (índice de comandos y errores), route, stop}.ts`. Diff de documentación.
- **#22:**
  - persistencia: `shared/infrastructure/db/*`, `shared-infrastructure.providers.ts` y `shared/kernel/application/{transaction-runner, concurrency-conflict}.ts`;
  - trips: `trips/{application/*, infrastructure/**, presentation/trip-form-dialog.component.ts, trips.providers.ts, trips.routes.ts, public-api.ts}`;
  - planning: `planning/{application/trip-plan.use-cases.ts, infrastructure/dexie/*, public-api.ts}`;
  - reporting: `reporting/{infrastructure/*, application/trip-card-actions.ts, presentation/{trips.page, trip-card}.ts}`;
  - notifications: `trips-alert-source.ts` y `notifications.providers.ts`;
  - shell: `core/trip-workspace/*`, `app.config.ts`, `app.routes.ts` y `shell.component.*`;
  - Zard: `shared/components/dialog/*` (imports, internals) y diff de `eslint.config.js`, `.dependency-cruiser.cjs` y `expected.json`;
  - pruebas: `e2e/trips.spec.ts` y la lista de tests de persistencia.
- **#21:** `data-portability/application/{migrate-legacy-storage, apply-import, restore-backup, preview-import, verify-applied, trip-data-gateway, backup-store, migration-log, profile-gateway, legacy-storage-reader, trip-preparation (linker)}.ts`, `domain/{import-limits, backup-format, portable-trip (tipos y `countTrip`), id-remap (fragmentos)}.ts`, `infrastructure/{legacy-format/json-legacy-format-reader.ts, normalize-legacy-trip.ts (avisos y países), file/browser-file-exporter.ts, legacy-storage/browser-legacy-storage-reader.ts}`, `presentation/portability.store.ts` (límite de tamaño), `testing/legacy-fixtures.ts` y la lista de tests de integración.
- **#18:** diff completo de `.dependency-cruiser.cjs`, `ci.yml`, `angular.json`, `profile-tables.ts`, `traveler-db.ts`, `shell.component.html`, `notification-bell`, `relative-time`, `traveler-profile.ts` y `theme.store.ts`. `home.page.ts` en `5ffaecf`.
- `legacy/index.html` (solo lectura): l. 8420-8500 (envío de M02, RN-02 y RN-03), 9330-9365 (duplicar y eliminar), 14540-14570 (claves de notificación).

### Anexo B: método de las sondas

- `git archive` de cada rama a `scratchpad/{dom,per,mig}` y del árbol `git merge-tree` #22+#21 (`ae48083`) a `scratchpad/all`, con uniones NTFS hacia `app/node_modules`.
- En cada copia: `lint`, `format:check`, `typecheck`, `arch`, `arch:selftest`, `check:cases`, `test:ci`, `build` y `CI=1 npx playwright test --workers=1`, en secuencia.
- En `all` se sembraron 6 archivos de arquitectura (DR-13c, DR-12b, DR-05/DR-10, DR-01/DR-07b y DR-13) y un spec temporal con 3 sondas de ejecución (`__proto__`, v4 truncado y registro con enumerados o id inválidos). Todo se borró después, y luego se pasaron typecheck, arch, test:ci y build sobre el árbol limpio.
- Al terminar, las uniones se retiraron con `rmdir` (`Test-Path` = False). `app/node_modules` del repo sigue intacto y `git status` está limpio.
- En el repo solo se ejecutaron comandos de lectura: `git log/diff/show/merge-tree`, `gh pr view` y `grep`.
