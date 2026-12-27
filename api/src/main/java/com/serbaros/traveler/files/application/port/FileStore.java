package com.serbaros.traveler.files.application.port;

import com.serbaros.traveler.shared.domain.FileFormat;
import com.serbaros.traveler.shared.domain.FilePurpose;
import com.serbaros.traveler.shared.domain.FileRef;
import com.serbaros.traveler.shared.domain.FileUpload;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Las fichas de los archivos y la cola de objetos por borrar. */
public interface FileStore {

  /**
   * @param key la del objeto: mientras no está listo, la temporal, que es la única que se firma para escribir
   * @param sha256 en base64, o {@code null} si no está listo
   * @param linked lo cita una entidad
   */
  record StoredFile(UUID id, FilePurpose purpose, FileFormat format, int sizeBytes, String key, boolean ready,
      String sha256, boolean linked) {

    public FileRef ref() {
      return new FileRef(id, format.toString(), sizeBytes, ready ? "ready" : "pending");
    }

    public FileUpload upload() {
      return new FileUpload(id, purpose, format, sizeBytes);
    }
  }

  /** Dónde está una ficha que ya no hace falta. */
  record Unused(UUID trip, UUID file) {}

  Optional<StoredFile> find(UUID tripId, UUID fileId);

  /** Los que cita alguna entidad, por id. */
  List<StoredFile> listLinked(UUID tripId);

  /** Bytes que ha subido una cuenta, o que ha dicho que va a subir. */
  long usedBy(UUID userId);

  void addAll(UUID tripId, List<StoredFile> files, UUID uploadedBy, Instant now);

  /** Pasa a listo, con la clave de la copia verificada. */
  void verified(UUID tripId, UUID fileId, String key, String sha256, Instant now);

  /** Borra la ficha y apunta su objeto para borrarlo. */
  void remove(UUID tripId, UUID fileId, Instant now, Instant deleteAfter);

  /**
   * Las que se pueden borrar: sin verificar o sin enlazar desde {@code before}, y las de una subida única, que
   * ya nacen enlazadas, sin verificar desde {@code importedBefore}.
   */
  List<Unused> listUnused(Instant before, Instant importedBefore, int max);

  boolean isUnused(Unused file, Instant before, Instant importedBefore);

  /** Apunta objetos para borrarlos. Los que se van a crear, antes de crearlos: así no se pierde ninguno. */
  void scheduleDeletion(Collection<String> keys, Instant now, Instant deleteAfter);

  /**
   * Estos objetos ya son de alguien.
   *
   * @throws IllegalStateException si alguno ya no estaba apuntado: pudo borrarse
   */
  void keep(Collection<String> keys);

  List<String> listDeletions(Instant now, int max);

  void deleted(String key);

  /** No se pudo borrar: se reintenta cada vez más tarde. */
  void postponeDeletion(String key, Instant now);
}
