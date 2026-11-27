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

## Notas de implementación (S04, TV1-030, 27-nov-2026)
- `shared/kernel/domain/exchange-rates.ts`: tabla `legacy-2026-11` (1 EUR = 1,08 USD = 4650 COP) como fracciones exactas con `BigInt`. `convertMoney` redondea half-even una sola vez por importe (R2); no hay conversiones intermedias.
- `shared/kernel/domain/money-format.ts`: `formatMoney` con 2 decimales en EUR/USD y 0 en COP, igual que los fixtures de S00 («€673,00», «$116,13», «$500.000 COP»).
- El presupuesto estimado (`planning/domain/budget-estimate.ts`) multiplica cada tarifa en su moneda, convierte cada subtotal a la moneda del presupuesto y solo entonces suma. Las tarifas personalizadas se guardan en la moneda en que se escriben (D-13). Casos PRE-01, PRE-02 y PRE-04 en `infrastructure/rates/budget-fixtures.spec.ts`.
- Meta de presupuesto (TV1-030 PR 2, `planning/domain/budget-goal.ts`): la meta se convierte a la moneda del presupuesto con `convertMoney` (un único redondeo) y se compara en enteros; el porcentaje es `round(real / meta × 100)`, como el legacy. Caso PRE-03.
- **D-33** (`trips/domain/trip.ts`, `updateTripDefinition`): al cambiar la moneda base, una meta que estaba en la base anterior se convierte a la nueva con `legacy-2026-11` y queda guardada convertida; una meta en otra moneda, elegida a propósito, se conserva. El caso de uso devuelve `goalConversion` (importe anterior, nuevo y versión de la tabla) y M02 avisa del nuevo importe y de que alternar monedas puede mover algún céntimo (10,06 $ → 9,31 € → 10,05 $). M02 ya no reetiqueta la meta al cambiar la base cuando el viaje tiene meta. El dominio de trips importa solo `shared/kernel/domain` (sin infraestructura).

## Consecuencias
- (+) Exactitud, trazabilidad y base sólida para V2 (columnas `numeric`).
- (−) Hay que convertir en la migración (redondeo a 2 decimales, con informe).

## Requiere aprobación del PO
**Sí**:
- tasas fijas, editables por viaje o de una fuente externa, y moneda por transacción (F-Q14, T-Q7);
- moneda de los pagos (01 §9.12);
- aceptar posibles diferencias de redondeo.
