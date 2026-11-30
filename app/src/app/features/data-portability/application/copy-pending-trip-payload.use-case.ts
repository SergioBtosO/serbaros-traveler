import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import { copyPendingPayload, pendingHasContent } from '../domain/pending-trip-payload';
import type { PayloadConsumptionMarks } from './payload-consumption-marks';
import type { PendingTripPayloadStore } from './pending-trip-payload-store';

/**
 * Comando CopyPendingTripPayload (deuda de S05, `DuplicateTrip`): copia el payload legacy pendiente
 * de `from` al viaje nuevo `to` con los ids de la copia (`copyPendingPayload`). Lo ya consumido no se
 * copia: reservas, si la copia ya tiene puerta (`CopyTripBookings` la crea antes); agenda, si el
 * original tiene su `MigrationRecord` (`CopyTripAgenda` ya copió sus tablas). Así ninguna feature
 * vuelve a consumir en la copia lo que ya tiene, y lo que no se consumió se consumirá una vez.
 * Se llama **dentro** de la transacción de `DuplicateTrip`: solo espera a repositorios.
 */
export class CopyPendingTripPayload {
  constructor(
    private readonly store: PendingTripPayloadStore,
    private readonly marks: PayloadConsumptionMarks,
    private readonly ids: IdGenerator,
  ) {}

  async execute(from: string, to: string, ids: ReadonlyMap<string, string>): Promise<void> {
    const payload = await this.store.get(from);
    if (!payload) return;
    const [booking, agenda] = await Promise.all([
      this.marks.hasBookingGate(to),
      this.marks.agendaConsumed(from),
    ]);
    const copy = copyPendingPayload(payload, to, ids, { booking, agenda }, () => this.ids.next());
    if (pendingHasContent(copy)) await this.store.put(copy);
  }
}
