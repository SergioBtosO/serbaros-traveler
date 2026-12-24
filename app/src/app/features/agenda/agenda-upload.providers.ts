import type { Provider } from '@angular/core';
import { BUNDLE_PARTS } from '@/shared/infrastructure/http/bundle-part';
import { AgendaBundlePart } from './infrastructure/http/agenda-bundle-part';

/** Lo que pone agenda en la subida de un viaje (TV2-023). */
export const AGENDA_BUNDLE_PART: Provider = {
  provide: BUNDLE_PARTS,
  useClass: AgendaBundlePart,
  multi: true,
};
