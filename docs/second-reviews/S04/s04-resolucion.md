# S04: resolución de la segunda opinión (PR #29 a #39)

> **Coordinación:** Tech Lead (Claude Code). El 28-nov-2026 el PO aprobó aplicar los hallazgos aceptados y escribir esta resolución.
> **Documento evaluado:** `s04-second-review.md`, elaborado por Gemini CLI con el rol `second-reviewer` sobre `main` en `99c1588`. Veredicto: **listo con observaciones**, sin bloqueantes.
> **Alcance:** lo fusionado en S04 después de la revisión parcial de los PR #27 y #28.

## 1. Verificación independiente

Antes de resolver, el coordinador comprobó cada hallazgo en el código:

- **M1, confirmado.** `trip-card.component.html:83` y `notification-target.ts:20-24` seguían enlazando con `?seccion=integrantes` y `?seccion=grupos`. Desde TV1-029 las subpestañas son rutas propias (`trips.routes.ts`: `integrantes`, `grupos`) y nadie lee ese parámetro, así que el enlace llevaba siempre a «Mapa y rutas».
- **M2, confirmado, y causa del E2E O2 intermitente.** Al confirmar en `/respaldo`, `alert-dialog` devuelve el foco a los 100 ms (`alert-dialog.component.ts:206,218-220`). Mientras tanto la acción tiene el botón deshabilitado (`[disabled]="store.busy()"`, `backup.page.html:198,235`). El navegador ignora `focus()` sobre un botón deshabilitado y el foco se pierde. No es solo un falso rojo del test: un usuario de teclado también lo pierde si la operación tarda más de 100 ms.
- **m1, confirmado con matiz de alcance.** `serve-dist.mjs:44` enviaba `no-referrer` frente al `strict-origin-when-cross-origin` de ADR-015. Ese servidor solo sirve los E2E, donde Nominatim está interceptado, así que no afecta a producción. La cabecera del hosting real es de S07.
- **m2, confirmado.** La caché en memoria de `NominatimGeocoder` guarda también los resultados vacíos y no refresca el orden de uso al leer, y la atribución no aparece en el estado de error.
- **m3, confirmado con un matiz.** La matriz (M03, M07, M08, P10, P11, RN-13–19, RN-22–23, RN-24, RN-25–33 y D1c-6) y `hexagonal-architecture.md` (§3, §4 y §8.3) iban por detrás del código. **ADR-023 sí estaba al día:** la medición tras el #39 entró en ese mismo PR, así que esa parte del hallazgo no aplica.
- **m4:**
  - **4a:** es una decisión de producto, ver §3;
  - **4b, confirmado:** si la meta convertida se redondea a 0, el dominio la quita, pero el aviso decía «pasa a 0»;
  - **4c, confirmado:** el JSON de PRE-02 tiene `input.userTyped` y el test usaba literales;
  - **4d, matizado:** el diálogo M08 ofrece las paradas de la ruta de agenda (C11) y el mapa dibuja la casa sobre la ruta en edición, con el destino como respaldo. Es intencionado y está comentado en `planner.store.ts:145`.
- **Nota de proceso:** Gemini ejecutó `npm install` en la carpeta compartida, con un `ng serve` abierto, y revirtió después `package-lock.json`. El árbol quedó limpio y `npm ls` sin incoherencias. Para próximas revisiones, debe trabajar en su propio clon.

## 2. Resolución de los hallazgos

