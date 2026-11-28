import { Injectable, inject } from '@angular/core';
import {
  confirmedMembers,
  GetTripQuery,
  headcountOf,
  registeredMembers,
} from '@/features/trips/public-api';
import type { Currency } from '@/shared/kernel/domain/currency';
import type { TripId } from '@/shared/kernel/domain/ids';
import {
  PlanTripReader,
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
}
