import type { Routes } from '@angular/router';
import { receiveInvitation } from './invitation.guard';
import { InvitationPage } from './invitation.page';
import { INVITATION_PROVIDERS } from './invitation.providers';
import { PAGE_TEXTS, pageTitle } from '@/shared/i18n/page.texts';

const PAGES = PAGE_TEXTS();

/** `/invitacion` (TV2-021). Con sus propios proveedores: no carga el shell. */
export const INVITATION_ROUTES: Routes = [
  {
    path: '',
    title: pageTitle(PAGES.invitation),
    providers: INVITATION_PROVIDERS,
    canActivate: [receiveInvitation],
    // Abrir otro enlace en la misma pestaña solo cambia el fragmento.
    runGuardsAndResolvers: 'always',
    resolve: { arrival: () => ({}) },
    component: InvitationPage,
  },
];
