package com.serbaros.traveler.shared.application.port;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/** Altas repetidas (09, §1). La clave se guarda con el alta: si la transacción se deshace, no se gasta. */
public interface IdempotencyKeys {

  /**
   * @param content todo lo que distingue la petición: ruta, cuerpo y precondición. Solo se guarda su hash
   * @param resourceId lo que se crea si es la primera vez
   */
  record Request(UUID userId, UUID key, String operation, String content, UUID resourceId) {}

  /**
   * Vacío si es la primera vez. Si no, lo que creó entonces. Con la misma clave y otra petición,
   * {@code IDEMPOTENCY_KEY_REUSED}. Dos a la vez: la segunda espera a la primera.
   */
  Optional<UUID> register(Request request, Instant now);

  /** Lo mismo, sin gastarla: para cuando falta algo que puede fallar antes del alta. */
  Optional<UUID> find(Request request, Instant now);
}
