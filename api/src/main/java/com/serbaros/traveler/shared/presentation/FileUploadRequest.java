package com.serbaros.traveler.shared.presentation;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.serbaros.traveler.shared.domain.FileFormat;
import com.serbaros.traveler.shared.domain.FilePurpose;
import com.serbaros.traveler.shared.domain.FileUpload;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

/** {@code RequestUploadRequest}: qué tipos y tamaños valen depende de {@code purpose}. */
public record FileUploadRequest(@JsonProperty(required = true) @NotNull UUID fileId,
    @JsonProperty(required = true) @NotNull FilePurpose purpose,
    @JsonProperty(required = true) @NotNull FileFormat mimeType, @JsonProperty(required = true) int sizeBytes) {

  @AssertTrue(message = "INVALID_VALUE")
  boolean isAllowed() {
    return purpose == null || mimeType == null || toDomain().allowed();
  }

  public FileUpload toDomain() {
    return new FileUpload(fileId, purpose, mimeType, sizeBytes);
  }
}
