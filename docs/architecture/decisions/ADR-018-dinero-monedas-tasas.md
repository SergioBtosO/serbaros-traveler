# ADR-018: Dinero, monedas y tasas de cambio

- **Estado:** Aceptado por el PO el 25-nov-2026 (decisión D-19 y D-13: redondeo R1–R7; 2 decimales en EUR y USD, 0 en COP). Ver `docs/agent-work/S00-decisiones-po.md`.

## Contexto
Los importes se guardan como `number` en coma flotante con su código de moneda, se convierten a EUR con tasas fijas (1 / 1,08 / 4650), se redondean a entero al mostrar y la liquidación tiene un umbral de 0,5 € (RN-04, RN-58; 02 §3.3). La guía pide precisión validada y prohíbe la cotización en tiempo real.

## Decisión
- VO `Money { amountMinor: entero, currency }` con escala 2 para EUR, USD y COP en V1. La escala 2 en COP no pierde los decimales importados; la presentación formatea COP sin decimales.
- Las operaciones solo se hacen entre monedas iguales. La conversión es explícita mediante `ExchangeRateTable` (versión `legacy-2026-11`, tasas decimales y aritmética entera escalada, con redondeo half-even documentado).
- Los cálculos agregados (saldos, liquidación) se hacen en la moneda base de cálculo del viaje (EUR, igual que el legacy) y se muestran en la moneda elegida.
- `SettlementTolerance` = 0,50 EUR (paridad).
- Cada partida, pago y aporte guarda su moneda. La tabla usada es una referencia del viaje (por ahora es global).
- Los resultados se fijan con fixtures aprobados (TV1-004). Cualquier diferencia respecto al legacy por el redondeo se documenta y se aprueba.

## Alternativas
1. Mantener `number`: errores de coma flotante.
2. Librería decimal (big.js, dinero.js): es válido si la aritmética propia se queda corta; se decide en S06.
3. API de tasas: dependencia de red; no aplica en V1.

## Consecuencias
- (+) Exactitud, trazabilidad y base sólida para V2 (columnas `numeric`).
- (−) Hay que convertir en la migración (redondeo a 2 decimales, con informe).

## Requiere aprobación del PO
**Sí**:
- tasas fijas, editables por viaje o de una fuente externa, y moneda por transacción (F-Q14, T-Q7);
- moneda de los pagos (01 §9.12);
- aceptar posibles diferencias de redondeo.
