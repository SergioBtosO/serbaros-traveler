import { DestroyRef, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

/**
 * Enlace al modal M02 de trips («Define tu viaje») sobre la página actual, por su URL pública
 * (outlet `modal` del shell). Reporting no importa trips: solo conoce la ruta.
 */
export const NEW_TRIP_LINK = ['/', { outlets: { modal: ['nuevo-viaje'] } }] as const;

/**
 * Recarga al terminar una navegación con la página ya montada (por ejemplo, al cerrar el modal M02
 * tras guardar). Debe llamarse en un contexto de inyección (constructor).
 */
export function reloadOnNavigation(reload: () => Promise<void>): void {
  const subscription = inject(Router)
    .events.pipe(filter((event) => event instanceof NavigationEnd))
    .subscribe(() => void reload());
  inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
}
