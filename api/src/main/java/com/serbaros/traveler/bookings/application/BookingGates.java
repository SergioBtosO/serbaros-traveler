package com.serbaros.traveler.bookings.application;

import java.time.Instant;
import java.util.UUID;

/** La puerta de aprobación de un viaje, para otros módulos. No comprueba permisos. */
public interface BookingGates {

  record State(int version, boolean routeApproved) {}

  /** Con las cuatro tareas de siempre y nada aprobado. */
  void create(UUID tripId, UUID createdBy, Instant now);

  State current(UUID tripId);

  /** La ruta de agenda es otra: hay que volver a aprobarla. Conserva todo lo demás (RN-25, {@code D-43}). */
  State agendaRouteChanged(UUID tripId, UUID changedBy, Instant now);
}
