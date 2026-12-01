import { Injectable, inject } from '@angular/core';
import { GetTripQuery } from '@/features/trips/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { FundTripReader, type FundTripContext } from '../../application/fund-ports';

/**
 * Adaptador ACL de FundTripReader sobre `GetTripQuery` de trips. Solo pasa nombre, color y estado de
 * cada integrante (sin PII, ADR-007), en el orden de alta, y los grupos personalizados (`Trip.groups`).
 */
@Injectable()
export class TripsFundTripReader extends FundTripReader {
  private readonly trips = inject(GetTripQuery);

  async read(tripId: TripId): Promise<FundTripContext | null> {
    const trip = await this.trips.execute(tripId);
    if (!trip) return null;
    return {
      members: trip.members.map((m) => ({
        id: m.id,
        name: m.name,
        color: m.color,
        status: m.status,
      })),
      groups: trip.groups.map((g) => ({
        id: g.id,
        name: g.name,
        types: g.types,
        memberIds: g.memberIds,
      })),
    };
  }
}
