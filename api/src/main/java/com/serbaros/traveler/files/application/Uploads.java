package com.serbaros.traveler.files.application;

import com.serbaros.traveler.files.application.port.FileStorage;
import com.serbaros.traveler.files.application.port.FileStore;
import com.serbaros.traveler.files.application.port.FileStore.StoredFile;
import com.serbaros.traveler.files.domain.FileContent;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.FileFormat;
import com.serbaros.traveler.shared.domain.FileRef;
import com.serbaros.traveler.shared.domain.FileUpload;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.time.InstantSource;
import java.util.List;
import java.util.UUID;

/**
 * Subir, comprobar y leer archivos (05, §3). El navegador escribe directamente en el almacén, así que la API no se
 * fía de lo que hay allí: lo copia a otra clave, que nunca ha dado a nadie, y comprueba esa copia.
 */
public final class Uploads {

  /** Una dirección temporal. No se guarda ni se registra. */
  public record Link(UUID fileId, URI url, FileFormat format, Instant expiresAt) {

    @Override
    public String toString() {
      return "Link[" + fileId + "]";
    }
  }

  private static final Duration UPLOAD = Duration.ofMinutes(5);
  private static final Duration DOWNLOAD = Duration.ofSeconds(60);
  /** Cuando ya no vale ninguna dirección de subida. Antes, alguien podría volver a crear el objeto borrado. */
  private static final Duration UPLOAD_OVER = Duration.ofMinutes(10);
  /** Si el proceso se corta, la limpieza borra la copia. */
  private static final Duration UNCLAIMED = Duration.ofHours(24);

  private final FileStore files;
  private final FileStorage storage;
  private final List<FileReferences> references;
  private final AccountSpace space;
  private final TripAccess access;
  private final TripLock lock;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public Uploads(FileStore files, FileStorage storage, List<FileReferences> references, AccountSpace space,
      TripAccess access, TripLock lock, TransactionRunner transactions, InstantSource clock) {
    this.files = files;
    this.storage = storage;
    this.references = List.copyOf(references);
    this.space = space;
    this.access = access;
    this.lock = lock;
    this.transactions = transactions;
    this.clock = clock;
  }

  /** Repetirla renueva la dirección, también en los adjuntos de una subida única. */
  public Link request(CurrentUser user, UUID tripId, FileUpload upload) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.TRIP_READ);
      access.require(user, tripId, upload.purpose().capability());
      Instant now = clock.instant();
      var existing = files.find(tripId, upload.fileId());
      if (existing.isPresent() && (existing.get().ready() || !existing.get().upload().equals(upload))) {
        throw new ProblemException(ProblemCode.ID_ALREADY_EXISTS);
      }
      StoredFile file = existing.orElseGet(() -> {
        space.require(user.userId(), upload.sizeBytes());
        var added = new StoredFile(upload.fileId(), upload.purpose(), upload.mimeType(), upload.sizeBytes(),
            ObjectKeys.forUpload(), false, null, false);
        files.addAll(tripId, List.of(added), user.userId(), now);
        return added;
      });
      return new Link(file.id(), storage.uploadUrl(file.key(), file.format().toString(), file.sizeBytes(), UPLOAD),
          file.format(), now.plus(UPLOAD));
    });
  }

  /**
   * Comprueba lo que ha llegado. Mientras habla con el almacén no hay ninguna transacción abierta, así que al
   * terminar vuelve a mirar que nadie se haya adelantado.
   */
  public FileRef verify(CurrentUser user, UUID tripId, UUID fileId) {
    StoredFile file = transactions.inTransaction(() -> open(user, tripId, fileId));
    if (file.ready()) {
      return file.ref();
    }
    long received = storage.size(file.key()).orElseThrow(() -> new ProblemException(ProblemCode.FILE_NOT_READY));
    // Una clave nueva en cada intento: dos a la vez no se pisan la copia.
    String key = ObjectKeys.forCopy();
    FileContent content = null;
    if (received == file.sizeBytes()) {
      transactions.inTransaction(() -> {
        Instant now = clock.instant();
        files.scheduleDeletion(List.of(key), now, now.plus(UNCLAIMED));
        return null;
      });
      storage.copy(file.key(), key);
      content = storage.read(key, stream -> FileContent.read(stream, file.sizeBytes()));
    }
    FileContent verified = content != null && content.matches(file.format(), file.sizeBytes()) ? content : null;
    FileRef ref = transactions.inTransaction(() -> finish(user, tripId, file, key, verified));
    if (ref == null) {
      throw new ProblemException(ProblemCode.FILE_NOT_ALLOWED);
    }
    return ref;
  }

  /**
   * @param verified {@code null} si no vale
   * @return {@code null} si se ha rechazado: hay que confirmar la transacción antes de decirlo
   */
  private FileRef finish(CurrentUser user, UUID tripId, StoredFile file, String key, FileContent verified) {
    lock.lock(tripId);
    StoredFile current = open(user, tripId, file.id());
    if (current.ready()) {
      return current.ref();
    }
    if (!current.key().equals(file.key())) { // Se borró y se volvió a pedir con el mismo id.
      throw new ProblemException(ProblemCode.FILE_NOT_READY);
    }
    Instant now = clock.instant();
    if (verified == null) {
      if (current.linked()) {
        clear(references, tripId, current, now);
      }
      files.remove(tripId, file.id(), now, now.plus(UPLOAD_OVER));
      return null;
    }
    files.keep(List.of(key));
    files.verified(tripId, file.id(), key, verified.sha256(), now);
    files.scheduleDeletion(List.of(file.key()), now, now.plus(UPLOAD_OVER));
    return files.find(tripId, file.id()).orElseThrow().ref();
  }

  static void clear(List<FileReferences> references, UUID tripId, StoredFile file, Instant now) {
    references.stream().filter(owner -> owner.purpose() == file.purpose())
        .forEach(owner -> owner.clear(tripId, file.id(), now));
  }

  public Link download(CurrentUser user, UUID tripId, UUID fileId) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      StoredFile file = find(tripId, fileId);
      if (!file.ready()) {
        throw new ProblemException(ProblemCode.FILE_NOT_READY);
      }
      return new Link(fileId, storage.downloadUrl(file.key(), file.format().toString(),
          file.format() == FileFormat.PDF, DOWNLOAD), file.format(), clock.instant().plus(DOWNLOAD));
    });
  }

  /** Lo comprueba quien puede subirlo. */
  private StoredFile open(CurrentUser user, UUID tripId, UUID fileId) {
    access.require(user, tripId, Capability.TRIP_READ);
    StoredFile file = find(tripId, fileId);
    access.require(user, tripId, file.purpose().capability());
    return file;
  }

  private StoredFile find(UUID tripId, UUID fileId) {
    return files.find(tripId, fileId).orElseThrow(() -> new ProblemException(ProblemCode.RESOURCE_NOT_FOUND));
  }
}
