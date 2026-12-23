package com.serbaros.traveler.audit.application;

import java.util.UUID;

/**
 * Registro de seguridad, solo de altas (06, §8). Se llama dentro de la transacción de la acción: si no
 * se puede auditar, la acción no se guarda. Sin PII, solo ids.
 */
public interface SecurityAudit {

  /** @param actorUserId {@code null} si no lo hace una persona; @param tripId y targetId, si los hay */
  record Event(String action, String outcome, UUID actorUserId, UUID tripId, UUID targetId) {}

  void record(Event event);
}
