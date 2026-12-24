import type { TripId } from '@/shared/kernel/domain/ids';

/**
 * Puerto de entrada: averigua dónde vive un viaje que se abre por su dirección (TV2-020). En el dispositivo no hay nada que
 * buscar; con cuenta puede ser uno creado en otro sitio, que este dispositivo aún no conoce.
 */
export abstract class LocateTrip {
  abstract execute(tripId: TripId): Promise<void>;
}

/** Los viajes del dispositivo ya están aquí. */
export class DeviceLocateTrip extends LocateTrip {
  async execute(): Promise<void> {
    // Nada que buscar.
  }
}
