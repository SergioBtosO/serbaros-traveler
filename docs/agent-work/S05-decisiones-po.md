# S05: registro de decisiones del Product Owner

> Continúa la numeración de `S04-decisiones-po.md` (`D-38` a `D-41`).
> Notación: **RN-xx** = regla del informe 01 §6. **Paridad** = el legacy (`legacy/index.html`) se comporta así hoy.

## Ronda 7: arranque de S05 (28-nov-2026)

Son las preguntas abiertas de Reservas y Agenda (TV1-031..034) en la matriz de paridad y en §9 de `architecture-overview.md`.

| ID | Pregunta | Decisión del PO | Cambia respecto al legacy | Afecta a |
|---|---|---|---|---|
| D-42 | F-Q1, RN-38 · ¿Aprobar la puerta de Reservas exige los 3 checks (ruta, presupuesto y grupo)? | **No exige 3/3, pero avisa.** Se puede aprobar sin los tres; antes, un diálogo de confirmación indica qué falta, en la línea de D-21. Al aprobar se marcan los tres, como el legacy | Sí: el legacy aprueba sin aviso | `bookings` (P15, `ApproveBooking`) |
| D-43 | RN-24 · ¿Qué pasa al cambiar la ruta de agenda si ya hay trabajo? | **Paridad, con aviso.** Si hay trabajo (puerta aprobada, partidas o entradas de agenda) se pide confirmación. Al confirmar se invalida solo `routeApproved`; se conservan `approved` y las partidas. Igual al borrar la ruta de agenda (RN-25) | No (paridad; el legacy ya pedía confirmación, l. 13446-13465) | `planning` (`SetAgendaRoute`, `DeleteRoute`, `HasAgendaRouteWorkQuery`), `bookings` (`InvalidateRouteApproval`) |
| D-44 | F-Q15, RN-47 · ¿El calendario acaba en la fecha de regreso o en la suma de noches? | **Suma de noches desde `startDate`.** Si se pasa de la fecha de regreso, se muestra un aviso, pero el calendario no se corta | Sí, solo el aviso | `agenda` (`ScheduleBuilder`, P21–P24) |
| D-45 | D-18, RN-40 · Si un integrante pendiente se confirma después de generar las partidas, ¿se recalculan? | **Solo las generadas que siguen en `pending` y sin edición manual.** En esas se recalculan coste y reparto con las personas de D-18. Las reservadas, las pagadas y las editadas a mano no se tocan. La sincronización sigue siendo idempotente por `sourceKey` (no duplica). Obliga a guardar en `BookingItem` una marca de «editada manualmente» (`manuallyEdited`), que el legacy no tiene | Sí: el legacy solo añade y nunca recalcula | `bookings` (`RouteToBookingSync`, `UpdateBookingItem`, `BookingItem`) |

### Asumido y después validado

| Regla | Supuesto de trabajo | Estado |
|---|---|---|
| RN-45 · Las partidas de comida y otros no salen en las pestañas de Reservas | Se mantiene la paridad: comida y otros cuentan en el resumen y el balance, pero no tienen pestaña | **Confirmada por el PO el 30-nov-2026: D-47** (ronda 8) |

## Ronda 8: cierre de S05 (30-nov-2026)

| ID | Pregunta | Decisión del PO | Cambia respecto al legacy | Afecta a |
|---|---|---|---|---|
| D-46 | D-27, adenda S05 de ADR-005 · ¿Qué hace la casilla «Incluir adjuntos» de /respaldo con las fotos de agenda de V1 (blobs en `files`)? | **Opción A: van incrustadas.** Con la casilla marcada, cada foto de V1 va en el archivo como data URL. Al importar pasa por `FileStorage` con los topes de D-27 (15 MB, MIME por magic bytes); una foto que no cumple se omite con aviso (`ATTACHMENT_DROPPED`) sin abortar el resto. Los respaldos locales (snapshots) llevan solo la referencia. Sin la casilla, no van (D-27). /respaldo avisa del tamaño del archivo cuando la casilla está marcada | Sí: el legacy no tenía fotos fuera del JSON (las guardaba como data URL en `agenda.meta`) | `data-portability` (`ExportBackup`, `DexieTripDataGateway`, `backup.page`) |
| D-47 | RN-45, O3 de la segunda opinión de S05 · ¿Las partidas de comida y otros salen en las pestañas de Reservas? | **Paridad confirmada.** Comida y otros siguen fuera de las pestañas de Reservas; se ven en el resumen y en «Por destino». Era un supuesto de trabajo desde la ronda 7 | No | `bookings` (P17–P20, `parity-matrix.md` RN-45) |
