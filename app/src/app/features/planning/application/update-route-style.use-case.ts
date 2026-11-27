import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { ok, type Result } from '@/shared/kernel/domain/result';
import type { RouteStyle } from '../domain/plan-settings';
import { updateRouteStyle } from '../domain/trip-plan';
import type { PlanChange, PlanEditor } from './plan-editor';

/**
 * Comando UpdateRouteStyle (TV1-028, legacy «Ajustar línea» y «Ver ruta», l. 2700–2770): cómo se
 * dibujan las líneas de ruta del viaje. Es preferencia visual: no cambia km, transporte ni presupuesto.
 */
export class UpdateRouteStyle {
  constructor(private readonly editor: PlanEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly style: RouteStyle;
  }): Promise<Result<PlanChange<null>, DomainError>> {
    return this.editor.edit(input.tripId, (plan) => {
      const updated = updateRouteStyle(plan, input.style);
      return updated.ok ? ok({ plan: updated.value, value: null }) : updated;
    });
  }
}
