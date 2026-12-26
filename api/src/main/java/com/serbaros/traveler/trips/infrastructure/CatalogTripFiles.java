package com.serbaros.traveler.trips.infrastructure;

import com.serbaros.traveler.files.application.FileCatalog;
import com.serbaros.traveler.trips.application.port.TripFiles;
import com.serbaros.traveler.trips.domain.Cover;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

public class CatalogTripFiles implements TripFiles {

  private final FileCatalog files;

  public CatalogTripFiles(FileCatalog files) {
    this.files = files;
  }

  @Override
  public Map<UUID, Cover> covers(Map<UUID, UUID> fileByTrip) {
    if (fileByTrip.isEmpty()) {
      return Map.of();
    }
    return files.find(fileByTrip).entrySet().stream().collect(Collectors.toMap(Map.Entry::getKey, entry -> {
      var file = entry.getValue();
      return new Cover(file.fileId(), file.mimeType(), file.sizeBytes(), file.status());
    }));
  }

  @Override
  public void discardAll(UUID tripId, Instant now) {
    files.discardAll(tripId, now);
  }
}
