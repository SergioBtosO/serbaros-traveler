package com.serbaros.traveler.files.application;

import com.serbaros.traveler.shared.domain.FilePurpose;
import java.time.Instant;
import java.util.UUID;

/** Quién cita los archivos de cada clase. Lo implementa el módulo que los enlaza. */
public interface FileReferences {

  FilePurpose purpose();

  /** Quita la referencia y el nombre del recibo, y sube la versión: ese archivo deja de existir. */
  void clear(UUID tripId, UUID fileId, Instant now);
}
