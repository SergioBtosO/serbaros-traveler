import { Injectable, inject } from '@angular/core';
import {
  ClearTripActivity,
  confirmedMembers,
  GetTripActivityQuery,
  GetTripQuery,
  headcountOf,
  registeredMembers,
  toDefinitionInput,
  UpdateTripDefinition,
} from '@/features/trips/public-api';
import type { Currency } from '@/shared/kernel/domain/currency';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import {
  PlanTripReader,
  type TripActivityLine,
  type TripBudgetContext,
  type TripOverview,
} from '../../application/plan-trip-reader';

/**
 * Adaptador ACL de planning sobre la public-api de trips (DR-07): la moneda base del viaje y, para el
 * presupuesto, las personas efectivas de HeadcountPolicy (D-01) y la meta (RN-06).
 */
@Injectable()
export class TripsPlanTripReader extends PlanTripReader {
  private readonly getTrip = inject(GetTripQuery);
  private readonly getActivity = inject(GetTripActivityQuery);
  private readonly clearTripActivity = inject(ClearTripActivity);
  private readonly updateDefinition = inject(UpdateTripDefinition);

  async baseCurrency(tripId: TripId): Promise<Currency | null> {
    return (await this.getTrip.execute(tripId))?.definition.baseCurrency ?? null;
  }

  async budgetContext(tripId: TripId): Promise<TripBudgetContext | null> {
    const trip = await this.getTrip.execute(tripId);
    if (!trip) return null;
    const goal = trip.definition.budgetGoal;
    return {
      headcount: headcountOf(trip.members, trip.definition.membersMin),
      goal: goal ? { scope: goal.scope, amount: goal.amount } : null,
    };
  }

  async overview(tripId: TripId): Promise<TripOverview | null> {
    const trip = await this.getTrip.execute(tripId);
    if (!trip) return null;
    const { dates, membersMin, membersMax, baseCurrency, budgetGoal } = trip.definition;
    return {
      dates,
      membersMin,
      membersMax,
      baseCurrency,
      goal: budgetGoal ? { scope: budgetGoal.scope, amount: budgetGoal.amount } : null,
      confirmed: confirmedMembers(trip.members).length,
      registered: registeredMembers(trip.members).length,
    };
  }

  activity(tripId: TripId): Promise<readonly TripActivityLine[]> {
    return this.getActivity.execute(tripId);
  }

  clearActivity(tripId: TripId): Promise<void> {
    return this.clearTripActivity.execute(tripId);
  }

  async setBudgetGoalAmount(
    tripId: TripId,
    amount: Money | null,
  ): Promise<Result<null, DomainError>> {
    const trip = await this.getTrip.execute(tripId);
    if (!trip) return err(domainError('TRIP_NOT_FOUND', 'El viaje no existe o ya se eliminó'));
    const scope = trip.definition.budgetGoal?.scope ?? 'person';
    const result = await this.updateDefinition.execute({
      tripId,
      expectedVersion: trip.meta.version,
      definition: {
        ...toDefinitionInput(trip.definition),
        budgetGoal: amount && amount.amountMinor > 0 ? { scope, amount } : null,
      },
    });
    return result.ok ? ok(null) : result;
  }
}
