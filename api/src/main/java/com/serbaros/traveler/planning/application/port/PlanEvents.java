package com.serbaros.traveler.planning.application.port;

import java.util.UUID;

/** Lo que {@code planning} deja en la auditoría (06, §8). Se escribe en la misma transacción. */
public interface PlanEvents {

  void agendaRouteChanged(UUID actor, UUID tripId, UUID routeId);
}
