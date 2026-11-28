import type { MemberId, TripId } from '@/shared/kernel/domain/ids';

/**
 * Consulta HasMemberBookingsQuery (D-16): ¿es el integrante pagador o participante de alguna partida?
 * Si lo es, trips ofrece la baja en lugar del borrado. Contrato fijado en el arranque de S05; hasta la
 * fase 2 lo implementa `NullHasMemberBookingsQuery` (`false`).
 */
export abstract class HasMemberBookingsQuery {
  abstract execute(tripId: TripId, memberId: MemberId): Promise<boolean>;
}
