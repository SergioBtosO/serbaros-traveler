import type { MemberId, OriginId } from '@/shared/kernel/domain/ids';
import { LIVES_AT_DESTINATION } from './member';
import type { Trip } from './trip';

/** Grupo derivado por dónde vive cada integrante. No se persiste (domain-model §4.1). */
export type AutoOriginGroup =
  | {
      readonly kind: 'origin';
      readonly originId: OriginId;
      readonly name: string;
      readonly memberIds: readonly MemberId[];
    }
  | {
      readonly kind: 'destination';
      /** Nombre del destino (1.ª parada de la ruta de agenda); `null` si no hay, y la UI dice «Destino». */
      readonly name: string | null;
      readonly memberIds: readonly MemberId[];
    }
  | { readonly kind: 'unassigned'; readonly memberIds: readonly MemberId[] };

/**
 * **AutoOriginGroups** (legacy `getAutoOriginGroups`, l. 13885): un grupo por cada origen que
 * tenga al menos un integrante activo (se omiten los orígenes huérfanos), el de «Destino» si alguien
 * vive allí o la ruta de agenda tiene destino, y «Sin origen» si hay integrantes sin origen. El
 * destino lo aporta Planning a través del caso de uso. Los integrantes de baja no aparecen (D-16):
 * no van a viajar y no deben generar avisos de «sin origen».
 */
export function autoOriginGroups(trip: Trip, destinationName: string | null): AutoOriginGroup[] {
  const members = trip.members.filter((m) => m.status !== 'inactive');
  const originIds = new Set<string>(trip.origins.map((o) => o.id));

  const out: AutoOriginGroup[] = trip.origins.flatMap((origin) => {
    const memberIds = members.filter((m) => m.livesIn === origin.id).map((m) => m.id);
    return memberIds.length > 0
      ? [{ kind: 'origin' as const, originId: origin.id, name: origin.name, memberIds }]
      : [];
  });

  const atDestination = members.filter((m) => m.livesIn === LIVES_AT_DESTINATION).map((m) => m.id);
  if (atDestination.length > 0 || destinationName) {
    out.push({ kind: 'destination', name: destinationName, memberIds: atDestination });
  }

  const unassigned = members
    .filter(
      (m) =>
        m.livesIn === null || (m.livesIn !== LIVES_AT_DESTINATION && !originIds.has(m.livesIn)),
    )
    .map((m) => m.id);
  if (unassigned.length > 0) out.push({ kind: 'unassigned', memberIds: unassigned });
  return out;
}
