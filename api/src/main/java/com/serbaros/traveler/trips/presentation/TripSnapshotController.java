package com.serbaros.traveler.trips.presentation;

import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.presentation.TripParts;
import jakarta.validation.constraints.Size;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Varios viajes de una vez, para el inicio (D-135). Cada parte la lee su caso de uso, que exige su capacidad. */
@RestController
@RequestMapping("/api/v1/trip-snapshots")
public class TripSnapshotController {

  private static final int MAX_TRIPS = 20;

  record TripSnapshots(List<Map<String, Object>> items) {}

  private final List<TripParts> parts;

  public TripSnapshotController(List<TripParts> parts) {
    this.parts = parts;
  }

  @GetMapping
  TripSnapshots getTripSnapshots(@AuthenticationPrincipal CurrentUser user,
      @RequestParam @Size(min = 1, max = MAX_TRIPS) List<UUID> ids) {
    return new TripSnapshots(new LinkedHashSet<>(ids).stream().map(id -> read(user, id))
        .filter(Objects::nonNull).toList());
  }

  /** {@code null} si no existe o no es suyo, también si deja de serlo mientras se lee: nunca sale a medias. */
  private Map<String, Object> read(CurrentUser user, UUID tripId) {
    Map<String, Object> snapshot = new LinkedHashMap<>();
    try {
      for (TripParts part : parts) {
        snapshot.putAll(part.read(user, tripId));
      }
      return snapshot;
    } catch (ProblemException problem) {
      if (problem.code() != ProblemCode.TRIP_NOT_FOUND) {
        throw problem;
      }
      return null;
    }
  }
}
