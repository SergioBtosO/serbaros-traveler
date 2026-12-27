package com.serbaros.traveler.tripimport.presentation;

import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.domain.FileUpload;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.presentation.IdempotencyKey;
import com.serbaros.traveler.shared.presentation.ReplyHeaders;
import com.serbaros.traveler.tripimport.application.TripImports;
import com.serbaros.traveler.tripimport.domain.ImportNotice;
import com.serbaros.traveler.tripimport.domain.TripImport;
import com.serbaros.traveler.tripimport.presentation.ImportRequests.ImportTripRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Subida de viajes del dispositivo. Los adjuntos van después, uno a uno, con {@code requestUpload}. */
@RestController
@RequestMapping("/api/v1/trip-imports")
public class TripImportController {

  private static final Logger LOG = LoggerFactory.getLogger(TripImportController.class);

  record TripImportResponse(UUID tripId, String status, boolean alreadyInAccount, List<FileUpload> pendingFiles,
      List<ImportNotice> notices, Instant createdAt) {}

  private final TripImports imports;

  public TripImportController(TripImports imports) {
    this.imports = imports;
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  TripImportResponse importTrip(@AuthenticationPrincipal CurrentUser user,
      @RequestHeader(name = IdempotencyKey.HEADER, required = false) String key,
      @RequestHeader(name = ContentDigest.HEADER, required = false) String digest,
      @Valid @RequestBody ImportTripRequest request, HttpServletResponse response) {
    var result = store(user, IdempotencyKey.required(key), ContentDigest.required(digest), request);
    ReplyHeaders.set(response, 0, result.replayed());
    return body(result.tripImport(), result.alreadyInAccount());
  }

  @GetMapping("/{tripId}")
  TripImportResponse getTripImport(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId) {
    return body(imports.get(user, tripId), false);
  }

  /** Si algo que no cuadra se escapa a la comprobación, lo para la base de datos: sigue siendo un {@code 422}. */
  private TripImports.Result store(CurrentUser user, UUID key, String digest, ImportTripRequest request) {
    try {
      return imports.store(user, key, digest, request.bundle().toBundle(), request.balances());
    } catch (DataIntegrityViolationException violation) {
      LOG.warn("Paquete incoherente que no detectó BundleCheck", violation);
      throw new ProblemException(ProblemCode.IMPORT_BUNDLE_INCONSISTENT);
    }
  }

  private static TripImportResponse body(TripImport done, boolean alreadyInAccount) {
    return new TripImportResponse(done.tripId(), done.completed() ? "completed" : "awaiting_files", alreadyInAccount,
        done.pendingFiles(), done.notices(), done.createdAt());
  }
}
