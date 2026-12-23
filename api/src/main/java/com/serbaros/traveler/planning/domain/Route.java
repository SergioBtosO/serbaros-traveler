package com.serbaros.traveler.planning.domain;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Una de las rutas alternativas: paradas en orden. Una ciudad puede repetirse (RN-26). */
public record Route(UUID id, String name, Instant createdAt, List<Stop> stops) {

  private static final int NAME_MAX = 40;

  public Route {
    name = name.strip();
    stops = List.copyOf(stops);
  }

  Route with(List<Stop> newStops) {
    return new Route(id, name, createdAt, newStops);
  }

  /** «… (copia)», recortado: este nombre lo pone el servidor. */
  String nameForCopy() {
    String copy = name + " (copia)";
    return copy.codePointCount(0, copy.length()) <= NAME_MAX ? copy
        : copy.substring(0, copy.offsetByCodePoints(0, NAME_MAX)).strip();
  }
}
