import type { Routes } from '@angular/router';
import { receiveInvitation } from './invitation.guard';
import { InvitationPage } from './invitation.page';
import { INVITATION_PROVIDERS } from './invitation.providers';

/** `/invitacion` (TV2-021). Con sus propios proveedores: no carga el shell. */
export const INVITATION_ROUTES: Routes = [
  {
    path: '',
    title: 'Invitación · Traveler',
    providers: INVITATION_PROVIDERS,
    canActivate: [receiveInvitation],
    // Abrir otro enlace en la misma pestaña solo cambia el fragmento.
    runGuardsAndResolvers: 'always',
    resolve: { arrival: () => ({}) },
    component: InvitationPage,
  },
];
