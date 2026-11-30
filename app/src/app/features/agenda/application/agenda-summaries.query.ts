import type { TripId } from '@/shared/kernel/domain/ids';
import type { AgendaEntryRepository, ExperienceRepository } from './agenda-repositories';

/** Resumen de la agenda de un viaje (planning: ¿hay trabajo al cambiar la ruta de agenda?, D-43). */
export interface AgendaSummary {
  readonly tripId: TripId;
  readonly entries: number;
  readonly experiences: number;
}

/**
 * Consulta GetAgendaSummariesQuery: un resumen por viaje pedido. Contrato fijado en el arranque de S05;
 * la implementa `CountAgendaSummaries` (TV1-033).
 */
export abstract class GetAgendaSummariesQuery {
  abstract execute(tripIds: readonly TripId[]): Promise<readonly AgendaSummary[]>;
}

/** Implementación de GetAgendaSummariesQuery sobre los repositorios de la agenda (TV1-033). */
export class CountAgendaSummaries extends GetAgendaSummariesQuery {
  constructor(
    private readonly entries: AgendaEntryRepository,
    private readonly experiences: ExperienceRepository,
  ) {
    super();
  }

  async execute(tripIds: readonly TripId[]): Promise<readonly AgendaSummary[]> {
    return Promise.all(
      tripIds.map(async (tripId) => ({
        tripId,
        entries: (await this.entries.listByTrip(tripId)).length,
        experiences: (await this.experiences.listByTrip(tripId)).length,
      })),
    );
  }
}
