package com.serbaros.traveler.identity.application.port;

import com.serbaros.traveler.identity.domain.AuthSession;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SessionStore {

  record NewSession(byte[] tokenHash, UUID userId, String providerSessionId, Instant createdAt,
      Instant idleExpiresAt, Instant expiresAt, Instant reauthenticatedAt) {}

  void add(NewSession session);

  Optional<AuthSession> find(byte[] tokenHash);

  /** Con bloqueo, para identificarse otra vez: la sesión no puede cambiar hasta terminar. */
  Optional<AuthSession> lock(UUID sessionId);

  /** Una sesión cuya cuenta se borró deja solo esta marca (`D-115`). */
  boolean isRevokedMark(byte[] tokenHash, Instant now);

  void touch(UUID sessionId, Instant now, Instant idleExpiresAt);

  void revoke(byte[] tokenHash, Instant now);

  void revoke(UUID sessionId, Instant now);

  void revokeAll(UUID userId, Instant now);

  /** Cierra las sesiones del aviso, si son anteriores a él. Devuelve las cuentas afectadas. */
  List<UUID> revokeByProvider(IdentityVerifier.LogoutNotice notice, Instant now);

  void purgeExpired(Instant now);
}
