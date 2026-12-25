import type { Provider } from '@angular/core';
import { BUNDLE_PARTS } from '@/shared/infrastructure/http/bundle-part';
import { TripBundlePart } from './infrastructure/http/trip-bundle-part';

/** Lo que pone trips en la subida de un viaje (TV2-023). */
export const TRIPS_BUNDLE_PART: Provider = {
  provide: BUNDLE_PARTS,
  useClass: TripBundlePart,
  multi: true,
};
