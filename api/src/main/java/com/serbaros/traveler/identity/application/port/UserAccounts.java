package com.serbaros.traveler.identity.application.port;

import com.serbaros.traveler.identity.domain.UserAccount;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserAccounts {

  /** @param created {@code true} si es la primera vez que entra */
  record SignedIn(UUID userId, boolean created) {}

  /** Busca la cuenta por emisor y sujeto, o la crea, y le pone el correo de este acceso. */
  SignedIn signIn(String issuer, String subject, String email, Instant now);

  /** La cuenta, o su identidad en el proveedor, se está borrando (07, §6). */
  boolean isBeingDeleted(String issuer, String subject);

  Optional<UUID> findId(String issuer, String subject);

  Optional<UserAccount> find(UUID userId);

  List<UserAccount> findAll(Collection<UUID> userIds);

  /** Vacío si la versión no es la actual. */
  Optional<UserAccount> rename(UUID userId, int version, String displayName, Instant now);

  /** De la más antigua a la más reciente. */
  List<String> seenNotifications(UUID userId);

  void addSeenNotifications(UUID userId, List<String> keys, Instant now);

  /** Conserva las {@code max} más recientes. */
  void trimSeenNotifications(UUID userId, int max);
}
