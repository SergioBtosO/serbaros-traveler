# S03: registro de decisiones del Product Owner

> Ronda de arranque de S03 (25-nov-2026), previa al dominio de `trips`, a las tablas Dexie de viajes y al migrador/importador (`TV1-020`–`TV1-024`).
> Continúa la numeración de `S00-decisiones-po.md` (`D-01` a `D-19`) y `S02-decisiones-po.md` (`D-20` a `D-23`).
> Notación: **RN-xx** = regla del informe 01 §6. **Paridad** = el legacy (`legacy/index.html`) se comporta así hoy.

## Ronda 4: migración del perfil, moneda, borrado total, adjuntos y presupuesto de bundle (25-nov-2026)

| ID | Pregunta | Decisión del PO | Cambia respecto al legacy | Afecta a |
|---|---|---|---|---|
| D-24 | `T-Q3` · ¿Cómo se migra el perfil legacy (`vjr_…`) y qué pasa si ya existe un perfil V1? | **Todos los IDs nuevos en UUID; reasignar.** El remapeo de `vjr_…` a UUID es determinista y conserva `legacyId`, propagando el nuevo UUID a `tripMeta.travelers[].viajeroId`. Si ya existe un perfil V1 en el dispositivo, se conserva el perfil V1 existente y se reasignan las referencias `viajeroId` del legacy a ese UUID. | Sí en el formato de ID (UUID en lugar de `vjr_…`, ADR-019) y en la preservación del perfil V1 sin sobrescritura | `data-portability`, `profile`, `trips`, ADR-005, ADR-019 |
| D-25 | `F-Q8` · ¿La moneda base del viaje queda bloqueada en "borrador"? | **No: se permite cambiarla con recálculo y aviso.** Cambiar `baseCurrency` no se bloquea, pero recalcula o adapta importes/presupuesto y avisa explícitamente al usuario. | No respecto al código real (RN-05 no bloquea en el legacy, aunque el texto hablaba de borrador); añade aviso explícito | `trips`, `planning`, `finance`, `domain-model` §4.1 |
| D-26 | `F-Q11` · Alcance de «Borrar todos los datos» y claves legacy `v3/v2` | **Solo IndexedDB por ahora.** La acción «Borrar todos los datos» (con confirmación `D-21` y ofreciendo backup) borra `TravelerDb` y mantiene intactas las claves legacy de `localStorage` (`v4`, `v3/v2`, `profile_v1`, `theme_v1`). Más adelante evolucionará a **«Restablecer de cero»** con backup previo obligatorio. | Paridad en no borrar `v3/v2` (`RN-68`); por ahora tampoco borra `v4`/`profile_v1` hasta «Restablecer de cero» | `profile` (`EraseAllData`), `data-portability`, ADR-005, ADR-007 |
| D-27 | `F-Q12`, `T-Q5` · Límites de archivo/adjuntos e inclusión en el respaldo JSON | **Aprobado según ADR-014 y ADR-017.** Importación limitada a **50 MB**; portadas y fotos **≤ 15 MB** antes de recomprimir; recibos **≤ 5 MB** (`image/jpeg\|png\|webp\|application/pdf` validados por magic bytes). El respaldo JSON **excluye adjuntos binarios por defecto**, con casilla explícita para incluirlos. | Sí. El legacy no validaba tamaño ni MIME y metía todas las portadas/fotos/recibos en el JSON | `data-portability`, `trips`, `agenda`, `finance`, ADR-014, ADR-017 |
| D-28 | `m7` · ¿Diferir `dexie` o ajustar el presupuesto del bundle inicial? | **Ajustar el presupuesto en ADR-023.** Se fija el presupuesto inicial en **650 kB aviso / 850 kB error** en `angular.json` (`~180 kB` transferidos como techo objetivo), manteniendo `data-portability`, `zod`, rutas lazy de `trips` y `D3/TopoJSON` (S04) fuera de `main`. | — (decisión técnica de PWA) | `app/angular.json`, ADR-023, ADR-021 |

### Consecuencias para S03
- **D-24 (`T-Q3`):** El migrador (`TV1-022`/`TV1-023`) y `PreviewImport`/`ApplyImport` (`TV1-024`) usan un mapeo determinista `vjr_… → UUID` (cuando no hay perfil V1) o al UUID del perfil V1 vigente (cuando ya existe), actualizando todos los `travelerProfileId` de `Member` sin dejar referencias huérfanas.
- **D-25 (`F-Q8`):** `UpdateTripDefinition` permite cambiar `baseCurrency` sin bloqueo por estado de borrador, devolviendo o registrando la necesidad de aviso/recálculo en las vistas dependientes (`RN-05` pasa a **cambio aprobado** en la matriz de paridad al cerrarse S03).
- **D-26 (`F-Q11`):** `DexieDataEraser` limpia todas las tablas de `TravelerDb` previa confirmación `D-21` y recordatorio/opción de exportar respaldo, sin tocar `localStorage` legacy (`RN-68`).
- **D-27 (`F-Q12`, `T-Q5`):** `ImportPlan` y `ExportBackup` aplican los topes de `50 MB` / `15 MB` / `5 MB` y la exclusión de blobs por defecto.
- **D-28 (`m7`):** Se documenta en [ADR-023](file:///C:/Serbaros/SERBAROS/serbaros-traveler/docs/architecture/decisions/ADR-023-presupuesto-bundle-inicial.md) y se actualiza `app/angular.json`.
