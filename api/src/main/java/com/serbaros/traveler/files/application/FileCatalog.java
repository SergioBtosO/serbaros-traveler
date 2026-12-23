package com.serbaros.traveler.files.application;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/** Los archivos de un viaje, para otros módulos. No comprueba permisos ni habla con S3. */
public interface FileCatalog {

  /** @param status {@code pending} o {@code ready} */
  record StoredFile(UUID id, String mimeType, int sizeBytes, String status) {}

  /** Un archivo de cada viaje. Falta el que no exista. */
  Map<UUID, StoredFile> find(Map<UUID, UUID> fileByTrip);

  /** Antes de borrar un viaje: sus objetos se borran del almacenamiento 7 días después (04, §4). */
  void discardAll(UUID tripId, Instant now);
}
