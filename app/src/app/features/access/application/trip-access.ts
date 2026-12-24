import type { TripId } from '@/shared/kernel/domain/ids';
import type {
  PendingInvitation,
  PersonWithAccess,
  TripAccessGateway,
  TripMemberName,
  TripMemberNames,
} from './access-ports';

export interface TripAccessView {
  readonly people: readonly PersonWithAccess[];
  /** Vacía si quien pregunta no puede invitar. */
  readonly invitations: readonly PendingInvitation[];
  readonly members: readonly TripMemberName[];
  /** Integrantes que nadie tiene vinculados ni propuestos. */
  readonly freeMembers: readonly TripMemberName[];
}

/** Consulta de la pantalla «Accesos» (TV2-021). `null` si el viaje ya no se puede ver. */
export class GetTripAccessQuery {
  constructor(
    private readonly gateway: TripAccessGateway,
    private readonly names: TripMemberNames,
  ) {}

  async execute(tripId: TripId, canInvite: boolean): Promise<TripAccessView | null> {
    const [people, invitations, members] = await Promise.all([
      this.gateway.people(tripId),
      canInvite ? this.gateway.pendingInvitations(tripId) : [],
      this.names.of(tripId),
    ]);
    if (!members) return null;
    const taken = new Set(people.flatMap((p) => [p.memberId, p.pendingLink?.memberId]));
    return {
      people,
      invitations,
      members,
      freeMembers: members.filter((member) => !taken.has(member.id)),
    };
  }
}
