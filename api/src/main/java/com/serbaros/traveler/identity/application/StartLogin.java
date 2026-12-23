package com.serbaros.traveler.identity.application;

import com.serbaros.traveler.identity.application.port.IdentityVerifier;
import com.serbaros.traveler.identity.application.port.LoginAttempts;
import com.serbaros.traveler.identity.application.port.SessionStore;
import com.serbaros.traveler.identity.domain.AuthSession;
import com.serbaros.traveler.identity.domain.LoginAttempt;
import com.serbaros.traveler.identity.domain.ReturnTo;
import com.serbaros.traveler.shared.application.Secrets;
import java.net.URI;
import java.time.Instant;
import java.time.InstantSource;
import java.util.Optional;
import java.util.UUID;

/** Primer paso del acceso: guarda el intento y dice a dónde ir (07, §2 y §6). */
public final class StartLogin {

  /** @param browserToken une el intento con este navegador; va en la cookie temporal */
  public record Started(URI providerUrl, String browserToken) {}

  private final LoginAttempts attempts;
  private final SessionStore sessions;
  private final IdentityVerifier identities;
  private final InstantSource clock;

  public StartLogin(LoginAttempts attempts, SessionStore sessions, IdentityVerifier identities,
      InstantSource clock) {
    this.attempts = attempts;
    this.sessions = sessions;
    this.identities = identities;
    this.clock = clock;
  }

  public Started login(String returnTo) {
    return start(null, returnTo);
  }

  /** Vacío si no hay una sesión vigente: no habría nada que volver a identificar. */
  public Optional<Started> reauthenticate(String sessionToken, String returnTo) {
    if (!Secrets.isWellFormed(sessionToken)) {
      return Optional.empty();
    }
    return sessions.find(Secrets.hash(sessionToken))
        .filter(session -> session.status(clock.instant()) == AuthSession.Status.ACTIVE)
        .map(session -> start(session.id(), returnTo));
  }

  private Started start(UUID reauthSessionId, String returnTo) {
    Instant now = clock.instant();
    attempts.purgeExpired(now);
    String state = Secrets.create();
    String browser = Secrets.create();
    var attempt = new LoginAttempt(reauthSessionId, now, now.plus(LoginAttempt.LIFETIME), Secrets.create(),
        Secrets.create(), ReturnTo.orDefault(returnTo));
    attempts.add(Secrets.hash(state), Secrets.hash(browser), attempt);
    return new Started(identities.authorizationUrl(new IdentityVerifier.Authorization(
        state, attempt.nonce(), attempt.codeVerifier(), attempt.isReauthentication())), browser);
  }
}
