import type { Routes } from '@angular/router';

/** `subir/:tripId`, dentro del shell. */
export const TRIP_UPLOAD_ROUTES: Routes = [
  {
    path: '',
    title: 'Subir a tu cuenta · Traveler',
    data: { heading: 'Subir a tu cuenta' },
    loadComponent: () => import('./presentation/upload.page').then((m) => m.UploadPage),
  },
];
