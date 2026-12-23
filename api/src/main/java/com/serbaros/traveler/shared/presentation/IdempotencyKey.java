package com.serbaros.traveler.shared.presentation;

import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.util.UUID;
import java.util.regex.Pattern;

/** Cabeceras de un alta (09, §1). */
public final class IdempotencyKey {

  public static final String HEADER = "Idempotency-Key";
  /** Con {@code true}, el alta ya estaba hecha y el cuerpo es su estado actual. */
  public static final String REPLAYED = "Idempotency-Replayed";

  private static final Pattern FORMAT = Pattern.compile("[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}");

  private IdempotencyKey() {}

  public static UUID required(String header) {
    if (header == null) {
      throw new ProblemException(ProblemCode.IDEMPOTENCY_KEY_REQUIRED);
    }
    if (!FORMAT.matcher(header).matches()) {
      throw new ProblemException(ProblemCode.REQUEST_INVALID);
    }
    return UUID.fromString(header);
  }
}
