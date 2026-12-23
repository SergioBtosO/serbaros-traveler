package com.serbaros.traveler.shared.presentation;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;

/** Cabeceras de la respuesta de un agregado. */
public final class ReplyHeaders {

  private ReplyHeaders() {}

  /** @param version 0 si aún no se ha guardado: entonces no hay {@code ETag} */
  public static void set(HttpServletResponse response, int version, boolean replayed) {
    if (version > 0) {
      response.setHeader(HttpHeaders.ETAG, EntityVersion.etag(version));
    }
    if (replayed) {
      response.setHeader(IdempotencyKey.REPLAYED, "true");
    }
  }
}
