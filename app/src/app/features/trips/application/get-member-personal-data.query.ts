import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { PersonalData } from '../domain/member';
import type { TripRepository } from './trip-repository';

/** `hidden`: quien pregunta no puede verlos. `failed`: no se han podido leer. */
export type MemberPersonalData =
  { readonly kind: 'read'; readonly data: PersonalData } | { readonly kind: 'hidden' | 'failed' };

/** Consulta GetMemberPersonalData: la ficha los necesita antes de poder guardarlos (TV2-020). */
export class GetMemberPersonalDataQuery {
  constructor(private readonly trips: TripRepository) {}

  async execute(tripId: TripId, memberId: MemberId): Promise<MemberPersonalData> {
    const trip = await this.trips.get(tripId);
    const member = trip?.members.find((m) => m.id === memberId);
    return member ? { kind: 'read', data: member.personalData } : { kind: 'failed' };
  }
}
