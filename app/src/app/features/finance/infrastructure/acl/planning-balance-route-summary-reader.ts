import { inject, Injectable } from '@angular/core';
import { GetAgendaRoutePlanQuery } from '@/features/planning/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import {
  BalanceRouteSummaryReader,
  type BalanceRouteSummary,
} from '../../application/balance-route-summary-reader';

/** ACL de `BalanceRouteSummaryReader` sobre la ruta de agenda de planning (D-70). */
@Injectable()
export class PlanningBalanceRouteSummaryReader extends BalanceRouteSummaryReader {
  // Opcional, como antes: sin planning en el inyector no hay resumen que mostrar.
  private readonly routePlan = inject(GetAgendaRoutePlanQuery, { optional: true });

  async routeSummary(tripId: TripId): Promise<BalanceRouteSummary | null> {
    const plan = await this.routePlan?.execute(tripId);
    if (!plan) return null;
    return {
      routeName: plan.routeName,
      stops: plan.stops.length,
      nights: plan.stops.reduce((acc, s) => acc + s.nights, 0),
    };
  }
}
