import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { countTrip } from '../domain/portable-trip';
import { PORTABILITY_ERRORS } from './data-portability-errors';
import type { TripChanges, TripDataGateway } from './trip-data-gateway';

/**
 * Verificación posterior a la escritura (hexagonal §8.1 paso 8): los viajes escritos están, con los
 * mismos recuentos, y los borrados ya no están.
 */
export async function verifyApplied(
  gateway: TripDataGateway,
  changes: TripChanges,
): Promise<Result<true, DomainError>> {
  try {
    const stored = await gateway.exportAll();
    const byId = new Map(stored.map((t) => [t.id, t]));
    for (const trip of changes.put) {
      const saved = byId.get(trip.id);
      if (!saved) return err(PORTABILITY_ERRORS.verificationFailed(`falta ${trip.id}`));
      const a = countTrip(trip);
      const b = countTrip(saved);
      const diff = (Object.keys(a) as (keyof typeof a)[]).find((k) => a[k] !== b[k]);
      if (diff) return err(PORTABILITY_ERRORS.verificationFailed(`${trip.id}:${diff}`));
    }
    const putIds = new Set(changes.put.map((t) => t.id));
    if (changes.replaceAll) {
      const extra = stored.find((t) => !putIds.has(t.id));
      if (extra) return err(PORTABILITY_ERRORS.verificationFailed(`sobra ${extra.id}`));
    }
    const remaining = changes.delete.filter((id) => byId.has(id) && !putIds.has(id));
    if (remaining.length > 0) {
      return err(PORTABILITY_ERRORS.verificationFailed(`no se borró ${remaining[0]}`));
    }
    return ok(true);
  } catch (cause) {
    return err(PORTABILITY_ERRORS.storageUnavailable(cause));
  }
}
