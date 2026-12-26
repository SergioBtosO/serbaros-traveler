package com.serbaros.traveler.files.application;

import com.serbaros.traveler.shared.domain.FileRef;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/** Los archivos de un viaje, para otros módulos. No comprueba permisos ni habla con S3. */
public interface FileCatalog {

  /** Un archivo de cada viaje. Falta el que no exista. */
  Map<UUID, FileRef> find(Map<UUID, UUID> fileByTrip);

  /** Antes de borrar un viaje: sus objetos se borran del almacenamiento 7 días después (04, §4). */
  void discardAll(UUID tripId, Instant now);
}
