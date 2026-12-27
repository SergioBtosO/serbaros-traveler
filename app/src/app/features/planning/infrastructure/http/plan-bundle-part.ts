import { inject, Injectable } from '@angular/core';
import { PlanningDbTables } from '@/shared/infrastructure/db/planning-tables';
import { BundlePartReader, type BundlePart } from '@/shared/infrastructure/http/bundle-part';
import type { TripId } from '@/shared/kernel/domain/ids';
import { PlanEditor } from '../../application/plan-editor';
import { fromPaint, fromPlace } from './plan-mapping';

/** Un viaje al que nadie ha abierto el Planificador no tiene plan: sube el que se crearía. */
@Injectable()
export class PlanBundlePart extends BundlePartReader {
  private readonly plans = inject(PlanEditor);
  private readonly tables = inject(PlanningDbTables);

  async read(tripId: TripId): Promise<BundlePart | null> {
    await this.plans.whenIdle(tripId);
    const loaded = await this.plans.load(tripId);
    if (!loaded.ok) return null;
    const { plan, isNew } = loaded.value;
    const stored = await this.tables.tripPlans.where('tripId').equals(tripId).count();
    return {
      data: {
        plan: {
          agendaRouteId: plan.agendaRouteId,
          editingRouteId: plan.editingRouteId,
          routes: plan.routes.map(({ id, name, createdAt, stops }) => ({
            id,
            name,
            createdAt,
            stops: stops.map((stop) => ({
              id: stop.id,
              place: fromPlace(stop.place),
              nights: stop.nights,
              transportFromPrev: stop.transportFromPrev,
              connectedFromPrev: stop.connectedFromPrev,
              customRates: {
                lodging: stop.customRates.lodging ?? null,
                food: stop.customRates.food ?? null,
                leg: stop.customRates.leg ?? null,
              },
              paint: fromPaint(stop.paint),
            })),
          })),
          paintedCountries: Object.entries(plan.paintedCountries).map(([countryKey, country]) => ({
            countryKey,
            nameEs: country.nameEs,
            nameEn: country.nameEn,
            paint: fromPaint(country),
          })),
          budget: { tier: plan.budget.tier, displayCurrency: plan.budget.displayCurrency },
          routeStyle: plan.routeStyle,
        },
      },
      unreadable: isNew ? stored : 0,
      attachments: [],
    };
  }
}
