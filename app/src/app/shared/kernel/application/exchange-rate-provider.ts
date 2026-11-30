import type { ExchangeRateTable } from '../domain/exchange-rates';
import type { TripId } from '../domain/ids';

/**
 * Puerto de salida ExchangeRateProvider (ADR-018, **D-48**): la tabla de tasas que usa un viaje. Por
 * defecto es la fija `legacy-2026-11`; si el viaje fija sus propias tasas, devuelve esas (con su propia
 * `version`). Sin fuente externa ni red. Quien convierte guarda la tasa aplicada junto al importe
 * (`AppliedExchangeRate`).
 *
 * Adaptadores: `FixedExchangeRateProvider` (`shared/infrastructure`, siempre la tabla fija; arranque de
 * S06) y, en la fase 2, el de finance sobre la tabla `tripExchangeRates`, con la fija como respaldo.
 */
export abstract class ExchangeRateProvider {
  abstract forTrip(tripId: TripId): Promise<ExchangeRateTable>;
}
