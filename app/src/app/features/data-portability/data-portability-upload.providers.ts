import type { Provider } from '@angular/core';
import { BUNDLE_PARTS } from '@/shared/infrastructure/http/bundle-part';
import { PendingBundlePart } from './infrastructure/http/pending-bundle-part';

/** Lo que pone data-portability en la subida de un viaje (TV2-023). */
export const PENDING_BUNDLE_PART: Provider = {
  provide: BUNDLE_PARTS,
  useClass: PendingBundlePart,
  multi: true,
};
