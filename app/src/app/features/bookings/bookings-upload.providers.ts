import type { Provider } from '@angular/core';
import { BUNDLE_PARTS } from '@/shared/infrastructure/http/bundle-part';
import { BookingsBundlePart } from './infrastructure/http/bookings-bundle-part';

/** Lo que pone bookings en la subida de un viaje (TV2-023). */
export const BOOKINGS_BUNDLE_PART: Provider = {
  provide: BUNDLE_PARTS,
  useClass: BookingsBundlePart,
  multi: true,
};
