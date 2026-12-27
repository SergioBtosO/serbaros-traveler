package com.serbaros.traveler.platform.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.IdempotencyKey.IDEMPOTENCY_KEY;
import static java.time.ZoneOffset.UTC;

import com.serbaros.traveler.shared.application.port.IdempotencyKeys;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Optional;
import java.util.UUID;
import org.jooq.Condition;
import org.jooq.DSLContext;

public class JooqIdempotencyKeys implements IdempotencyKeys {

  private static final Duration LIFETIME = Duration.ofHours(24);

  private final DSLContext database;

  public JooqIdempotencyKeys(DSLContext database) {
    this.database = database;
  }

  @Override
  public Optional<UUID> register(Request request, Instant now) {
    database.deleteFrom(IDEMPOTENCY_KEY)
        .where(key(request), IDEMPOTENCY_KEY.EXPIRES_AT.le(now.atOffset(UTC))).execute();
    boolean first = database.insertInto(IDEMPOTENCY_KEY)
        .set(IDEMPOTENCY_KEY.USER_ID, request.userId())
        .set(IDEMPOTENCY_KEY.KEY, request.key())
        .set(IDEMPOTENCY_KEY.OPERATION, request.operation())
        .set(IDEMPOTENCY_KEY.REQUEST_SHA256, sha256(request.content()))
        .set(IDEMPOTENCY_KEY.RESOURCE_ID, request.resourceId())
        .set(IDEMPOTENCY_KEY.EXPIRES_AT, now.plus(LIFETIME).atOffset(UTC))
        .onConflictDoNothing()
        .execute() == 1;
    if (first) {
      return Optional.empty();
    }
    return find(request, now);
  }

  @Override
  public Optional<UUID> find(Request request, Instant now) {
    return database.fetchOptional(IDEMPOTENCY_KEY, key(request), IDEMPOTENCY_KEY.EXPIRES_AT.gt(now.atOffset(UTC)))
        .map(done -> {
          if (!done.getOperation().equals(request.operation())
              || !Arrays.equals(done.getRequestSha256(), sha256(request.content()))) {
            throw new ProblemException(ProblemCode.IDEMPOTENCY_KEY_REUSED);
          }
          return done.getResourceId();
        });
  }

  private static Condition key(Request request) {
    return IDEMPOTENCY_KEY.USER_ID.eq(request.userId()).and(IDEMPOTENCY_KEY.KEY.eq(request.key()));
  }

  private static byte[] sha256(String content) {
    try {
      return MessageDigest.getInstance("SHA-256").digest(content.getBytes(StandardCharsets.UTF_8));
    } catch (NoSuchAlgorithmException impossible) {
      throw new IllegalStateException(impossible); // Toda JVM lo incluye.
    }
  }
}
