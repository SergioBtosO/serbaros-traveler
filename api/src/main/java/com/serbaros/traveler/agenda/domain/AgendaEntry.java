package com.serbaros.traveler.agenda.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Locale;
import java.util.UUID;

/**
 * Una entrada escrita a mano.
 *
 * @param version 0 si aún no se ha guardado
 * @param createdAt da el orden de la lista
 */
public record AgendaEntry(UUID id, int version, Details details, Instant createdAt) {

  public static final int MAX_PER_TRIP = 2000;

  public enum Type {
    ACTIVITY, FOOD, LODGING, TRANSPORT, NOTE;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  /** @param time hora del lugar, o {@code null} */
  public record Details(LocalDate date, LocalTime time, Type type, String title, String location, String notes) {

    public Details {
      title = title.strip().replaceAll("\\s+", " ");
      location = location.strip().replaceAll("\\s+", " ");
      notes = notes.strip();
    }
  }

  public AgendaEntry with(Details changed) {
    return new AgendaEntry(id, version, changed, createdAt);
  }
}
