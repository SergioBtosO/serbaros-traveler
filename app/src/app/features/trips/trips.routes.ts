import type { Routes } from '@angular/router';

const tripForm = () =>
  import('./presentation/trip-form-dialog.component').then((m) => m.TripFormDialogComponent);

/**
 * Modales de trips (M02) en el outlet `modal` del shell: el dashboard sigue debajo y la URL es
 * enlazable. Abrir: `[routerLink]="[{ outlets: { modal: ['editar-viaje', id] } }]"`.
 */
export const TRIP_MODAL_ROUTES: Routes = [
  { path: 'nuevo-viaje', outlet: 'modal', loadComponent: tripForm },
  { path: 'editar-viaje/:tripId', outlet: 'modal', loadComponent: tripForm },
  { path: 'definir-fechas/:tripId', outlet: 'modal', loadComponent: tripForm },
];

/** `/viajes/nuevo` (enlaces de S02 y del menú) abre el modal sobre Mis viajes. */
export const NEW_TRIP_REDIRECT_ROUTES: Routes = [
  { path: 'viajes/nuevo', pathMatch: 'full', redirectTo: '/viajes(modal:nuevo-viaje)' },
];

/**
 * «Integrantes» y «Grupos» del Planificador (`viajes/:tripId/planificador/integrantes` y `/grupos`,
 * TV1-029, P11 y P12).
 */
export const TRIP_PLANNER_ROUTES: Routes = [
  {
    path: 'integrantes',
    title: 'Integrantes · Traveler',
    loadComponent: () => import('./presentation/members/members.page').then((m) => m.MembersPage),
  },
  {
    path: 'grupos',
    title: 'Grupos · Traveler',
    loadComponent: () => import('./presentation/groups/groups.page').then((m) => m.GroupsPage),
  },
];
