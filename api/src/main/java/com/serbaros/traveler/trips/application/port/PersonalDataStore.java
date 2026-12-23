package com.serbaros.traveler.trips.application.port;

import com.serbaros.traveler.trips.domain.PersonalData;
import com.serbaros.traveler.trips.domain.PersonalDataSheet;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface PersonalDataStore {

  Optional<PersonalDataSheet> find(UUID tripId, UUID memberId);

  PersonalDataSheet add(UUID tripId, UUID memberId, PersonalData data, UUID createdBy, Instant now);

  /** Sube la versión. Si ya no es la leída, {@code VERSION_CONFLICT}. */
  PersonalDataSheet save(UUID tripId, UUID memberId, PersonalDataSheet sheet, UUID changedBy, Instant now);
}
