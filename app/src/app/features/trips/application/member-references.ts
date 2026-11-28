import type { MemberId, TripId } from '@/shared/kernel/domain/ids';

/**
 * Puerto de salida (D-16): ¿tiene el integrante partidas, pagos o aportes en otros agregados? Si los
 * tiene, no se borra: se da de baja. Adaptador: `BookingsMemberReferences` (partidas, S05); pagos y
 * aportes se suman en S06.
 */
export abstract class MemberReferences {
  abstract hasReferences(tripId: TripId, memberId: MemberId): Promise<boolean>;
}
