package com.serbaros.traveler.planning.application.port;

import com.serbaros.traveler.planning.domain.GateVersion;
import java.time.Instant;
import java.util.UUID;

/** La puerta de reservas es de {@code bookings}, que depende de este módulo: los conecta {@code bootstrap}. */
public interface BookingGate {

  GateVersion current(UUID tripId);

  /** Evento {@code AgendaRouteChanged}, en la misma transacción: hay que volver a aprobar la ruta. */
  GateVersion agendaRouteChanged(UUID tripId, UUID changedBy, Instant now);
}
