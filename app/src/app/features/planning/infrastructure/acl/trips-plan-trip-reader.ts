import { Injectable, inject } from '@angular/core';
import { GetTripQuery, headcountOf } from '@/features/trips/public-api';
import type { Currency } from '@/shared/kernel/domain/currency';
import type { TripId } from '@/shared/kernel/domain/ids';
import { PlanTripReader, type TripBudgetContext } from '../../application/plan-trip-reader';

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
}
