import type { MemberId, TripId } from '@/shared/kernel/domain/ids';

/**
 * Puerto de salida (D-16): ¿tiene el integrante partidas, pagos o aportes en otros agregados? Si los
 * tiene, no se borra: se da de baja. Reservas y Balance llegan en S05–S06; hasta entonces el adaptador
 * `NoMemberReferences` responde que no hay ninguna.
 */
export abstract class MemberReferences {
  abstract hasReferences(tripId: TripId, memberId: MemberId): Promise<boolean>;
}
