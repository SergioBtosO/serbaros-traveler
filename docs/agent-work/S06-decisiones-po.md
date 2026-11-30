# S06: registro de decisiones del Product Owner

> Continúa la numeración de `S05-decisiones-po.md` (`D-42` a `D-47`).
> Notación: **RN-xx** = regla del informe 01 §6. **Paridad** = el legacy (`legacy/index.html`) se comporta así hoy.

## Ronda 9: arranque de S06 (30-nov-2026)

Son las preguntas abiertas de Finanzas e informes (TV1-035..037) en §9 de `architecture-overview.md` (F-Q13, F-Q14), en `S04-decisiones-po.md` (D-40) y en el modelo del fondo de S00 (D-15). El comportamiento legacy de referencia está en el traspaso del `functional-analyst` (Balance L10264-10410, fondo L10743-10831, informes L11878-12198).

| ID | Pregunta | Decisión del PO | Cambia respecto al legacy | Afecta a |
|---|---|---|---|---|
| D-48 | F-Q14, T-Q7 · ¿Tasas fijas, editables por viaje o de una fuente externa? ¿Moneda por transacción? | **Se mantiene la tabla fija `legacy-2026-11` y el viaje puede fijar sus propias tasas.** Cada gasto guarda su moneda y la tasa con que se convirtió (`AppliedExchangeRate`), así que cambiar después las tasas del viaje no mueve lo ya registrado. Sin fuente externa ni red | Sí: el legacy solo tiene `CURRENCY_RATES` fijas en el código (L5434) y no guarda la tasa | `shared/kernel` (`ExchangeRateProvider`, `AppliedExchangeRate`), `finance` (tabla `tripExchangeRates`, conversión en saldos), `bookings` (la partida guarda la tasa), ADR-018 |
| D-49 | F-Q13, T-Q8 · ¿Qué ruta usan los informes? ¿Word real? | **Los informes usan la ruta de agenda**, como Reservas, Agenda y Balance. Word sigue siendo .doc HTML (paridad) y el PDF sale de la impresión del navegador. Sin DOCX real | Sí, la ruta: el legacy usa la ruta en edición (`state.pinnedCities`, L6004-6040) | `reporting` (`ReportRouteReader`, `TripReportRenderer`, ruta `imprimir/viajes/:tripId`), hexagonal §8.5, C4 |
| D-50 | D-40 · ¿Se unifica el formato de importes? | **Formato único con `Intl`, locale es-ES, símbolo detrás y dos decimales** («290,00 €»). En el dashboard y las tarjetas se permite la forma compacta «290 €» | Sí: el legacy redondea a entero y pone el símbolo delante («€290», L5985) | `shared/kernel` (`formatAmount`), todas las pantallas con importes (S06 fase 2) |
| D-51 | D-15 · Si el fondo gasta más de lo aportado y la diferencia se adelantó fuera de la app, ¿cómo se registra el reintegro? | **Por defecto, como aporte pendiente de cada aportante.** Si consta quién adelantó el dinero, se registra como pago suyo | No (el legacy no trata el déficit; D-15 ya lo reparte entre los aportantes) | `finance` (`CommonFund`, `Contribution.status`, `FundRefundCalculator`) |
| D-52 | D-46, M2 (30-nov-2026) · Los respaldos locales (snapshots) llevan solo la referencia de la portada y las fotos de V1. Si el blob se borra después (cambiar la portada, reemplazar o restaurar el viaje), restaurar ese snapshot deja el viaje sin la imagen. ¿Se incrustan las imágenes en los snapshots previos a importar o restaurar, o no se borran los blobs que referencia un snapshot retenido? | **Dejarlo como está.** Los snapshots siguen llevando solo la referencia (D-46). Al restaurar se avisa de cada imagen que ya no está (`ATTACHMENT_DROPPED`) y se acepta esa pérdida | No | `data-portability` (`snapshotCurrentData`, `RestoreBackup`, /respaldo), ADR-005 (adenda S06), ADR-017 |

### Notas de aplicación (arranque técnico)

- **D-48.** La tabla `legacy-2026-11` sigue siendo la de referencia y la que usa `FixedExchangeRateProvider` mientras el viaje no fije las suyas. La tasa aplicada se guarda como fracción exacta en texto (`"108/100"`) porque `bigint` no se serializa. Los importes ya registrados en S04–S05 (tarifas personalizadas, meta, partidas) no guardaban tasa: se entienden convertidos con `legacy-2026-11`.
- **D-49.** El contenido del informe sigue siendo el del legacy (estimación por persona, itinerario, integrantes sin PII, países pintados, mapa): no incorpora gasto real ni Balance. Lo único que cambia es la ruta.
- **D-50.** Interpretación técnica para USD y COP (no la fija el PO; se le muestra en la fase 2): `Intl` es-ES da «116,13 US$» y «500.000 COP». COP sigue sin decimales (D-13, R8). El separador entre importe y símbolo es el espacio de no separación de `Intl`. Como en es-ES, las cifras de cuatro dígitos van sin punto de miles («1202,00 €»).
- **D-52.** Sin cambios de código: es el comportamiento de la rama `feature/S06-deudas-datos`, donde `RestoreSummary.warnings` lleva el aviso a /respaldo. El límite y su test (`s06-deudas-datos.integration.spec.ts`) están en la adenda S06 de ADR-005.
- **D-51.** Necesita un estado en el aporte (`paid` o `pending`) que el legacy no tiene. Los aportes legacy se consumen como `paid`.
