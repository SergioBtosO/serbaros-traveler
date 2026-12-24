import type { Provider } from '@angular/core';
import { BUNDLE_PARTS } from '@/shared/infrastructure/http/bundle-part';
import { PlanBundlePart } from './infrastructure/http/plan-bundle-part';

/** Lo que pone planning en la subida de un viaje (TV2-023). */
export const PLANNING_BUNDLE_PART: Provider = {
  provide: BUNDLE_PARTS,
  useClass: PlanBundlePart,
  multi: true,
};
