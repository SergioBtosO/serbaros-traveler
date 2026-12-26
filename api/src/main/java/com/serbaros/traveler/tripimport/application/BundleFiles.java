package com.serbaros.traveler.tripimport.application;

import com.serbaros.traveler.shared.domain.FileUpload;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Los adjuntos de un viaje entero. Son de {@code files}. */
public interface BundleFiles {

  /** Un archivo listo y dónde irá su copia: ninguna comparte el objeto del original. */
  record FileCopy(FileUpload original, String originalKey, String sha256, UUID fileId, String key) {}

  /**
   * Los que se van a subir después. Ya nacen enlazados.
   *
   * @throws com.serbaros.traveler.shared.domain.ProblemException {@code COLLECTION_LIMIT_REACHED} si no caben en
   *     el espacio de la cuenta
   */
  void expect(UUID tripId, List<FileUpload> files, UUID userId, Instant now);

  /** Los que aún no han llegado. */
  List<FileUpload> pending(UUID tripId);

  /**
   * Decide las claves de las copias y las apunta para borrarlas: si algo se corta, se limpian solas. Los adjuntos
   * que no han llegado no se copian. Falla igual que {@link #expect} si no caben.
   */
  List<FileCopy> prepare(UUID tripId, UUID userId, Instant now);

  /** Copia los objetos. Tarda: nunca con una transacción abierta. */
  void copy(List<FileCopy> copies);

  /** Si los adjuntos del viaje siguen siendo los copiados. */
  boolean areCurrent(UUID tripId, List<FileCopy> copies);

  /** Las copias ya son del viaje nuevo. */
  void store(UUID newTripId, List<FileCopy> copies, UUID userId, Instant now);
}
