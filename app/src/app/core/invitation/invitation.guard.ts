import { inject } from '@angular/core';
import { type CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { ReceivedInvitation } from '@/features/access/public-api';
import { AccountStore, ONBOARDING_FOR_INVITATION } from '@/features/profile/ui';

const LOGIN_ERROR_PARAM = 'authError';

/**
 * Recoge el token del fragmento y lo quita de la dirección **sustituyendo** la entrada del historial: con
 * «Atrás» tampoco se vuelve a ver (07, §5). No exige Viajero: quien llega puede no haber usado la app.
 */
export const receiveInvitation: CanActivateFn = async (route) => {
  const invitation = inject(ReceivedInvitation);
  const account = inject(AccountStore);
  const router = inject(Router);
  const failure = route.queryParamMap.get(LOGIN_ERROR_PARAM);
  if (route.fragment) invitation.receive(route.fragment);
  if (route.fragment || failure !== null) {
    if (failure !== null) {
      await account.start();
      account.loginFailed(failure);
    }
    return new RedirectCommand(router.parseUrl('/invitacion'), {
      replaceUrl: true,
      // La página puede estar abierta con otra invitación: la dirección no cambia, pero hay que recargarla.
      onSameUrlNavigation: 'reload',
    });
  }
  await account.start();
  // La cuenta necesita un nombre antes de entrar: es el que verá el resto del viaje.
  return invitation.waiting() && account.needsName()
    ? router.parseUrl(ONBOARDING_FOR_INVITATION)
    : true;
};
