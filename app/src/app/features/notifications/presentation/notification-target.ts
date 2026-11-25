import type { NotificationTarget } from '../domain/notification-policy';

/** Enlace interno de cada destino (deep link, J24, `openNotificationTarget` del legacy). */
export interface NotificationLink {
  readonly commands: readonly string[];
  readonly queryParams: Record<string, string>;
}

/**
 * Reservas y Agenda abren su fase del viaje. Grupos e Integrantes abren el Planificador en esa
 * sección (`?seccion=`), como el legacy.
 */
export function notificationLink(tripId: string, target: NotificationTarget): NotificationLink {
  switch (target) {
    case 'booking':
      return { commands: ['/viajes', tripId, 'reservas'], queryParams: {} };
    case 'agenda':
      return { commands: ['/viajes', tripId, 'agenda'], queryParams: {} };
    case 'groups':
      return { commands: ['/viajes', tripId, 'planificador'], queryParams: { seccion: 'grupos' } };
    case 'members':
      return {
        commands: ['/viajes', tripId, 'planificador'],
        queryParams: { seccion: 'integrantes' },
      };
  }
}
