# ADR-024: Ampliación del catálogo de monedas (V1)

- **Estado:** Aceptado por el PO el 16-dic-2026. Amplía [ADR-018](./ADR-018-dinero-monedas-tasas.md).
- **Relacionado con:** ADR-018 (dinero, monedas y tasas de cambio), ADR-005 (migración sin pérdida), ADR-009 (Dexie tras repositorios), ADR-023 (presupuesto de bundle).

## Contexto

`ADR-018` cerró inicialmente el catálogo `CURRENCIES` en `EUR`, `USD` y `COP` (RN-04) y estableció que añadir monedas exige un nuevo ADR. Tras la entrada en uso de Balance (gastos rápidos, reparto desigual y devoluciones), el PO aprueba ampliar el catálogo de monedas en toda la aplicación para cubrir viajes por Europa, Norteamérica, Latinoamérica y Asia sin introducir cotización externa ni romper fixtures, viajes guardados ni respaldos `v6`.

## Decisión

1. **Catálogo cerrado ampliado a 12 monedas ISO-4217 (`CURRENCIES`):**
   - Base histórica conservada sin cambios: `EUR`, `USD`, `COP`.
   - Nuevas monedas incorporadas: `GBP` (libra esterlina), `MXN` (peso mexicano), `JPY` (yen japonés), `CHF` (franco suizo), `CAD` (dólar canadiense), `BRL` (real brasileño), `ARS` (peso argentino), `CLP` (peso chileno) y `PEN` (sol peruano).

2. **Escala interna y decimales de presentación:**
   - La escala interna `MONEY_SCALE = 2` (`amountMinor` entero) y la moneda de cálculo (`EUR`) de `ADR-018` **no cambian**.
   - `DISPLAY_DECIMALS` en `shared/kernel/domain/money-format.ts`:
     - **0 decimales** al mostrar y en `step="1"` de formularios: `COP`, `JPY`, `CLP`.
     - **2 decimales** al mostrar y en `step="0.01"` de formularios: `EUR`, `USD`, `GBP`, `MXN`, `CHF`, `CAD`, `BRL`, `ARS`, `PEN`.
   - Se mantiene `formatAmount` (`Intl.NumberFormat('es-ES')`, `useGrouping: 'always'`, redondeo half-even, D-50/D-66).

3. **Tabla de referencia `LEGACY_2026_11` (offline, sin red) y tasas por viaje (D-48):**
   - `EUR` (`1/1`), `USD` (`108/100`) y `COP` (`4650/1`) se mantienen **bit a bit iguales** junto con `version: 'legacy-2026-11'`, para no alterar ningún fixture ni viaje previo.
   - Se añaden las tasas de referencia offline (unidades por `1 EUR`, fracciones exactas `BigInt`):
     - `GBP`: `85/100` (`0,85`)
     - `MXN`: `215/10` (`21,5`)
     - `JPY`: `165/1` (`165`)
     - `CHF`: `94/100` (`0,94`)
     - `CAD`: `150/100` (`1,5`)
     - `BRL`: `63/10` (`6,3`)
     - `ARS`: `1100/1` (`1100`)
     - `CLP`: `1050/1` (`1050`)
     - `PEN`: `405/100` (`4,05`)
   - En `TripExchangeRates` (`tripExchangeRates` en Dexie y respaldo `v6`), `rates` pasa a admitir un mapa parcial `Partial<Record<NonBaseCurrency, string>>` (con al menos una moneda válida). Las monedas no presentes en `rates` heredan automáticamente su fracción de `LEGACY_2026_11`. Esto conserva compatibilidad completa con `{ USD, COP }` ya guardados y evita migrar esquema Dexie.

4. **Alcance funcional completo:**
   - Todas las pantallas con selector de moneda comparten el catálogo de 12 monedas desde `shared/kernel/domain/currency.ts`: definición/edición de viaje (`M02`), Presupuesto (`P13`), Reservas (`booking-item-dialog`), Balance (`quick-expense`, `payment`, `fund-contribution`, diálogo de tasas) y Finanzas globales (`P04`), además de validación e importación/exportación en `data-portability`.
   - El diálogo de tasas de Balance muestra siempre las monedas principales (`USD`, `COP`), las usadas en el viaje o con tasa personalizada, y un desplegable bajo demanda para editar cualquiera de las demás monedas sin saturar el móvil ni el presupuesto CSS.

## Alternativas consideradas

1. **Mantener las nuevas monedas solo en Balance/Reservas:** descartado por el PO; obligaría a listas distintas entre Viaje/Presupuesto y Balance.
2. **Catálogo libre de cualquier ISO-4217 o descarga de tasas por API:** descartado por `ADR-018` (sin fuente externa ni red en V1 y con tasas reproducibles).
3. **Subir versión de esquema en Dexie/respaldo `v7`:** innecesario al mantener `rates` parcial y el mismo `schemaVersion = 1`.

## Consecuencias

- (+) Fuente única en `shared/kernel/domain/currency.ts` (`CURRENCIES`, `CURRENCY_META`, `NON_BASE_CURRENCIES`, `currencyInputStep`).
- (+) Cero cambios en cálculos o fixtures existentes de `EUR`, `USD` y `COP`.
- (+) Total retrocompatibilidad con Dexie actual y respaldos `v6` existentes.
- (−) Las tasas de referencia iniciales de las 9 monedas nuevas son orientativas y el usuario puede ajustarlas por viaje cuando necesite precisión local exacta.
