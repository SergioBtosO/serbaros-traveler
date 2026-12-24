package com.serbaros.traveler.agenda.application.port;

import com.serbaros.traveler.agenda.domain.AgendaEntry;
import com.serbaros.traveler.agenda.domain.Experience;
import com.serbaros.traveler.agenda.domain.ItemKey;
import com.serbaros.traveler.shared.domain.Page;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public interface AgendaStore {

  Optional<AgendaEntry> findEntry(UUID tripId, UUID id);

  /** Por orden de alta. */
  List<AgendaEntry> listEntries(UUID tripId, Page.Position after, int max);

  int countEntries(UUID tripId);

  AgendaEntry addEntry(UUID tripId, AgendaEntry entry, UUID createdBy);

  void addEntries(UUID tripId, List<AgendaEntry> entries, UUID createdBy, Instant now);

  /** Sube la versión. Si ya no es la leída, {@code VERSION_CONFLICT}. */
  AgendaEntry saveEntry(UUID tripId, AgendaEntry entry, UUID changedBy, Instant now);

  void deleteEntry(UUID tripId, UUID id);

  Optional<Experience> findExperience(UUID tripId, ItemKey key);

  /** Por clave. @param after {@code null} desde el principio */
  List<Experience> listExperiences(UUID tripId, ItemKey after, int max);

  int countExperiences(UUID tripId);

  /** Sube la versión, o la crea. Si ya no es la leída, {@code VERSION_CONFLICT}. */
  Experience saveExperience(UUID tripId, Experience experience, UUID changedBy, Instant now);

  /** @param createdAt cada una, con su fecha de alta */
  void addExperiences(UUID tripId, Map<Experience, Instant> createdAt, UUID createdBy, Instant now);

  void deleteExperience(UUID tripId, ItemKey key);
}
