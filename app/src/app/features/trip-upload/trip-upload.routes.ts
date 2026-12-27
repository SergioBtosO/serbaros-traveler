import type { Routes } from '@angular/router';
import { PAGE_TEXTS, pageTitle } from '@/shared/i18n/page.texts';

const PAGES = PAGE_TEXTS();

/** `subir/:tripId`, dentro del shell. */
export const TRIP_UPLOAD_ROUTES: Routes = [
  {
    path: '',
    title: pageTitle(PAGES.upload),
    data: { heading: PAGES.upload },
    loadComponent: () => import('./presentation/upload.page').then((m) => m.UploadPage),
  },
];
