import type { AccountTrips } from '@/shared/kernel/application/account-trips';
import type { TripAccesses } from '@/shared/kernel/application/trip-accesses';
import { domainError } from '@/shared/kernel/domain/domain-error';
import { ok } from '@/shared/kernel/domain/result';
import type { AccountApi } from '@/shared/infrastructure/http/account-api';
import type { ErrorContext } from '@/shared/infrastructure/http/account-errors';
import {
  InvitationGateway,
  type InvitationPreview,
  type Outcome,
} from '../../application/access-ports';
import { INVITATION_NOT_VALID } from '../../application/received-invitation';

const notValid = () => domainError(INVITATION_NOT_VALID, 'Esta invitación ya no vale.');
const ERRORS: ErrorContext = { conflict: notValid, missing: notValid };
const QUEUE = 'invitacion';

/** El token viaja siempre en el cuerpo: nunca en la dirección ni en los registros. */
export class AccountInvitationGateway extends InvitationGateway {
  constructor(
    private readonly api: AccountApi,
    private readonly accounts: AccountTrips,
    private readonly accesses: TripAccesses,
  ) {
    super();
  }

  preview(token: string): Outcome<InvitationPreview> {
    return this.api.command(QUEUE, ERRORS, async () => {
      const preview = await this.api.change('post', '/invitations/preview', { body: { token } });
      if (preview.existingTripId) this.accounts.listed([preview.existingTripId]);
      return ok(preview);
    });
  }

  accept(token: string): Outcome<{ readonly tripId: string; readonly linkPending: boolean }> {
    return this.api.command(QUEUE, ERRORS, async () => {
      const { tripId, role, linkPending } = await this.api.change('post', '/invitations/accept', {
        body: { token },
      });
      this.accounts.listed([tripId]);
      this.accesses.note(tripId, role);
      return ok({ tripId, linkPending });
    });
  }
}
