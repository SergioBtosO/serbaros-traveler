import { inject, Injectable } from '@angular/core';
import { TripsDbTables } from '@/shared/infrastructure/db/trips-tables';
import { BundlePartReader, type BundlePart } from '@/shared/infrastructure/http/bundle-part';
import { ActivityLog } from '@/shared/kernel/application/activity-log';
import type { TripId } from '@/shared/kernel/domain/ids';
import { CurrentTravelerReader } from '../../application/current-traveler-reader';
import { TripRepository } from '../../application/trip-repository';
import { fromDefinition, fromOptionalResidence, fromPersonalData } from './trip-mapping';

/** El viaje, sus integrantes y la bitácora. El historial importado del legacy es texto libre: no va. */
@Injectable()
export class TripBundlePart extends BundlePartReader {
  private readonly trips = inject(TripRepository);
  private readonly tables = inject(TripsDbTables);
  private readonly log = inject(ActivityLog);
  private readonly traveler = inject(CurrentTravelerReader);

  async read(tripId: TripId): Promise<BundlePart | null> {
    const trip = await this.trips.get(tripId);
    if (!trip) {
      const stored = await this.tables.trips.where('id').equals(tripId).count();
      return stored ? { data: {}, unreadable: 1, attachments: [] } : null;
    }
    const [activity, me] = await Promise.all([this.log.list(tripId), this.traveler.current()]);
    const { definition } = trip;
    const goal = definition.budgetGoal;
    return {
      data: {
        trip: {
          id: trip.id,
          createdAt: trip.meta.createdAt,
          definition: fromDefinition(definition),
          budgetGoal: goal && { scope: goal.scope, amount: goal.amount },
          coverFileId: null,
          fieldsConfig: trip.fieldsConfig,
          members: trip.members.map((member) => ({
            id: member.id,
            name: member.name,
            role: member.role,
            status: member.status,
            color: member.color,
            livesIn: fromOptionalResidence(member.livesIn),
            itinerary: member.itinerary,
          })),
          origins: trip.origins.map(({ id, name, countryName, point, preferences }) => ({
            id,
            name,
            countryName,
            point: point && { lat: point.lat, lon: point.lon },
            preferences,
          })),
          groups: trip.groups.map(({ id, name, types, memberIds }) => ({
            id,
            name,
            types,
            memberIds,
          })),
        },
        personalData: trip.members
          .map(({ id, personalData }) => ({ memberId: id, data: fromPersonalData(personalData) }))
          .filter(({ data }) => Object.values(data).some((value) => value !== null)),
        activity: activity
          .filter((entry) => !entry.imported)
          .map(({ id, at, category, text }) => ({ id, at, category, text })),
      },
      unreadable: 0,
      attachments: definition.cover
        ? [{ purpose: 'cover', owner: trip.id, file: definition.cover, name: '' }]
        : [],
      myMemberId: trip.members.find((m) => me && m.travelerProfileId === me.id)?.id ?? null,
    };
  }
}
