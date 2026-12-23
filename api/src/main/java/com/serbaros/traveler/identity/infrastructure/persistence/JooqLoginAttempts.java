package com.serbaros.traveler.identity.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.LoginAttempt.LOGIN_ATTEMPT;
import static java.time.ZoneOffset.UTC;

import com.serbaros.traveler.identity.application.port.LoginAttempts;
import com.serbaros.traveler.identity.domain.LoginAttempt;
import java.time.Instant;
import java.util.Optional;
import org.jooq.DSLContext;

public class JooqLoginAttempts implements LoginAttempts {

  private final DSLContext database;

  public JooqLoginAttempts(DSLContext database) {
    this.database = database;
  }

  @Override
  public void add(byte[] stateHash, byte[] browserHash, LoginAttempt attempt) {
    database.insertInto(LOGIN_ATTEMPT)
        .set(LOGIN_ATTEMPT.STATE_HASH, stateHash)
        .set(LOGIN_ATTEMPT.BROWSER_HASH, browserHash)
        .set(LOGIN_ATTEMPT.PURPOSE, attempt.isReauthentication() ? "reauth" : "login")
        .set(LOGIN_ATTEMPT.REAUTH_SESSION_ID, attempt.reauthSessionId())
        .set(LOGIN_ATTEMPT.CREATED_AT, attempt.createdAt().atOffset(UTC))
        .set(LOGIN_ATTEMPT.EXPIRES_AT, attempt.expiresAt().atOffset(UTC))
        .set(LOGIN_ATTEMPT.NONCE, attempt.nonce())
        .set(LOGIN_ATTEMPT.CODE_VERIFIER, attempt.codeVerifier())
        .set(LOGIN_ATTEMPT.RETURN_TO, attempt.returnTo())
        .execute();
  }

  @Override
  public Optional<LoginAttempt> take(byte[] stateHash, byte[] browserHash) {
    return database.deleteFrom(LOGIN_ATTEMPT)
        .where(LOGIN_ATTEMPT.STATE_HASH.eq(stateHash), LOGIN_ATTEMPT.BROWSER_HASH.eq(browserHash))
        .returning()
        .fetchOptional(row -> new LoginAttempt(row.getReauthSessionId(), row.getCreatedAt().toInstant(),
            row.getExpiresAt().toInstant(), row.getNonce(), row.getCodeVerifier(), row.getReturnTo()));
  }

  /** {@code SKIP LOCKED}: dos limpiezas a la vez no se esperan ni se bloquean entre sí. */
  @Override
  public void purgeExpired(Instant now) {
    database.deleteFrom(LOGIN_ATTEMPT)
        .where(LOGIN_ATTEMPT.STATE_HASH.in(database.select(LOGIN_ATTEMPT.STATE_HASH).from(LOGIN_ATTEMPT)
            .where(LOGIN_ATTEMPT.EXPIRES_AT.le(now.atOffset(UTC)))
            .limit(1_000).forUpdate().skipLocked()))
        .execute();
  }
}
