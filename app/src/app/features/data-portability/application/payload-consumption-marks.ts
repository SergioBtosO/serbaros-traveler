/**
 * Puerto de salida: las marcas de consumo del payload pendiente (adenda S05 de ADR-005). Reservas está
 * consumida si el viaje tiene puerta; agenda, si tiene `MigrationRecord` `localStorage#agenda-v1`.
 * Adaptador: `FeaturePayloadConsumptionMarks`, sobre las public-api de bookings y agenda.
 */
export abstract class PayloadConsumptionMarks {
  abstract hasBookingGate(tripId: string): Promise<boolean>;
  abstract agendaConsumed(tripId: string): Promise<boolean>;
}
