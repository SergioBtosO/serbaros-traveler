import type { Routes } from '@angular/router';
import { PAGE_TEXTS, pageTitle } from '@/shared/i18n/page.texts';

const PAGES = PAGE_TEXTS();

/** Notificaciones (P06). */
export const NOTIFICATIONS_ROUTES: Routes = [
  {
    path: 'notificaciones',
    title: pageTitle(PAGES.notifications),
    data: { heading: PAGES.notifications },
    loadComponent: () =>
      import('./presentation/notifications.page').then((m) => m.NotificationsPage),
  },
];
