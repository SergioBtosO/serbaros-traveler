import type { Provider } from '@angular/core';
import { BUNDLE_PARTS } from '@/shared/infrastructure/http/bundle-part';
import { FinanceBundlePart } from './infrastructure/http/finance-bundle-part';

/** Lo que pone finance en la subida de un viaje (TV2-023). */
export const FINANCE_BUNDLE_PART: Provider = {
  provide: BUNDLE_PARTS,
  useClass: FinanceBundlePart,
  multi: true,
};
