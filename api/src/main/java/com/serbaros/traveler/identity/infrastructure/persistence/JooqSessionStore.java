package com.serbaros.traveler.identity.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.AuthSession.AUTH_SESSION;
import static com.serbaros.travelerdb.tables.RevokedSession.REVOKED_SESSION;
import static com.serbaros.travelerdb.tables.UserAccount.USER_ACCOUNT;
import static java.time.ZoneOffset.UTC;
import static org.jooq.impl.DSL.exists;
import static org.jooq.impl.DSL.falseCondition;
import static org.jooq.impl.DSL.selectOne;

import com.serbaros.traveler.identity.application.port.IdentityVerifier.LogoutNotice;
import com.serbaros.traveler.identity.application.port.SessionStore;
import com.serbaros.traveler.identity.domain.AuthSession;
import com.serbaros.travelerdb.tables.records.AuthSessionRecord;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.jooq.Condition;
import org.jooq.DSLContext;

public class JooqSessionStore implements SessionStore {

  private final DSLContext database;

  public JooqSessionStore(DSLContext database) {
    this.database = database;
  }

  @Override
  public void add(NewSession session) {
    database.insertInto(AUTH_SESSION)
        .set(AUTH_SESSION.TOKEN_HASH, session.tokenHash())
        .set(AUTH_SESSION.USER_ID, session.userId())
        .set(AUTH_SESSION.PROVIDER_SESSION_ID, session.providerSessionId())
        .set(AUTH_SESSION.CREATED_AT, session.createdAt().atOffset(UTC))
        .set(AUTH_SESSION.LAST_SEEN_AT, session.createdAt().atOffset(UTC))
        .set(AUTH_SESSION.IDLE_EXPIRES_AT, session.idleExpiresAt().atOffset(UTC))
        .set(AUTH_SESSION.EXPIRES_AT, session.expiresAt().atOffset(UTC))
        .set(AUTH_SESSION.REAUTHENTICATED_AT, offset(session.reauthenticatedAt()))
        .execute();
  }

  @Override
  public Optional<AuthSession> find(byte[] tokenHash) {
    return database.fetchOptional(AUTH_SESSION, AUTH_SESSION.TOKEN_HASH.eq(tokenHash))
        .map(JooqSessionStore::toDomain);
  }

  @Override
  public Optional<AuthSession> lock(UUID sessionId) {
    return database.selectFrom(AUTH_SESSION).where(AUTH_SESSION.ID.eq(sessionId)).forUpdate()
        .fetchOptional(JooqSessionStore::toDomain);
  }

  @Override
  public boolean isRevokedMark(byte[] tokenHash, Instant now) {
    return database.fetchExists(REVOKED_SESSION,
        REVOKED_SESSION.TOKEN_HASH.eq(tokenHash), REVOKED_SESSION.EXPIRES_AT.gt(now.atOffset(UTC)));
  }

  @Override
  public void touch(UUID sessionId, Instant now, Instant idleExpiresAt) {
    database.update(AUTH_SESSION)
        .set(AUTH_SESSION.LAST_SEEN_AT, now.atOffset(UTC))
        .set(AUTH_SESSION.IDLE_EXPIRES_AT, idleExpiresAt.atOffset(UTC))
        .where(AUTH_SESSION.ID.eq(sessionId), AUTH_SESSION.REVOKED_AT.isNull())
        .execute();
  }

  @Override
  public void revoke(byte[] tokenHash, Instant now) {
    revoke(AUTH_SESSION.TOKEN_HASH.eq(tokenHash), now);
  }

  @Override
  public void revoke(UUID sessionId, Instant now) {
    revoke(AUTH_SESSION.ID.eq(sessionId), now);
  }

  @Override
  public void revokeAll(UUID userId, Instant now) {
    revoke(AUTH_SESSION.USER_ID.eq(userId), now);
  }

  @Override
  public List<UUID> revokeByProvider(LogoutNotice notice, Instant now) {
    Condition account = USER_ACCOUNT.ISSUER.eq(notice.issuer());
    if (notice.subject() != null) {
      account = account.and(USER_ACCOUNT.SUBJECT.eq(notice.subject()));
    }
    Condition session = AUTH_SESSION.USER_ID.eq(USER_ACCOUNT.ID);
    if (notice.sessionId() != null) {
      // Una sesión guardada sin el id del proveedor no se puede descartar: se cierra si la cuenta es esa.
      Condition unknown = notice.subject() != null
          ? AUTH_SESSION.PROVIDER_SESSION_ID.isNull() : falseCondition();
      session = session.and(AUTH_SESSION.PROVIDER_SESSION_ID.eq(notice.sessionId()).or(unknown));
    }
    // «iat» viene en segundos: sin sumar uno, no entraría una sesión creada en ese mismo segundo.
    return database.update(AUTH_SESSION)
        .set(AUTH_SESSION.REVOKED_AT, now.atOffset(UTC))
        .where(AUTH_SESSION.REVOKED_AT.isNull(),
            AUTH_SESSION.CREATED_AT.lt(notice.issuedAt().plusSeconds(1).atOffset(UTC)),
            exists(selectOne().from(USER_ACCOUNT).where(account, session)))
        .returningResult(AUTH_SESSION.USER_ID)
        .fetch(AUTH_SESSION.USER_ID).stream().distinct().toList();
  }

  @Override
  public void purgeExpired(Instant now) {
    OffsetDateTime limit = now.atOffset(UTC);
    database.deleteFrom(AUTH_SESSION)
        .where(AUTH_SESSION.ID.in(database.select(AUTH_SESSION.ID).from(AUTH_SESSION)
            .where(AUTH_SESSION.EXPIRES_AT.le(limit).or(AUTH_SESSION.IDLE_EXPIRES_AT.le(limit)))
            .limit(1_000).forUpdate().skipLocked()))
        .execute();
    database.deleteFrom(REVOKED_SESSION)
        .where(REVOKED_SESSION.TOKEN_HASH.in(database.select(REVOKED_SESSION.TOKEN_HASH).from(REVOKED_SESSION)
            .where(REVOKED_SESSION.EXPIRES_AT.le(limit))
            .limit(1_000).forUpdate().skipLocked()))
        .execute();
  }

  /** La fecha de la primera revocación no cambia. */
  private void revoke(Condition which, Instant now) {
    database.update(AUTH_SESSION)
        .set(AUTH_SESSION.REVOKED_AT, now.atOffset(UTC))
        .where(which, AUTH_SESSION.REVOKED_AT.isNull())
        .execute();
  }

  private static AuthSession toDomain(AuthSessionRecord row) {
    return new AuthSession(row.getId(), row.getUserId(), row.getLastSeenAt().toInstant(),
        row.getIdleExpiresAt().toInstant(), row.getExpiresAt().toInstant(), instant(row.getRevokedAt()),
        instant(row.getReauthenticatedAt()));
  }

  private static Instant instant(OffsetDateTime value) {
    return value == null ? null : value.toInstant();
  }

  private static OffsetDateTime offset(Instant value) {
    return value == null ? null : value.atOffset(UTC);
  }
}