| ID | Resolución | Qué se hace | Dónde |
|---|---|---|---|
| **M1** | **ACEPTADO, aplicado** | La tarjeta del viaje y las notificaciones enlazan a `planificador/integrantes` y `planificador/grupos`, sin `queryParams`. Test de `notificationLink` actualizado y E2E: «Integrantes» en la tarjeta abre su subpestaña | `trip-card.component.html`, `notification-target.ts` y su spec, `e2e/trips.spec.ts` |
| **M2** | **ACEPTADO, aplicado** | `ConfirmDialogComponent` recuerda el elemento con el foco al abrir. Tras confirmar, espera a que el diálogo se cierre y el botón vuelva a estar habilitado, y entonces le devuelve el foco, salvo que el usuario lo haya llevado a otro sitio (máximo 10 s). Cubre todas las confirmaciones de la app, sin tocar el código de Zard. Test unitario con un botón deshabilitado mientras dura la acción | `shared/ui/confirm-dialog.component.ts` y su spec |
| **m1** | **ACEPTADO, aplicado** | `serve-dist.mjs` envía `Referrer-Policy: strict-origin-when-cross-origin`, como ADR-015. La cabecera del hosting se fija en S07 | `tools/serve-dist.mjs` |
| **m2** | **ACEPTADO para S07** | Con la caché en IndexedDB con TTL y `/config/features.json`: no cachear vacíos ni errores indefinidamente, refrescar el orden de uso y mostrar la atribución también en error | S07 |
| **m3** | **ACEPTADO, aplicado** (salvo ADR-023, que ya estaba) | Matriz: M03, M07, M08, P10, P11, RN-13–19, RN-22–23 y RN-25–33 a «Hecho»; RN-24 y D1c-6 a «Parcial», con lo que falta. `hexagonal-architecture.md`: se quitan los nombres que no existen (`GetRoutePlanQuery`, `EstimateBudgetQuery`, `GetPresenceQuery`, `MembersReader`), se marcan como pendientes `ClearMap`, `LoadSampleRoute` y `GetTripReadinessQuery`, se añade `GetAgendaStopsQuery` y `PlanTripReader` en §4, y §8.3 describe la caché real | Documentación |
| **m4 · 4a** | **DECIDIDO (D-40)** | Se unifica en S06 con los importes reales | S06 |
| **m4 · 4b** | **ACEPTADO, aplicado** | Si la meta convertida queda en 0, M02 avisa de que se ha quitado. Test de dominio del caso | `trip-form-dialog.component.ts`, `trip.spec.ts` |
| **m4 · 4c** | **ACEPTADO, aplicado** | PRE-02 lee las tarifas escritas de `input.userTyped` del JSON | `budget-fixtures.spec.ts` |
| **m4 · 4d** | **RECHAZADO** (por diseño) | Ofrecer las paradas de la ruta de agenda en M08 es C11. Dibujar sobre la ruta en edición es lo que se ve en el Planificador, y el respaldo al destino está documentado | Sin cambio |

## 3. Decisiones del PO para cerrar S04

> **Decididas el 28-nov-2026** como D-38 a D-41 (`docs/agent-work/S04-decisiones-po.md`): P08, M01 y P14 se hacen antes de cerrar S04; el dashboard se mantiene con la ruta de agenda y Presupuesto lo avisa; el formato de importes se unifica en S06; el pellizco físico pasa a S07, junto con la caché de Nominatim.

Las preguntas eran:

1. **P08 (Resumen del Planificador), M01 («Limpiar todo el mapa») y dos puntos de P14** (centrar al tocar un pin e icono del transporte en la insignia): ¿entran antes de cerrar S04 o se pasan a S05? El dominio de M01 existe (`clearPaintedCountries`), pero no tiene comando ni UI.
2. **Ruta del dashboard frente a Presupuesto:** el dashboard estima con la ruta de agenda y en EUR. Presupuesto lo hace con la ruta en edición y en su moneda. ¿Se mantiene, y se indica en la UI?
3. **Formato de importes (4a):** Inicio muestra «290 €» (`CurrencyPipe`), las tarjetas «€290» (`formatTripAmount`) y Presupuesto «€290,00» (`formatMoney`). ¿Se alinea todo con `formatMoney` o el dashboard mantiene 0 decimales, como el legacy?
4. **Caché de Nominatim en IndexedDB** y `/config/features.json`: ¿se confirma su paso a S07?

## 4. Riesgos que se trasladan

- **S05:**
  - aviso «hay trabajo» antes de `SetAgendaRoute` o `DeleteRoute`, y suscriptor de `AgendaRouteChanged` en la misma transacción (RN-24);
  - D-18: la presencia, sobre la ruta de agenda y por `StopId`.
- **S06:**
  - Balance con `balanceHeadcount` (registrados), nunca `headcountOf`;
  - exportar el mapa a PNG con las variables CSS y la CSP `img-src`.
- **S07:**
  - m2;
  - `Referrer-Policy` en el hosting;
  - pantalla de licencias con `world-atlas`.
- **Fuera de la verificación:** la prueba S8 de pellizco en un dispositivo físico la hace el PO.

## 5. Evidencia de la corrección

Rama `chore/S04-second-review`:
- **Comprobaciones estáticas:** `format:check`, `lint`, `typecheck`, `arch` (524 módulos y 2474 dependencias, sin infracciones), `arch:selftest` (66 infracciones sembradas en 29 reglas) y `check:cases` (18 casos): correctos.
- **`test:ci`:** 71 archivos y 554 tests en verde. Hay 2 nuevos: M2 en `ConfirmDialogComponent` y 4b en D-33.
- **`build`:** inicial de 512,13 kB raw (128,01 kB transferidos), `planner-page` de 168,48 kB y `budget-page` de 15,30 kB.
- **O2 en paralelo** (8 workers):
  - con `-g "O2" --repeat-each=5`, 10 de 10 pasan (Gemini medía 7 fallos de 10);
  - con `e2e/data-portability.spec.ts --repeat-each=8`, 96 de 96.
- **E2E de la suite completa:** 66 pasan y 4 se omiten a propósito, tanto con `--workers=1` como en paralelo (8 workers). Antes de esta corrección, en paralelo fallaba O2.
