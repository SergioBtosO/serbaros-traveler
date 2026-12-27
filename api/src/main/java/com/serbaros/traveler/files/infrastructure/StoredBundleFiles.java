package com.serbaros.traveler.files.infrastructure;

import com.serbaros.traveler.files.application.AccountSpace;
import com.serbaros.traveler.files.application.ObjectKeys;
import com.serbaros.traveler.files.application.port.FileStorage;
import com.serbaros.traveler.files.application.port.FileStore;
import com.serbaros.traveler.files.application.port.FileStore.StoredFile;
import com.serbaros.traveler.shared.domain.FileUpload;
import com.serbaros.traveler.tripimport.application.BundleFiles;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorCompletionService;
import java.util.concurrent.Executors;

/** Los adjuntos de un viaje subido o duplicado. */
public class StoredBundleFiles implements BundleFiles {

  /** Si la copia no llega a usarse, la limpieza la borra. */
  private static final Duration UNCLAIMED = Duration.ofHours(24);
  /** Copias a la vez de un mismo viaje: Garage tiene 128 MB (06, §3). */
  private static final int PARALLEL = 8;

  private final FileStore files;
  private final FileStorage storage;
  private final AccountSpace space;

  public StoredBundleFiles(FileStore files, FileStorage storage, AccountSpace space) {
    this.files = files;
    this.storage = storage;
    this.space = space;
  }

  @Override
  public void expect(UUID tripId, List<FileUpload> uploads, UUID userId, Instant now) {
    space.require(userId, uploads.stream().mapToLong(FileUpload::sizeBytes).sum());
    files.addAll(tripId, uploads.stream().map(upload -> new StoredFile(upload.fileId(), upload.purpose(),
        upload.mimeType(), upload.sizeBytes(), ObjectKeys.forUpload(), false, null, true)).toList(), userId, now);
  }

  @Override
  public List<FileUpload> pending(UUID tripId) {
    return files.listLinked(tripId).stream().filter(file -> !file.ready()).map(StoredFile::upload).toList();
  }

  @Override
  public List<FileCopy> prepare(UUID tripId, UUID userId, Instant now) {
    var copies = files.listLinked(tripId).stream().filter(StoredFile::ready).map(file -> new FileCopy(file.upload(),
        file.key(), file.sha256(), UUID.randomUUID(), ObjectKeys.forCopy())).toList();
    space.require(userId, copies.stream().mapToLong(copy -> copy.original().sizeBytes()).sum());
    files.scheduleDeletion(copies.stream().map(FileCopy::key).toList(), now, now.plus(UNCLAIMED));
    return copies;
  }

  /** Con el primer fallo se dejan las que faltan. */
  @Override
  public void copy(List<FileCopy> copies) {
    if (copies.isEmpty()) {
      return;
    }
    try (var pool = Executors.newFixedThreadPool(Math.min(PARALLEL, copies.size()), Thread.ofVirtual().factory())) {
      var running = new ExecutorCompletionService<Void>(pool);
      for (FileCopy copy : copies) {
        Callable<Void> work = () -> {
          storage.copy(copy.originalKey(), copy.key());
          return null;
        };
        running.submit(work);
      }
      try {
        for (int done = 0; done < copies.size(); done++) {
          running.take().get();
        }
      } catch (ExecutionException failure) {
        pool.shutdownNow();
        throw failure.getCause() instanceof RuntimeException known ? known : new IllegalStateException(failure);
      } catch (InterruptedException interrupted) {
        pool.shutdownNow();
        Thread.currentThread().interrupt();
        throw new IllegalStateException(interrupted);
      }
    }
  }

  @Override
  public boolean areCurrent(UUID tripId, List<FileCopy> copies) {
    return files.listLinked(tripId).stream().filter(StoredFile::ready).map(StoredFile::key).toList()
        .equals(copies.stream().map(FileCopy::originalKey).toList());
  }

  @Override
  public void store(UUID newTripId, List<FileCopy> copies, UUID userId, Instant now) {
    files.keep(copies.stream().map(FileCopy::key).toList());
    files.addAll(newTripId, copies.stream().map(copy -> new StoredFile(copy.fileId(), copy.original().purpose(),
        copy.original().mimeType(), copy.original().sizeBytes(), copy.key(), true, copy.sha256(), true)).toList(),
        userId, now);
  }
}
