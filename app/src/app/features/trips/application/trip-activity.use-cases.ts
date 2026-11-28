import type { ActivityLog } from '@/shared/kernel/application/activity-log';
import { renderActivityText, type ActivityCategory } from '@/shared/kernel/domain/activity';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import type { TripRepository } from './trip-repository';

/** Entrada de la bitácora lista para mostrar: los integrantes ya con su nombre actual. */
export interface TripActivityItem {
  readonly id: string;
  readonly at: Instant;
  readonly category: ActivityCategory;
  readonly text: string;
}

/**
 * Consulta GetTripActivityQuery (RN-10, P08): la bitácora del viaje, de lo más reciente a lo más
 * antiguo, con el nombre actual de cada integrante citado (ADR-007: se guardan ids, no nombres).
 */
export class GetTripActivityQuery {
  constructor(
    private readonly trips: TripRepository,
    private readonly log: ActivityLog,
  ) {}

  async execute(tripId: TripId): Promise<readonly TripActivityItem[]> {
    const [trip, entries] = await Promise.all([this.trips.get(tripId), this.log.list(tripId)]);
    const names = new Map((trip?.members ?? []).map((m) => [m.id as string, m.name]));
    return entries.map((e) => ({
      id: e.id,
      at: e.at,
      category: e.category,
      // También las importadas: tras restaurar un respaldo, las de V1 llegan con sus referencias.
      text: renderActivityText(e.text, (id) => names.get(id) ?? null),
    }));
  }
}

/** Comando ClearTripActivity (legacy «Borrar historial»): la UI lo confirma antes (D-21). */
export class ClearTripActivity {
  constructor(private readonly log: ActivityLog) {}

  execute(tripId: TripId): Promise<void> {
    return this.log.clear(tripId);
  }
}
