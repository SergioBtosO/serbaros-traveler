package com.serbaros.traveler.shared.presentation;

import com.serbaros.traveler.shared.domain.Page;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.nio.charset.StandardCharsets;
import java.time.DateTimeException;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;

/** Cursor opaco del contrato. No lleva PII ni concede nada: solo dice por dónde seguir. */
public final class PageCursor {

  private PageCursor() {}

  public static String encode(Page.Position position) {
    return position == null ? null : Base64.getUrlEncoder().withoutPadding().encodeToString(
        (position.createdAt() + " " + position.id()).getBytes(StandardCharsets.US_ASCII));
  }

  public static Page.Position decode(String cursor) {
    if (cursor == null) {
      return null;
    }
    try {
      String[] parts = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.US_ASCII).split(" ");
      if (parts.length == 2) {
        var position = new Page.Position(Instant.parse(parts[0]), UUID.fromString(parts[1]));
        // PostgreSQL admite menos fechas que Java: una imposible sería un error del servidor.
        if (position.createdAt().getEpochSecond() >> 40 == 0) {
          return position;
        }
      }
    } catch (IllegalArgumentException | DateTimeException invalid) {
      // Se responde abajo.
    }
    throw new ProblemException(ProblemCode.REQUEST_INVALID);
  }
}
