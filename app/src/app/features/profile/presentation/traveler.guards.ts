import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { ProfileStore } from './profile.store';

/** Ruta de la portada (P01) cuando no hay Viajero. */
export const WELCOME_PATH = '/bienvenida';

/**
 * Sin perfil de Viajero, la app no se usa: se muestra la portada (legacy `requireViajero`, §3.2).
 * Protege todas las rutas del shell.
 */
export const requireTraveler: CanActivateFn = async () => {
  const store = inject(ProfileStore);
  const router = inject(Router);
  return (await store.load()) ? true : router.parseUrl(WELCOME_PATH);
};

/** La portada solo tiene sentido sin perfil: con perfil, se va al dashboard. */
export const requireNoTraveler: CanActivateFn = async () => {
  const store = inject(ProfileStore);
  const router = inject(Router);
  return (await store.load()) ? router.parseUrl('/') : true;
};
