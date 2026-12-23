package com.serbaros.traveler.identity.application;

import com.serbaros.traveler.identity.application.port.IdentityVerifier.VerifiedIdentity;
import com.serbaros.traveler.identity.application.port.IdentityVerifier;
import com.serbaros.traveler.identity.application.port.LoginAttempts;
import com.serbaros.traveler.identity.application.port.SecurityEvents;
import com.serbaros.traveler.identity.application.port.SessionStore;
import com.serbaros.traveler.identity.application.port.UserAccounts;
import com.serbaros.traveler.identity.domain.AuthSession;
import com.serbaros.traveler.identity.domain.LoginAttempt;
import com.serbaros.traveler.identity.domain.ReturnTo;
import com.serbaros.traveler.shared.application.Secrets;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import java.time.Instant;
import java.time.InstantSource;
import java.util.Optional;
import java.util.UUID;

/**
 * Vuelta del proveedor. Si todo se cumple, crea siempre una sesión nueva; si algo falla, no crea ni
 * cambia ninguna (07, §2 y §6).
 */
public final class CompleteLogin {

  /** Los valores de {@code authError} del contrato. */
  public enum Failure { LOGIN_FAILED, LOGIN_EXPIRED, REAUTH_FAILED, PROVIDER_UNAVAILABLE }

  public sealed interface Result {

    String returnTo();

    record SignedIn(String returnTo, String sessionToken) implements Result {}

    record Failed(String returnTo, Failure failure) implements Result {}
  }

  private final LoginAttempts attempts;
  private final SessionStore sessions;
  private final UserAccounts accounts;
  private final IdentityVerifier identities;
  private final SecurityEvents events;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public CompleteLogin(LoginAttempts attempts, SessionStore sessions, UserAccounts accounts,
      IdentityVerifier identities, SecurityEvents events, TransactionRunner transactions, InstantSource clock) {
    this.attempts = attempts;
    this.sessions = sessions;
    this.accounts = accounts;
    this.identities = identities;
    this.events = events;
    this.transactions = transactions;
    this.clock = clock;
  }

  /** @param code {@code null} si el proveedor devolvió un error o la persona canceló */
  public Result complete(String state, String browserToken, String code) {
    // Otro navegador, un estado repetido y uno ya purgado no se distinguen.
    LoginAttempt attempt = Secrets.isWellFormed(state) && Secrets.isWellFormed(browserToken)
        ? attempts.take(Secrets.hash(state), Secrets.hash(browserToken)).orElse(null) : null;
    if (attempt == null) {
      return new Result.Failed(ReturnTo.MY_TRIPS, Failure.LOGIN_EXPIRED);
    }
    Failure rejected = attempt.isReauthentication() ? Failure.REAUTH_FAILED : Failure.LOGIN_FAILED;
    if (attempt.isExpired(clock.instant())) {
      return new Result.Failed(attempt.returnTo(),
          attempt.isReauthentication() ? Failure.REAUTH_FAILED : Failure.LOGIN_EXPIRED);
    }
    if (code == null) {
      return new Result.Failed(attempt.returnTo(), rejected);
    }

    VerifiedIdentity identity;
    try {
      identity = identities.verify(code, attempt.nonce(), attempt.codeVerifier());
    } catch (IdentityVerifier.RejectedException rejection) {
      return new Result.Failed(attempt.returnTo(), rejected);
    } catch (IdentityVerifier.UnavailableException outage) {
      return new Result.Failed(attempt.returnTo(), Failure.PROVIDER_UNAVAILABLE);
    }

    Instant now = clock.instant();
    String token = Secrets.create();
    boolean done = transactions.inTransaction(() -> attempt.isReauthentication()
        ? reauthenticate(attempt, identity, token, now) : signIn(identity, token, now));
    if (!done) {
      return new Result.Failed(attempt.returnTo(), rejected);
    }
    sessions.purgeExpired(now);
    return new Result.SignedIn(attempt.returnTo(), token);
  }

  private boolean signIn(VerifiedIdentity identity, String token, Instant now) {
    if (accounts.isBeingDeleted(identity.issuer(), identity.subject())) {
      return false;
    }
    UserAccounts.SignedIn account = signInAccount(identity, now);
    if (account.created()) {
      events.accountCreated(account.userId());
    }
    addSession(identity, account.userId(), token, now, null);
    return true;
  }

  private boolean reauthenticate(LoginAttempt attempt, VerifiedIdentity identity, String token, Instant now) {
    Optional<UUID> account = accounts.findId(identity.issuer(), identity.subject());
    AuthSession previous = sessions.lock(attempt.reauthSessionId()).orElse(null);
    if (previous == null || previous.status(now) != AuthSession.Status.ACTIVE
        || !account.equals(Optional.of(previous.userId()))
        || !attempt.provesReauthentication(identity.authTime())
        || accounts.isBeingDeleted(identity.issuer(), identity.subject())) {
      return false;
    }
    signInAccount(identity, now);
    sessions.revoke(previous.id(), now);
    addSession(identity, previous.userId(), token, now, now);
    return true;
  }

  private UserAccounts.SignedIn signInAccount(VerifiedIdentity identity, Instant now) {
    return accounts.signIn(identity.issuer(), identity.subject(), identity.email(), now);
  }

  private void addSession(VerifiedIdentity identity, UUID userId, String token, Instant now,
      Instant reauthenticatedAt) {
    sessions.add(new SessionStore.NewSession(Secrets.hash(token), userId, identity.sessionId(), now,
        now.plus(AuthSession.MAX_IDLE), now.plus(AuthSession.MAX_AGE), reauthenticatedAt));
  }
}
