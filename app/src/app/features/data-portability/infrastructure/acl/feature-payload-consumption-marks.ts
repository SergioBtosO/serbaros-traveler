import { Injectable, inject } from '@angular/core';
import { ExportTripAgenda } from '@/features/agenda/public-api';
import { ExportTripBookings } from '@/features/bookings/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { PayloadConsumptionMarks } from '../../application/payload-consumption-marks';

/**
 * Adaptador ACL de las marcas de consumo sobre las public-api de bookings y agenda: las mismas que lee
 * el respaldo v6 (`consumedParts`): la puerta de reservas y el registro de consumo de la agenda.
 */
@Injectable()
export class FeaturePayloadConsumptionMarks extends PayloadConsumptionMarks {
  private readonly bookings = inject(ExportTripBookings);
  private readonly agenda = inject(ExportTripAgenda);

  async hasBookingGate(tripId: string): Promise<boolean> {
    return !!(await this.bookings.execute(tripId as TripId))?.gate;
  }

  async agendaConsumed(tripId: string): Promise<boolean> {
    return !!(await this.agenda.execute(tripId as TripId))?.legacyImport;
  }
}
