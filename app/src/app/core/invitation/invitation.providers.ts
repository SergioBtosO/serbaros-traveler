import type { EnvironmentProviders } from '@angular/core';
import { provideReceivedInvitation } from '@/features/access/received-invitation.providers';
import { provideAccountApi } from '@/shared/infrastructure/http/account-api.providers';

/** Composición de `/invitacion`: solo la API de la cuenta y la invitación. */
export const INVITATION_PROVIDERS: EnvironmentProviders[] = [
  provideAccountApi(),
  provideReceivedInvitation(),
];
