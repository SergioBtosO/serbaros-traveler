import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { ok, type Result } from '@/shared/kernel/domain/result';
import type { CountryRef, PaintStyle, ToggleCountryOutcome } from '../domain/painted-country';
import { clearMap, toggleCountry, type ClearedMap } from '../domain/trip-plan';
import { ACTIVITY } from './activity-notes';
import type { PlanChange, PlanEditor } from './plan-editor';

export interface ToggleCountryInput {
  readonly tripId: TripId;
  readonly country: CountryRef;
  readonly brush: PaintStyle;
}

/**
 * Comando ToggleCountry (RN-31, TV1-027): pinta, recolorea o desmarca un país con el pincel. Si el
 * viaje aún no tiene plan, `PlanEditor` lo crea.
 */
export class ToggleCountry {
  constructor(private readonly editor: PlanEditor) {}

  execute(
    input: ToggleCountryInput,
  ): Promise<Result<PlanChange<ToggleCountryOutcome>, DomainError>> {
    return this.editor.edit(input.tripId, (plan) => {
      const toggled = toggleCountry(plan, input.country, input.brush);
      return toggled.ok ? ok({ plan: toggled.value.plan, value: toggled.value.outcome }) : toggled;
    });
  }
}

/**
 * Comando ClearMap (M01, legacy «Limpiar todo el mapa»): desmarca todos los países y vacía la ruta en
 * edición. La UI lo confirma antes (D-21).
 */
export class ClearMap {
  constructor(private readonly editor: PlanEditor) {}

  execute(input: {
    readonly tripId: TripId;
  }): Promise<Result<PlanChange<ClearedMap>, DomainError>> {
    return this.editor.edit(
      input.tripId,
      (plan) => {
        const result = clearMap(plan);
        return ok({ plan: result.plan, value: result.cleared });
      },
      () => ACTIVITY.mapCleared(),
    );
  }
}
