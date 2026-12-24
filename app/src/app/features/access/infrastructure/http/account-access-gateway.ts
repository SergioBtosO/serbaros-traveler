import type { TripAccesses } from '@/shared/kernel/application/trip-accesses';
import { domainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { ok } from '@/shared/kernel/domain/result';
import type { TripRole } from '@/shared/kernel/domain/trip-permissions';
import type { AccountApi } from '@/shared/infrastructure/http/account-api';
import type { ErrorContext } from '@/shared/infrastructure/http/account-errors';
import type { Schemas } from '@/shared/infrastructure/http/traveler-api';
import {
  TripAccessGateway,
  type InvitedRole,
  type Outcome,
  type PendingInvitation,
  type PersonWithAccess,
} from '../../application/access-ports';

const changed = () =>
  domainError('ACCESS_CHANGED', 'Alguien cambió los accesos. Revisa la lista antes de repetirlo.');
const ERRORS: ErrorContext = {
  conflict: changed,
  missing: changed,
  codes: {
    MEMBER_LINK_CHANGED: () =>
      domainError('ACCESS_LINK_CHANGED', 'El vínculo ha cambiado. Revísalo antes de repetirlo.'),
    REFERENCE_INVALID: () =>
      domainError('ACCESS_MEMBER_MISSING', 'Ese integrante ya no está en el viaje.'),
    LAST_OWNER_REQUIRED: () =>
      domainError(
        'ACCESS_LAST_OWNER',
        'El viaje necesita a alguien que lo organice. Nombra antes a otra persona, o elimina el viaje.',
      ),
    // El alta se guardó, pero su enlace no llegó y no se puede volver a pedir.
    IDEMPOTENT_RESULT_GONE: () =>
      domainError('ACCESS_LINK_LOST', 'La invitación se creó sin enlace. Revócala y crea otra.'),
  },
};

const toPerson = (value: Schemas['Membership']): PersonWithAccess => ({
  userId: value.userId,
  version: value.version,
  name: value.displayName,
  role: value.role,
  memberId: value.memberId,
  pendingLink: value.pendingLink ?? null,
  isMe: value.isMe,
});

/** Accesos de los viajes de la cuenta. */
export class AccountAccessGateway extends TripAccessGateway {
  constructor(
    private readonly api: AccountApi,
    private readonly accesses: TripAccesses,
  ) {
    super();
  }

  async people(tripId: TripId): Promise<readonly PersonWithAccess[]> {
    const values = await this.api.query(tripId, () =>
      this.api.readAll('/trips/{tripId}/memberships', { path: { tripId } }),
    );
    for (const value of values) this.noteMine(tripId, value);
    return values.map(toPerson);
  }

  async pendingInvitations(tripId: TripId): Promise<readonly PendingInvitation[]> {
    const values = await this.api.query(tripId, () =>
      this.api.readAll('/trips/{tripId}/invitations', { path: { tripId } }),
    );
    return values
      .filter((value) => value.status === 'pending')
      .map(({ id, version, role, memberId, expiresAt }) => ({
        id,
        version,
        role,
        memberId,
        expiresAt,
      }));
  }

  changeRole(tripId: TripId, { userId, version }: PersonWithAccess, role: TripRole): Outcome {
    return this.membership(tripId, () =>
      this.api.change('put', '/trips/{tripId}/memberships/{userId}/role', {
        path: { tripId, userId },
        version,
        body: { role },
      }),
    );
  }

  expel(tripId: TripId, { userId, version }: PersonWithAccess): Outcome {
    return this.run(tripId, () =>
      this.api.change('delete', '/trips/{tripId}/memberships/{userId}', {
        path: { tripId, userId },
        version,
      }),
    );
  }

  leave(tripId: TripId): Outcome {
    return this.run(tripId, () =>
      this.api.change('post', '/trips/{tripId}/leave', { path: { tripId } }),
    );
  }

  proposeLink(tripId: TripId, { userId, version }: PersonWithAccess, memberId: string): Outcome {
    return this.membership(tripId, () =>
      this.api.change('put', '/trips/{tripId}/memberships/{userId}/link-proposal', {
        path: { tripId, userId },
        version,
        body: { memberId },
      }),
    );
  }

  answerLink(
    tripId: TripId,
    { userId, version }: PersonWithAccess,
    memberId: string,
    answer: 'confirm' | 'reject',
  ): Outcome {
    const options = { path: { tripId, userId }, version, body: { memberId } };
    return this.membership(tripId, () =>
      answer === 'confirm'
        ? this.api.change(
            'post',
            '/trips/{tripId}/memberships/{userId}/link-proposal/confirm',
            options,
          )
        : this.api.change(
            'post',
            '/trips/{tripId}/memberships/{userId}/link-proposal/reject',
            options,
          ),
    );
  }

  unlink(tripId: TripId, { userId, version }: PersonWithAccess): Outcome {
    return this.membership(tripId, () =>
      this.api.change('delete', '/trips/{tripId}/memberships/{userId}/link', {
        path: { tripId, userId },
        version,
      }),
    );
  }

  linkMyself(tripId: TripId, { version }: PersonWithAccess, memberId: string): Outcome {
    return this.membership(tripId, () =>
      this.api.change('put', '/trips/{tripId}/my-link', {
        path: { tripId },
        version,
        body: { memberId },
      }),
    );
  }

  invite(tripId: TripId, role: InvitedRole, memberId: string | null): Outcome<string | null> {
    return this.api.command(tripId, ERRORS, async () => {
      const { data } = await this.api.create('/trips/{tripId}/invitations', 1, ([id]) => ({
        path: { tripId },
        body: { id, role, memberId },
      }));
      return ok(data.token);
    });
  }

  revoke(tripId: TripId, { id, version }: PendingInvitation): Outcome {
    return this.run(tripId, () =>
      this.api.change('delete', '/trips/{tripId}/invitations/{invitationId}', {
        path: { tripId, invitationId: id },
        version,
      }),
    );
  }

  private run(tripId: TripId, send: () => Promise<unknown>): Outcome {
    return this.api.command(tripId, ERRORS, async () => {
      await send();
      return ok(undefined);
    });
  }

  private membership(tripId: TripId, send: () => Promise<Schemas['Membership']>): Outcome {
    return this.run(tripId, async () => this.noteMine(tripId, await send()));
  }

  /** Si es la membresía propia, la interfaz tiene que ofrecer ya lo que permite el rol nuevo. */
  private noteMine(tripId: TripId, value: Schemas['Membership']): void {
    if (!value.isMe) return;
    const known = this.accesses.of(tripId);
    // Una lectura del viaje de hace un momento repondría el rol antiguo.
    if (known?.role !== value.role || known.memberId !== value.memberId)
      this.api.readAfresh(tripId);
    this.accesses.note(tripId, value.role, value.memberId);
  }
}
