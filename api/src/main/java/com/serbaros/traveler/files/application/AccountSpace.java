package com.serbaros.traveler.files.application;

import com.serbaros.traveler.files.application.port.FileStore;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.util.UUID;

/** El espacio de cada cuenta ({@code D-115}). Dos subidas a la vez pueden pasarse por poco: se acepta. */
public final class AccountSpace {

  private final FileStore files;
  private final long maxBytes;

  public AccountSpace(FileStore files, long maxBytes) {
    this.files = files;
    this.maxBytes = maxBytes;
  }

  /** @throws ProblemException {@code COLLECTION_LIMIT_REACHED} si no cabe */
  public void require(UUID userId, long bytes) {
    if (bytes > 0 && files.usedBy(userId) + bytes > maxBytes) {
      throw new ProblemException(ProblemCode.COLLECTION_LIMIT_REACHED);
    }
  }
}
