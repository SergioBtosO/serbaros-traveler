package com.serbaros.traveler.trips.application.port;

import com.serbaros.traveler.trips.domain.MyAccess;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Las cuentas de un viaje, que son de {@code access}. */
public interface Accounts {

  Optional<MyAccess> find(UUID tripId, UUID userId);

  /** Los viajes de una cuenta, con su acceso a cada uno. */
  Map<UUID, MyAccess> of(UUID userId);

  void own(UUID tripId, UUID userId, UUID memberId, Instant now);

  /** Antes de borrar una ficha: ninguna cuenta ni invitación la cita después. */
  void forgetMember(UUID tripId, UUID memberId, UUID changedBy, Instant now);
}
