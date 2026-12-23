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
import org.jooq.DSLContext;

public class JooqIdempotencyKeys implements IdempotencyKeys {

  private static final Duration LIFETIME = Duration.ofHours(24);

  private final DSLContext database;

  public JooqIdempotencyKeys(DSLContext database) {
    this.database = database;
  }

  @Override
  public Optional<UUID> register(Request request, Instant now) {
    byte[] hash = sha256(request.content());
    var mine = IDEMPOTENCY_KEY.USER_ID.eq(request.userId()).and(IDEMPOTENCY_KEY.KEY.eq(request.key()));
    database.deleteFrom(IDEMPOTENCY_KEY).where(mine, IDEMPOTENCY_KEY.EXPIRES_AT.le(now.atOffset(UTC))).execute();
    boolean first = database.insertInto(IDEMPOTENCY_KEY)
        .set(IDEMPOTENCY_KEY.USER_ID, request.userId())
        .set(IDEMPOTENCY_KEY.KEY, request.key())
        .set(IDEMPOTENCY_KEY.OPERATION, request.operation())
        .set(IDEMPOTENCY_KEY.REQUEST_SHA256, hash)
        .set(IDEMPOTENCY_KEY.RESOURCE_ID, request.resourceId())
        .set(IDEMPOTENCY_KEY.EXPIRES_AT, now.plus(LIFETIME).atOffset(UTC))
        .onConflictDoNothing()
        .execute() == 1;
    if (first) {
      return Optional.empty();
    }
    var done = database.fetchSingle(IDEMPOTENCY_KEY, mine);
    if (!done.getOperation().equals(request.operation()) || !Arrays.equals(done.getRequestSha256(), hash)) {
      throw new ProblemException(ProblemCode.IDEMPOTENCY_KEY_REUSED);
    }
    return Optional.of(done.getResourceId());
  }

  private static byte[] sha256(String content) {
    try {
      return MessageDigest.getInstance("SHA-256").digest(content.getBytes(StandardCharsets.UTF_8));
    } catch (NoSuchAlgorithmException impossible) {
      throw new IllegalStateException(impossible); // Toda JVM lo incluye.
    }
  }
}
