import { Injectable, inject } from '@angular/core';
import { GetTripPlanQuery } from '@/features/planning/public-api';
import { GetTripQuery } from '@/features/trips/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { FinanceTripReader, type FinanceTrip } from '../../application/finance-ports';

/**
 * Adaptador ACL de `FinanceTripReader` sobre `trips` y `planning` (DR-07). No expone PII de los
 * integrantes (ADR-007): solo id, nombre, estado (activo/baja D-16) y color, más la moneda de
 * presupuesto del viaje (`budgetCurrency`).
 */
@Injectable()
export class TripsFinanceTripReader extends FinanceTripReader {
  private readonly trips = inject(GetTripQuery);
  private readonly plans = inject(GetTripPlanQuery);

  async read(tripId: TripId): Promise<FinanceTrip | null> {
    const [trip, plan] = await Promise.all([
      this.trips.execute(tripId),
      this.plans.execute(tripId),
    ]);
    if (!trip) return null;
    return {
      tripId: trip.id,
      members: trip.members.map((m) => ({
        id: m.id,
        name: m.name,
        status: m.status,
        color: m.color,
      })),
      displayCurrency: plan?.budget.displayCurrency ?? trip.definition.baseCurrency,
    };
  }
}
