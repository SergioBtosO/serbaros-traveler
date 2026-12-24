import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Result } from '@/shared/kernel/domain/result';
import type { TripRole } from '@/shared/kernel/domain/trip-permissions';

export type Outcome<T = void> = Promise<Result<T, DomainError>>;

/** Una cuenta con acceso al viaje. */
export interface PersonWithAccess {
  readonly userId: string;
  readonly version: number;
  readonly name: string | null;
  readonly role: TripRole;
  /** Integrante vinculado a su cuenta. */
  readonly memberId: string | null;
  /** Solo lo recibe un `owner`, y solo mientras espera respuesta: es la única vez que ve el correo. */
  readonly pendingLink: {
    readonly memberId: string;
    readonly verifiedEmail: string | null;
  } | null;
  readonly isMe: boolean;
}

/** Un co-`owner` se nombra después, no se invita. */
export type InvitedRole = Exclude<TripRole, 'owner'>;

export interface PendingInvitation {
  readonly id: string;
  readonly version: number;
  readonly role: InvitedRole;
  readonly memberId: string | null;
  readonly expiresAt: string;
}

/** Puerto de salida: quién entra en un viaje de la cuenta. */
export abstract class TripAccessGateway {
  abstract people(tripId: TripId): Promise<readonly PersonWithAccess[]>;
  abstract pendingInvitations(tripId: TripId): Promise<readonly PendingInvitation[]>;
  abstract changeRole(tripId: TripId, person: PersonWithAccess, role: TripRole): Outcome;
  abstract expel(tripId: TripId, person: PersonWithAccess): Outcome;
  abstract leave(tripId: TripId): Outcome;
  abstract proposeLink(tripId: TripId, person: PersonWithAccess, memberId: string): Outcome;
  /** `memberId` es la ficha que vio quien responde: si cambió, falla. */
  abstract answerLink(
    tripId: TripId,
    person: PersonWithAccess,
    memberId: string,
    answer: 'confirm' | 'reject',
  ): Outcome;
  abstract unlink(tripId: TripId, person: PersonWithAccess): Outcome;
  abstract linkMyself(tripId: TripId, me: PersonWithAccess, memberId: string): Outcome;
  /** Devuelve el token, que solo se entrega una vez; `null` si ya se entregó y no se puede repetir. */
  abstract invite(
    tripId: TripId,
    role: InvitedRole,
    memberId: string | null,
  ): Outcome<string | null>;
  abstract revoke(tripId: TripId, invitation: PendingInvitation): Outcome;
}

export interface TripMemberName {
  readonly id: string;
  readonly name: string;
}

/** Integrantes del viaje, para dar nombre a las fichas vinculadas. Lo implementa un ACL sobre trips. */
export abstract class TripMemberNames {
  /** `null` si el viaje ya no se puede ver. */
  abstract of(tripId: TripId): Promise<readonly TripMemberName[] | null>;
}

export interface InvitationPreview {
  readonly tripTitle: string;
  readonly invitedBy: string | null;
  readonly role: InvitedRole;
  readonly expiresAt: string;
  /** Con valor si ya es miembro: se abre el viaje y la invitación no se gasta. */
  readonly existingTripId: string | null;
}

export abstract class InvitationGateway {
  abstract preview(token: string): Outcome<InvitationPreview>;
  /** Devuelve el viaje al que se ha entrado. */
  abstract accept(
    token: string,
  ): Outcome<{ readonly tripId: string; readonly linkPending: boolean }>;
}

/** Guarda el token mientras se pasa por la pantalla de acceso (07, §5). */
export abstract class InvitationTokenStore {
  abstract read(): string | null;
  abstract write(token: string | null): void;
}
