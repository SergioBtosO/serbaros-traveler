# S05: resolución de la segunda opinión de cierre (PR #45 a #50)

> **Coordinación:** Tech Lead (Claude Code), en una sesión de cierre lanzada por el coordinador del sprint, en la rama `chore/S05-cierre`.
> **Documentos evaluados:** `s05-pr45-46-second-review.md` (PR #45 y #46, con la ampliación de #47 y la agenda) y `s05-cierre-second-review.md`, elaborados por Gemini CLI con el rol `second-reviewer` sobre `main` en `c69b127`. Veredicto: **listo con observaciones**. Pide un PR de cierre breve para M3, m4 y la documentación antes de abrir `finance` en S06.
> **Alcance:** cierre de S05 (TV1-031..034, M10, M11, D1c-1, RN-45). El PO confirmó RN-45 como paridad el 30-nov-2026 (D-47).

## 1. Verificación independiente

Antes de resolver, el coordinador comprobó cada hallazgo bloqueante en el código de `c69b127`:

- **M3, confirmado:** `SetExperiencePhoto` (`experience.use-cases.ts:24-34,107-145`) filtraba por el MIME declarado (`image.type`) y por el tamaño antes de comprimir. Además convertía cualquier fallo del compresor o de `FileStorage.put` en `PHOTO_NOT_STORED`. Así se perdían `FILE_QUOTA_EXCEEDED`, `IMAGE_TOO_MANY_PIXELS`, `FILE_MIME_MISMATCH` y el resto, y un archivo válido sin `type` se rechazaba. La cuota que llega al confirmar la transacción (`QuotaExceededError`) terminaba como `AGENDA_NOT_PERSISTED`. `SetTripCover` ya lo resolvía bien.
- **m4, confirmado:** `PhotoViewerComponent` creaba la URL `blob:` con `URL.createObjectURL` dentro de una promesa. Si el componente se destruía durante la lectura, nadie revocaba esa URL. Tampoco pasaba por `isSafeImageUrl`.
- **m1, confirmado:** ADR-023 se quedó en el cierre de S04. La columna «Hoy» de §5.1 de `hexagonal-architecture.md` seguía diciendo «Stub» y §7.1 no incluía `BookingItemId` ni `AgendaEntryId`, aunque ya existen en `shared/kernel/domain/ids.ts`.
- **Filas de la matriz (§4.2), confirmado:** `M04`, `RN-36`, `RN-54`, `P06`, `P10`, `M10`, `M11`, `D1c-7` y `RN-45` describían un estado anterior a S05.

## 2. Resolución de los hallazgos

| ID | Resolución | Qué se hace | Dónde / commit |
|---|---|---|---|
| **M1** | **ACEPTADO, ya aplicado en S05** | `DuplicateTrip` clona el binario de la portada con `FileId` y `tripId` propios. Borrar el original ya no afecta al duplicado | `9b6e5ae` (PR #46) |
| **M2** | **DIFERIDO a S06** | La portada de V1 (`Trip.definition.cover`) sigue fuera del respaldo v6. La UI de M02 lo avisa y está documentado en ADR-005 y ADR-017. Se resolverá con el mismo patrón que D-46, junto con los recibos de `finance` (RN-64) | S06 |
| **M3** | **ACEPTADO, aplicado** | `SetExperiencePhoto` deja de filtrar por `image.type` y por tamaño: lo valida `ImageCompressor` (*magic bytes*, 15 MB de D-27, 50 MP). El nuevo `photo-errors.ts` reconoce por código, sin importar infrastructure (DR-04), los siete códigos de `FileStorageError` y el `QuotaExceededError` directo o dentro de `inner`. `agenda-labels.ts` da un mensaje recuperable para cada uno, y el de cuota avisa de que no se ha borrado nada y de cómo liberar sitio (D1c-1). Se hizo con TDD: un test por código del compresor y de `FileStorage.put`, más la cuota al confirmar y los fallos sin código. E2E con foto previa: la falta de cuota no la borra | `dc245c2`, `804e83c` · `experience.use-cases.ts`, `photo-errors.ts`, `agenda-labels.ts` y sus specs, `e2e/photos.spec.ts` |
| **M4** | **ACEPTADO, ya aplicado en S05** | El respaldo v6 exporta `v1.bookings`, `v1.agenda` y las fotos de V1 (D-46) sin duplicar `legacyPayloads`, con round-trip probado | `c69b127` (PR #50) |
| **`DuplicateTrip` con el payload legacy** (§3.2.2 del cierre) | **DIFERIDO a S06** | `CopyTripAgenda` no lee la agenda legacy sin consumir. Por eso el duplicado de un viaje importado que aún no ha abierto Agenda la pierde, igual que `payments`, `fund` y `subgroups`. Está documentado en ADR-005 y se resolverá al consumir `finance` | S06 |
| **m1** | **ACEPTADO, aplicado** | ADR-023 incluye la medición del cierre de S05, medida en esta rama (531,75 kB raw y 132,34 kB transferidos). En §5.1 de `hexagonal-architecture.md`, la columna «Hoy» describe ya las implementaciones reales; en §7.1 se añaden `BookingItemId` y `AgendaEntryId`. ADR-017 deja de dar el visor como pendiente y suma la evidencia del cierre. También se actualizan en la matriz las filas de §4.2 y las de M10, M11 y RN-45 | `b7dd589`, `edb5446` |
| **m2** | **DIFERIDO a S06** | Mover `SetTripCover` a `trips.providers.ts`. No es de agenda y este PR no toca trips | S06 |
| **m3** | **DIFERIDO a S06** | Unificar la guarda `busy() \|\| coverBusy()` en `TripFormDialogComponent`. El botón ya está deshabilitado; el riesgo es solo un envío con Enter durante la compresión | S06 |
| **m4** | **ACEPTADO, aplicado** | `AgendaPhotoLightboxComponent` sustituye a `PhotoViewerComponent`, que se borra. Usa `<tr-lightbox>` de `shared/ui/lightbox` con `ObjectUrls` (`providers: [ObjectUrls]`) y abre todas las fotos del viaje en el orden del calendario, empezando por la pulsada. Así ← → Inicio Fin tienen sentido. Las URLs se revocan al cerrar y al destruir el componente, y una lectura que termina tarde no crea ninguna (control por `ticket`). No hizo falta cambiar la API de `shared/ui/lightbox`. Spec propio con 6 casos. El E2E comprueba que se abre con Enter, que lleva `alt`, que Esc lo cierra, que el foco vuelve al botón y que la URL queda revocada | `f1fbfa2` · `presentation/photo-lightbox/*`, `agenda.page.*`, `e2e/photos.spec.ts` |
| **m5** | **ACEPTADO, ya aplicado en S05** | `app.spec.ts` y la matriz se integraron bien | `48a5bcd` (PR #48) |
| **m6** | **DIFERIDO a S06** | Que la agenda anote en `ActivityLog` (RN-10) y que `CountAgendaSummaries` cuente la agenda legacy sin consumir. Va con la revisión del desempate en la bitácora que ya estaba aplazada desde S04 | S06 |
| **m7** | **DIFERIDO a S06** | `source.routeId` del origen al duplicar y `Experience` huérfana al borrar una partida calificada. Hoy ningún caso de uso lee ese campo y la experiencia huérfana no se muestra | S06 |
| **m8** | **DIFERIDO a S06** | La falta de cuota con fotos incrustadas aborta la importación entera; nada se corrompe gracias al rollback. Se valorará ofrecer «importar sin adjuntos» cuando entren las portadas y los recibos en `v1` | S06 |
| **O1** | **DIFERIDO a S06** | La portada ya se ve en Mis viajes (P03) y en la cabecera del viaje (`fe6c3ca`). Falta mostrarla en la tarjeta de Inicio (P02) | S06 |
| **O2** | **MATIZADO** | No se cambia nada ahora: el bundle inicial está a 118 kB del aviso de 650 kB. La vigilancia queda escrita en ADR-023: si `finance` lo hace crecer, `CanvasImageCompressor` pasará a cargarse de forma diferida | ADR-023 (`edb5446`) |
| **O3** | **ACEPTADO, aplicado** | RN-45 queda confirmada como paridad en D-47: comida y otros fuera de las pestañas, visibles en el resumen y en «Por destino». La exportación de las tablas nuevas se resolvió en #50 (M4) | `f755722` · `S05-decisiones-po.md` (ronda 8), `parity-matrix.md` |
| **O4** | **DIFERIDO a S06** | Trayectos propios `ownleg_*` en `RouteToBookingSync`. Hace falta decidir con `planning` si se generan o se excluyen | S06 |
| **O5** | **DIFERIDO a S06** | Unificar cómo registran `bookings` y `agenda` el consumo del legacy, y usar `baseCurrency` en `fallbackCurrency`, con el mismo patrón B1 que `finance` | S06 |
| **O6** | **ACEPTADO, aplicado** (menos de 10 minutos) | Con `E2E_WORKERS` se fijan los workers (por ejemplo `2`, como en CI). Un servidor E2E ya levantado solo se reutiliza con `E2E_REUSE_SERVER=1`, así que sin `E2E_PORT` ya no se prueba por error el build de otro worktree: Playwright falla porque el puerto está ocupado. CI no cambia | `33c276a` · `playwright.config.ts` |

## 3. Revisión de QA

El subagente `qa-engineer` revisó en solo lectura la evidencia de M3 y m4. Veredicto: **apto con observaciones**, sin bloqueantes. Ejecutó los 128 tests de agenda y los 18 E2E de fotos y agenda en verde. Sus observaciones y lo que se hizo con cada una:

1. **Ningún test probaba que la foto anterior sobrevive a un fallo de cuota.** Aplicada: el E2E «sin cuota» guarda primero una foto e intenta después otra sin sitio; la primera sigue en `files` y se puede ver (`804e83c`). El caso en que la cuota llega justo al confirmar sigue dependiendo del rollback de la transacción de Dexie, que abarca todas las tablas. El doble `ImmediateTransactionRunner` no deshace cambios, así que no se puede probar en unit.
2. **La matriz y ADR-017 seguían describiendo el visor provisional.** Aplicada (`b7dd589`, `edb5446`).
3. **El test de mensajes no comprobaba que fueran distintos.** Aplicada (`804e83c`).
4. **El E2E de la agenda tiene una sola foto, así que no prueba ← → de extremo a extremo.** Queda como está: la navegación la cubren el spec de `LightboxComponent` y el de `AgendaPhotoLightboxComponent`.

## 4. Evidencia de la corrección

Rama `chore/S05-cierre`, en `app/`. La salida completa se resume en `docs/agent-work/S05-informe.md` §4:

- `format:check`, `lint`, `typecheck`, `arch` (713 módulos y 3751 dependencias, sin infracciones), `arch:selftest` (66 infracciones sembradas en 29 reglas) y `check:cases` (18 casos, 17 `net` = 0,00): correctos.
- `test:ci`: 120 archivos y 947 tests en verde. Son 22 más que en `c69b127`: +6 netos en `agenda-use-cases.spec.ts` (12 de M3 sustituyen a 6 antiguos), 10 de mensajes y 6 del lightbox de la agenda.
- `build`: inicial 531,75 kB raw (132,34 kB transferidos) y `agenda-page` 49,68 kB, dentro de ADR-023.
- E2E completo:
  - con 2 workers, como CI: 92 pasan y 4 se omiten a propósito;
  - con 8 workers, tres pasadas: una limpia y dos con 1 o 2 fallos por `page.goto('/')` abortado al empezar el test (`groups.spec.ts` y dos tests de portada). Esos tests no cambian de comportamiento en este PR. Es la carga que describe O6 y queda pendiente para S06.
- E2E de fotos y agenda: 18 pasan en escritorio y móvil.
