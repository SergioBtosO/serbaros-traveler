package com.serbaros.traveler.files.presentation;

import com.serbaros.traveler.files.application.Uploads;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.domain.FileFormat;
import com.serbaros.traveler.shared.domain.FileRef;
import com.serbaros.traveler.shared.presentation.FileUploadRequest;
import jakarta.validation.Valid;
import java.net.URI;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Los archivos van y vienen directamente del almacén: aquí solo se dan las direcciones. */
@RestController
@RequestMapping("/api/v1/trips/{tripId}")
public class FileController {

  /** @param headers las que hay que enviar tal cual: van en la firma */
  record PresignedUpload(UUID fileId, String method, URI url, Map<String, String> headers, Instant expiresAt) {}

  record PresignedDownload(URI url, FileFormat mimeType, Instant expiresAt) {}

  private final Uploads uploads;

  public FileController(Uploads uploads) {
    this.uploads = uploads;
  }

  @PostMapping("/uploads")
  @ResponseStatus(HttpStatus.CREATED)
  PresignedUpload requestUpload(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @Valid @RequestBody FileUploadRequest request) {
    var link = uploads.request(user, tripId, request.toDomain());
    return new PresignedUpload(link.fileId(), "PUT", link.url(),
        Map.of(HttpHeaders.CONTENT_TYPE, link.format().toString()), link.expiresAt());
  }

  @PostMapping("/files/{fileId}/verify")
  FileRef verifyUpload(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID fileId) {
    return uploads.verify(user, tripId, fileId);
  }

  @GetMapping("/files/{fileId}/download-url")
  PresignedDownload getFileDownloadUrl(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID fileId) {
    var link = uploads.download(user, tripId, fileId);
    return new PresignedDownload(link.url(), link.format(), link.expiresAt());
  }
}
