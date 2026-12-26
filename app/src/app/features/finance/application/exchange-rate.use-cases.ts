import type { ActivityLog } from '@/shared/kernel/application/activity-log';
import type { Clock } from '@/shared/kernel/application/clock';
import { NON_BASE_CURRENCIES, type NonBaseCurrency } from '@/shared/kernel/domain/currency';
import { newMetadata, touch } from '@/shared/kernel/domain/entity-metadata';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import {
  parseDecimalRateToFraction,
  tableInForce,
  tripRateTable,
  type TripRates,
} from '../domain/exchange';
import { FINANCE_ERRORS, persistenceError } from './finance-errors';
import type {
  FinanceTripReader,
  TripExchangeRates,
  TripExchangeRatesRepository,
} from './finance-ports';

export interface SetTripExchangeRatesCommand {
  readonly tripId: TripId;
  /** Unidades por 1 EUR escritas por el usuario (hasta 6 decimales, D-48, ADR-024). */
  readonly rates: Readonly<Partial<Record<NonBaseCurrency, string>>>;
  /** `version` de la tabla que enseñaba el formulario: si ya no es la del viaje, no se guarda. */
  readonly seenTable?: string;
}

const NON_BASE_SET: ReadonlySet<string> = new Set(NON_BASE_CURRENCIES);

/**
 * Caso de uso SetTripExchangeRates (D-48, ADR-024): fija tasas propias para un viaje en
 * `tripExchangeRates`. No recalcula lo ya registrado: cada partida/pago/aporte guarda su `appliedRate`.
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

    const entries = Object.entries(command.rates);
    if (entries.length === 0) return err(FINANCE_ERRORS.ratesInvalid());

    const parsedRates: Partial<Record<NonBaseCurrency, string>> = {};
    const summaryParts: string[] = [];
    for (const [currency, raw] of entries) {
      if (!NON_BASE_SET.has(currency) || typeof raw !== 'string') {
        return err(FINANCE_ERRORS.ratesInvalid());
      }
      const fraction = parseDecimalRateToFraction(raw);
      if (!fraction) return err(FINANCE_ERRORS.ratesInvalid());
      parsedRates[currency as NonBaseCurrency] = fraction;
      summaryParts.push(`${raw.trim()} ${currency}`);
    }
    const rates: TripRates = parsedRates;
    const now = this.clock.now();
    try {
      const existing = await this.repository.get(command.tripId);
      const { seenTable } = command;
      if (seenTable !== undefined && tableInForce(existing).version !== seenTable) {
        return err(FINANCE_ERRORS.conflict());
      }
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
          text: `Tasas propias del viaje actualizadas (1 EUR = ${summaryParts.join(' · ')})`,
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
          text: 'Tasas del viaje restablecidas a la tabla de referencia',
        })
        .catch(() => undefined);
      return ok(undefined);
    } catch (cause) {
      return err(persistenceError(cause));
    }
  }
}
