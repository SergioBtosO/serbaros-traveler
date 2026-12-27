package com.serbaros.traveler.files.application;

import com.serbaros.traveler.files.application.port.FileStorage;
import com.serbaros.traveler.files.application.port.FileStore;
import com.serbaros.traveler.files.application.port.FileStore.Unused;
import com.serbaros.traveler.files.application.port.MissingFiles;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.time.Duration;
import java.time.Instant;
import java.time.InstantSource;
import java.util.List;

/** Borra lo que nadie usa (04, §4). Se puede repetir, cortar a medias o ejecutar dos veces a la vez. */
public final class FileCleanup {

  /** @param failed el almacén no ha respondido: lo que queda se reintenta */
  public record Summary(int files, int objects, boolean failed) {}

  private static final Duration UNUSED = Duration.ofHours(24);
  private static final Duration IMPORTED = Duration.ofDays(7);
  private static final Duration GRACE = Duration.ofDays(7);
  private static final int BATCH = 500;

  private final FileStore files;
  private final FileStorage storage;
  private final List<FileReferences> references;
  private final MissingFiles missing;
  private final TripLock lock;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public FileCleanup(FileStore files, FileStorage storage, List<FileReferences> references, MissingFiles missing,
      TripLock lock, TransactionRunner transactions, InstantSource clock) {
    this.files = files;
    this.storage = storage;
    this.references = List.copyOf(references);
    this.missing = missing;
    this.lock = lock;
    this.transactions = transactions;
    this.clock = clock;
  }

  public Summary run() {
    Instant now = clock.instant();
    int removed = 0;
    for (Unused file : transactions.inTransaction(
        () -> files.listUnused(now.minus(UNUSED), now.minus(IMPORTED), BATCH))) {
      removed += transactions.inTransaction(() -> remove(file, now)) ? 1 : 0;
    }
    int deleted = 0;
    for (String key : transactions.inTransaction(() -> files.listDeletions(now, BATCH))) {
      try {
        storage.delete(key);
      } catch (ProblemException unavailable) {
        transactions.inTransaction(() -> {
          files.postponeDeletion(key, now);
          return null;
        });
        return new Summary(removed, deleted, true); // Con los demás pasaría lo mismo.
      }
      transactions.inTransaction(() -> {
        files.deleted(key);
        return null;
      });
      deleted++;
    }
    return new Summary(removed, deleted, false);
  }

  /** El viaje se bloquea antes que el archivo, como al enlazarlo. Mientras tanto pudo dejar de sobrar. */
  private boolean remove(Unused unused, Instant now) {
    lock.lock(unused.trip());
    if (!files.isUnused(unused, now.minus(UNUSED), now.minus(IMPORTED))) {
      return false;
    }
    var file = files.find(unused.trip(), unused.file()).orElseThrow();
    if (file.linked()) {
      Uploads.clear(references, unused.trip(), file, now);
      missing.notReceived(unused.trip());
    }
    files.remove(unused.trip(), unused.file(), now, now.plus(GRACE));
    return true;
  }
}
