import { Injectable } from '@angular/core';
import type { TripId } from '@/shared/kernel/domain/ids';
import {
  GetAgendaSummariesQuery,
  type AgendaSummary,
} from '../../application/agenda-summaries.query';
import { CopyTripAgenda, RemoveTripAgenda } from '../../application/trip-agenda.use-cases';

/*
 * Adaptadores nulos del arranque de S05: una agenda vacía. La fase 2 de agenda los sustituye en
 * `agenda.providers.ts` por las implementaciones reales y borra este archivo.
 */

@Injectable()
export class NullGetAgendaSummariesQuery extends GetAgendaSummariesQuery {
  async execute(tripIds: readonly TripId[]): Promise<readonly AgendaSummary[]> {
    return tripIds.map((tripId) => ({ tripId, entries: 0, experiences: 0 }));
  }
}

@Injectable()
export class NullCopyTripAgenda extends CopyTripAgenda {
  async execute(): Promise<void> {
    // Sin entradas ni experiencias guardadas todavía.
  }
}

@Injectable()
export class NullRemoveTripAgenda extends RemoveTripAgenda {
  async execute(): Promise<void> {
    // Sin entradas ni experiencias guardadas todavía.
  }
}
