import { TripScopedDataEraser } from '../application/trip-scoped-data-eraser';

/** Doble de TripScopedDataEraser que registra los viajes borrados. `fail` simula un fallo. */
export class RecordingTripScopedDataEraser extends TripScopedDataEraser {
  readonly erased: string[] = [];
  fail = false;

  async eraseTrip(tripId: string): Promise<void> {
    if (this.fail) throw new DOMException('Bloqueado', 'InvalidStateError');
    this.erased.push(tripId);
  }
}
