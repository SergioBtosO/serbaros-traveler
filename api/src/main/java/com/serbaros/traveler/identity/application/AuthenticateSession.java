package com.serbaros.traveler.identity.application;

import com.serbaros.traveler.identity.application.port.SessionStore;
import com.serbaros.traveler.identity.domain.AuthSession;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.Secrets;
import java.time.Instant;
import java.time.InstantSource;

/** Convierte el valor de la cookie en una cuenta, en cada petición. */
public final class AuthenticateSession {

  /** @param user solo si {@code status} es {@code ACTIVE} */
  public record Result(AuthSession.Status status, CurrentUser user) {}

  private static final Result EXPIRED = new Result(AuthSession.Status.EXPIRED, null);
  private static final Result REVOKED = new Result(AuthSession.Status.REVOKED, null);

  private final SessionStore sessions;
  private final InstantSource clock;

  public AuthenticateSession(SessionStore sessions, InstantSource clock) {
    this.sessions = sessions;
    this.clock = clock;
  }

  /** Una sesión desconocida se trata como caducada: el cliente bloquea su copia, no la borra (07, §4). */
  public Result authenticate(String sessionToken) {
    if (!Secrets.isWellFormed(sessionToken)) {
      return EXPIRED;
    }
    Instant now = clock.instant();
    byte[] hash = Secrets.hash(sessionToken);
    AuthSession session = sessions.find(hash).orElse(null);
    if (session == null) {
      return sessions.isRevokedMark(hash, now) ? REVOKED : EXPIRED;
    }
    return switch (session.status(now)) {
      case REVOKED -> REVOKED;
      case EXPIRED -> EXPIRED;
      case ACTIVE -> {
        if (session.needsTouch(now)) {
          sessions.touch(session.id(), now, session.nextIdleExpiry(now));
        }
        yield new Result(AuthSession.Status.ACTIVE,
            new CurrentUser(session.userId(), session.id(), session.reauthenticatedAt()));
      }
    };
  }
}
