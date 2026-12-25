import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { SIGNED_OUT_PARAM } from '../application/account-ports';
import { AccountStore } from './account.store';
import { ProfileStore } from './profile.store';

/** Ruta de la portada (P01) cuando no hay Viajero. */
export const WELCOME_PATH = '/bienvenida';
/** La portada pide el nombre de una cuenta nueva y vuelve a la invitación (lista cerrada, TV2-021). */
export const ONBOARDING_FOR_INVITATION = `${WELCOME_PATH}?volver=invitacion`;
export const afterWelcome = (volver: string | null) =>
  volver === 'invitacion' ? '/invitacion' : '/';
/** Con él vuelve la API cuando no se pudo entrar (07, §2). */
const LOGIN_ERROR_PARAM = 'authError';

/**
 * ¿Se puede usar la app? Hace falta un Viajero en el dispositivo. Quien entra con su cuenta en un
 * dispositivo nuevo ya tiene nombre: el Viajero se crea con él, sin volver a preguntarlo.
 */
async function hasTraveler(account: AccountStore, profile: ProfileStore): Promise<boolean> {
  await account.start();
  const traveler = await profile.load();
  if (account.needsName()) return false;
  if (traveler) return true;
  const name = account.signedIn() ? account.person()?.name : null;
  return name ? (await profile.start(name)).ok : false;
}

/**
 * Sin perfil de Viajero, la app no se usa: se muestra la portada (legacy `requireViajero`, §3.2).
 * Protege todas las rutas del shell.
 */
export const requireTraveler: CanActivateFn = async (route, state) => {
  const account = inject(AccountStore);
  const profile = inject(ProfileStore);
  const router = inject(Router);
  const ready = await hasTraveler(account, profile);
  // Se cuenta y se quita de la dirección, para que recargar no lo repita.
  const failure = route.queryParamMap.get(LOGIN_ERROR_PARAM);
  if (failure !== null) account.loginFailed(failure);
  if (!ready) return router.parseUrl(WELCOME_PATH);
  if (failure === null && !route.queryParamMap.has(SIGNED_OUT_PARAM)) return true;
  const url = router.parseUrl(state.url);
  url.queryParams = Object.fromEntries(
    Object.entries(url.queryParams).filter(
      ([name]) => name !== LOGIN_ERROR_PARAM && name !== SIGNED_OUT_PARAM,
    ),
  );
  return url;
};

/** La portada solo tiene sentido sin perfil: con perfil, se va al dashboard. */
export const requireNoTraveler: CanActivateFn = async (route) => {
  const account = inject(AccountStore);
  const profile = inject(ProfileStore);
  const router = inject(Router);
  return (await hasTraveler(account, profile))
    ? router.parseUrl(afterWelcome(route.queryParamMap.get('volver')))
    : true;
};
