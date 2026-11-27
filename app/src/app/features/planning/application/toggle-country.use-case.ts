import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { ok, type Result } from '@/shared/kernel/domain/result';
import type { CountryRef, PaintStyle, ToggleCountryOutcome } from '../domain/painted-country';
import { toggleCountry } from '../domain/trip-plan';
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
