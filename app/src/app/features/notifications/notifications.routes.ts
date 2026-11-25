import type { Routes } from '@angular/router';

/** Notificaciones (P06). */
export const NOTIFICATIONS_ROUTES: Routes = [
  {
    path: 'notificaciones',
    title: 'Notificaciones · Traveler',
    data: { heading: 'Notificaciones' },
    loadComponent: () =>
      import('./presentation/notifications.page').then((m) => m.NotificationsPage),
  },
];
