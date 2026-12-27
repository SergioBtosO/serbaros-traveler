import { inject } from '@angular/core';
import type { CanActivateFn, Routes } from '@angular/router';
import type { TripId } from '@/shared/kernel/domain/ids';
import { LocateTrip } from './application/locate-trip.use-case';
import { PAGE_TEXTS, pageTitle } from '@/shared/i18n/page.texts';

const PAGES = PAGE_TEXTS();

/** Un viaje de la cuenta puede abrirse por su dirección sin que este dispositivo lo conozca todavía. */
export const locateTrip: CanActivateFn = async (route) => {
  await inject(LocateTrip).execute(route.paramMap.get('tripId') as TripId);
  return true;
};

const tripForm = () =>
  import('./presentation/trip-form-dialog.component').then((m) => m.TripFormDialogComponent);

/**
 * Modales de trips (M02) en el outlet `modal` del shell: el dashboard sigue debajo y la URL es
 * enlazable. Abrir: `[routerLink]="[{ outlets: { modal: ['editar-viaje', id] } }]"`.
 */
export const TRIP_MODAL_ROUTES: Routes = [
  { path: 'nuevo-viaje', outlet: 'modal', loadComponent: tripForm },
  {
    path: 'editar-viaje/:tripId',
    canActivate: [locateTrip],
    outlet: 'modal',
    loadComponent: tripForm,
  },
  {
    path: 'definir-fechas/:tripId',
    canActivate: [locateTrip],
    outlet: 'modal',
    loadComponent: tripForm,
  },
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
    title: pageTitle(PAGES.members),
    loadComponent: () => import('./presentation/members/members.page').then((m) => m.MembersPage),
  },
  {
    path: 'grupos',
    title: pageTitle(PAGES.groups),
    loadComponent: () => import('./presentation/groups/groups.page').then((m) => m.GroupsPage),
  },
];
