package com.serbaros.traveler.shared.application.port;

import com.serbaros.traveler.shared.domain.FilePurpose;
import com.serbaros.traveler.shared.domain.FileRef;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Los recibos y fotos que cita un viaje. Los archivos son de {@code files}. */
public interface Attachments {

  /** Falta el que no exista, y admite {@code get(null)}: muchos no tienen adjunto. */
  Map<UUID, FileRef> find(UUID tripId, Set<UUID> fileIds);

  /**
   * Un archivo sirve para un solo enlace, el de su {@code purpose}: {@code REFERENCE_INVALID} si no existe,
   * {@code FILE_NOT_ALLOWED} si es para otra cosa o ya está enlazado y {@code FILE_NOT_READY} si no se ha
   * comprobado. Repetir el mismo enlace no es un error, pero eso lo mira antes quien llama.
   */
  void link(UUID tripId, UUID fileId, FilePurpose purpose);

  /** Ya no lo cita nadie: se borra del almacenamiento 7 días después (04, §4). */
  void discard(UUID tripId, UUID fileId, Instant now);
}
