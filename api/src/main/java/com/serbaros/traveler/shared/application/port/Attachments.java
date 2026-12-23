package com.serbaros.traveler.shared.application.port;

import com.serbaros.traveler.shared.domain.FileRef;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Los recibos y fotos que cita un viaje. Los archivos son de {@code files}. */
public interface Attachments {

  /** Falta el que no exista, y admite {@code get(null)}: muchos no tienen adjunto. */
  Map<UUID, FileRef> find(UUID tripId, Set<UUID> fileIds);

  /** Ya no lo cita nadie: se borra del almacenamiento 7 días después (04, §4). */
  void discard(UUID tripId, UUID fileId, Instant now);
}
