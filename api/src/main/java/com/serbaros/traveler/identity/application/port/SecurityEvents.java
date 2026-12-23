package com.serbaros.traveler.identity.application.port;

import java.util.UUID;

/** Lo que {@code identity} deja en la auditoría (06, §8). Se escribe en la misma transacción. */
public interface SecurityEvents {

  void accountCreated(UUID userId);

  void allSessionsClosed(UUID userId);

  void sessionsClosedByProvider(UUID userId);
}
