import type { Routes } from '@angular/router';
import { AGENDA_BUNDLE_PART } from '@/features/agenda/agenda-upload.providers';
import { BOOKINGS_BUNDLE_PART } from '@/features/bookings/bookings-upload.providers';
import { PENDING_BUNDLE_PART } from '@/features/data-portability/data-portability-upload.providers';
import { FINANCE_BUNDLE_PART } from '@/features/finance/finance-upload.providers';
import { PLANNING_BUNDLE_PART } from '@/features/planning/planning-upload.providers';
import { provideTripUpload } from '@/features/trip-upload/trip-upload.providers';
import { TRIP_UPLOAD_ROUTES } from '@/features/trip-upload/trip-upload.routes';
import { TRIPS_BUNDLE_PART } from '@/features/trips/trips-upload.providers';
import { DEVICE_FEATURE_PROVIDERS } from './device-features.providers';
import type { RouteProviders } from './shell-features.providers';

/** Todo lo que lee va del dispositivo; `AccountApi`, del shell. */
export const TRIP_UPLOAD_PROVIDERS: RouteProviders = [
  ...DEVICE_FEATURE_PROVIDERS,
  // Primero, si lo pendiente se lee; después la agenda, que guarda lo que consume de ello.
  PENDING_BUNDLE_PART,
  AGENDA_BUNDLE_PART,
  TRIPS_BUNDLE_PART,
  PLANNING_BUNDLE_PART,
  BOOKINGS_BUNDLE_PART,
  FINANCE_BUNDLE_PART,
  provideTripUpload(),
];

/** Subir un viaje a la cuenta (TV2-023), en su propio trozo diferido. */
export const TRIP_UPLOAD_SHELL_ROUTES: Routes = [
  { path: '', providers: TRIP_UPLOAD_PROVIDERS, children: TRIP_UPLOAD_ROUTES },
];
