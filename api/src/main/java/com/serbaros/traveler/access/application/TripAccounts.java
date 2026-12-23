package com.serbaros.traveler.access.application;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Las cuentas de un viaje, para otros módulos. No comprueba permisos: quien lo usa ya los ha comprobado, y
 * dentro de su misma transacción.
 */
public interface TripAccounts {

  /** @param memberId su ficha vinculada, o {@code null} */
  record Access(UUID tripId, String role, UUID memberId) {}

  Optional<Access> find(UUID tripId, UUID userId);

  /** Todos los viajes de una cuenta. */
  List<Access> of(UUID userId);

  /** Quien crea un viaje es su {@code owner}. @param memberId su ficha, o {@code null} */
  void own(UUID tripId, UUID userId, UUID memberId, Instant now);

  /**
   * Antes de borrar una ficha: vacía el vínculo, las propuestas y las invitaciones que la citan, y sube sus
   * versiones. La cuenta conserva su acceso y su rol ({@code D-115}).
   */
  void forgetMember(UUID tripId, UUID memberId, UUID changedBy, Instant now);
}
