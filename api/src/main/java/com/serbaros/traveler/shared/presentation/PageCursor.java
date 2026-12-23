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
    return position == null ? null : encodeText(position.createdAt() + " " + position.id());
  }

  /** Para listas que no van por fecha de alta. Solo ASCII. */
  public static String encodeText(String text) {
    return Base64.getUrlEncoder().withoutPadding().encodeToString(text.getBytes(StandardCharsets.US_ASCII));
  }

  /** Quien la usa comprueba lo que contiene. */
  public static String decodeText(String cursor) {
    try {
      return cursor == null ? null
          : new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.US_ASCII);
    } catch (IllegalArgumentException invalid) {
      throw new ProblemException(ProblemCode.REQUEST_INVALID);
    }
  }

  public static Page.Position decode(String cursor) {
    if (cursor == null) {
      return null;
    }
    try {
      String[] parts = decodeText(cursor).split(" ");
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
