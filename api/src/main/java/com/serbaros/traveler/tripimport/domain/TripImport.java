package com.serbaros.traveler.tripimport.domain;

import com.serbaros.traveler.shared.domain.FileUpload;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Una subida guardada. Termina cuando no queda ningún adjunto por llegar. */
public record TripImport(UUID tripId, List<FileUpload> pendingFiles, List<ImportNotice> notices, Instant createdAt) {

  public TripImport {
    pendingFiles = List.copyOf(pendingFiles);
    notices = List.copyOf(notices);
  }

  public TripImport waitingFor(List<FileUpload> files) {
    return new TripImport(tripId, files, notices, createdAt);
  }

  public boolean completed() {
    return pendingFiles.isEmpty();
  }
}
