import { inject, Injectable } from '@angular/core';
import { SearchPlacesQuery } from '@/features/planning/public-api';
import { TripCitySearch, type CitySearchResponse } from '../../application/city-search';

/** Adaptador ACL de trips sobre `SearchPlacesQuery` de planning (DR-07). */
@Injectable()
export class PlanningTripCitySearch extends TripCitySearch {
  private readonly searchPlaces = inject(SearchPlacesQuery);

  override async search(query: string, scope: 'popular' | 'world'): Promise<CitySearchResponse> {
    if (!query.trim()) return { scope, status: 'idle', results: [] };
    const result = await this.searchPlaces.execute(query, scope);
    if (result.ok) {
      return {
        scope,
        status: 'done',
        results: result.value.map((p) => ({
          name: p.name,
          countryNameEs: p.countryNameEs,
          point: p.point,
        })),
      };
    }
    if (scope === 'world') {
      const local = await this.searchPlaces.execute(query, 'popular');
      return {
        scope: 'world',
        status: 'degraded',
        results: local.ok
          ? local.value.map((p) => ({
              name: p.name,
              countryNameEs: p.countryNameEs,
              point: p.point,
            }))
          : [],
      };
    }
    return { scope, status: 'error', results: [] };
  }
}
