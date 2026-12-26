package com.serbaros.traveler.shared.domain;

import java.util.UUID;

/** Un archivo que alguien va a subir, según lo declara. {@code files} comprueba después que sea verdad. */
public record FileUpload(UUID fileId, FilePurpose purpose, FileFormat mimeType, int sizeBytes) {

  /** Si ese tipo y ese tamaño valen para lo que es. */
  public boolean allowed() {
    return purpose.allows(mimeType) && sizeBytes >= 1 && sizeBytes <= purpose.maxBytes();
  }
}
