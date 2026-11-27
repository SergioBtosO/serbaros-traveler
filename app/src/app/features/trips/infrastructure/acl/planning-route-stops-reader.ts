import { Injectable, inject } from '@angular/core';
import { GetAgendaStopsQuery } from '@/features/planning/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { RouteStopsReader, type RouteStopOption } from '../../application/route-stops-reader';

/** Adaptador ACL de trips sobre la public-api de planning (DR-07): paradas de la ruta de agenda. */
@Injectable()
export class PlanningRouteStopsReader extends RouteStopsReader {
  private readonly agendaStopsQuery = inject(GetAgendaStopsQuery);

  agendaStops(tripId: TripId): Promise<readonly RouteStopOption[]> {
    return this.agendaStopsQuery.execute(tripId);
  }
}
