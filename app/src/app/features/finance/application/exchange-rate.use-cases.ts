import type { ActivityLog } from '@/shared/kernel/application/activity-log';
import type { Clock } from '@/shared/kernel/application/clock';
import { newMetadata, touch } from '@/shared/kernel/domain/entity-metadata';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { parseDecimalRateToFraction, tripRateTable, type TripRates } from '../domain/exchange';
import { FINANCE_ERRORS, persistenceError } from './finance-errors';
import type {
  FinanceTripReader,
  TripExchangeRates,
  TripExchangeRatesRepository,
} from './finance-ports';

export interface SetTripExchangeRatesCommand {
  readonly tripId: TripId;
  /** Unidades por 1 EUR escritas por el usuario (hasta 6 decimales, D-48). */
  readonly usd: string;
  readonly cop: string;
}

/**
 * Caso de uso SetTripExchangeRates (D-48): fija tasas propias para un viaje en `tripExchangeRates`.
 * No recalcula los gastos, pagos ni aportes ya registrados: cada uno guarda su `appliedRate`.
 */
export class SetTripExchangeRates {
  constructor(
    private readonly trips: FinanceTripReader,
    private readonly repository: TripExchangeRatesRepository,
    private readonly clock: Clock,
    private readonly activity: ActivityLog,
  ) {}

  async execute(
    command: SetTripExchangeRatesCommand,
  ): Promise<Result<TripExchangeRates, DomainError>> {
    const trip = await this.trips.read(command.tripId);
    if (!trip) return err(FINANCE_ERRORS.tripNotFound());

    const usd = parseDecimalRateToFraction(command.usd);
    const cop = parseDecimalRateToFraction(command.cop);
    if (!usd || !cop) return err(FINANCE_ERRORS.ratesInvalid());

    const rates: TripRates = { USD: usd, COP: cop };
    const now = this.clock.now();
    try {
      const existing = await this.repository.get(command.tripId);
      const next: TripExchangeRates = {
        tripId: command.tripId,
        rates,
        meta: existing ? touch(existing.meta, now) : newMetadata(now),
      };
      if (!tripRateTable(`trip-${next.meta.version}`, next.rates)) {
        return err(FINANCE_ERRORS.ratesInvalid());
      }
      await this.repository.save(next);
      await this.activity
        .record(command.tripId, {
          category: 'balance',
          text: `Tasas propias del viaje actualizadas (1 EUR = ${command.usd.trim()} USD · ${command.cop.trim()} COP)`,
        })
        .catch(() => undefined);
      return ok(next);
    } catch (cause) {
      return err(persistenceError(cause));
    }
  }
}

/**
 * Caso de uso ResetTripExchangeRates (D-48): borra las tasas propias para volver a `legacy-2026-11`.
 * Tampoco modifica lo ya registrado.
 */
export class ResetTripExchangeRates {
  constructor(
    private readonly repository: TripExchangeRatesRepository,
    private readonly activity: ActivityLog,
  ) {}

  async execute(tripId: TripId): Promise<Result<void, DomainError>> {
    try {
      const existing = await this.repository.get(tripId);
      if (!existing) return ok(undefined);
      await this.repository.delete(tripId);
      await this.activity
        .record(tripId, {
          category: 'balance',
          text: 'Tasas del viaje restablecidas a la tabla de referencia (legacy-2026-11)',
        })
        .catch(() => undefined);
      return ok(undefined);
    } catch (cause) {
      return err(persistenceError(cause));
    }
  }
}
