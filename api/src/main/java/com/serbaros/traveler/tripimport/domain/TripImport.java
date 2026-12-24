package com.serbaros.traveler.tripimport.domain;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Una subida guardada. Sin adjuntos termina al momento; los trae {@code TV2-016}. */
public record TripImport(UUID tripId, List<ImportNotice> notices, Instant createdAt) {

  public TripImport {
    notices = List.copyOf(notices);
  }
}
