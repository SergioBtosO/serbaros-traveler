import type { ActivatedRoute } from '@angular/router';
import { map, type Observable } from 'rxjs';

/**
 * `:tripId` de la ruta o de sus antecesoras: las subpestañas del Planificador cuelgan de
 * `viajes/:tripId/planificador`.
 */
export function tripIdFrom(route: ActivatedRoute): Observable<string | null> {
  return route.paramMap.pipe(
    map(
      () => route.pathFromRoot.map((r) => r.snapshot.paramMap.get('tripId')).find(Boolean) ?? null,
    ),
  );
}
