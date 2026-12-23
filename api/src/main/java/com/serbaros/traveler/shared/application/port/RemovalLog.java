package com.serbaros.traveler.shared.application.port;

import java.time.Instant;
import java.util.UUID;

/**
 * Lo que hay que volver a quitar tras restaurar una copia (06, §5). Se escribe en la misma transacción que
 * el cambio. {@code now} es también el {@code updated_at} de la fila: al reaplicar se comparan.
 */
public interface RemovalLog {

  void membershipRemoved(UUID tripId, UUID userId, Instant now);

  /** @param resultingRole {@code editor} o {@code viewer} */
  void roleLowered(UUID tripId, UUID userId, String resultingRole, Instant now);

  void tripDeleted(UUID tripId, Instant now);

  void personalDataDeleted(UUID tripId, UUID memberId, Instant now);

  void memberUnlinked(UUID tripId, UUID userId, UUID memberId, Instant now);
}
