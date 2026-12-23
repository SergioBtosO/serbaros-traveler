package com.serbaros.traveler.identity.presentation;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.serbaros.traveler.identity.application.Profile;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.Text;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.hibernate.validator.constraints.UniqueElements;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/me")
public class MeController {

  public record Me(UUID id, int version, String displayName, String email, List<String> seenNotificationKeys,
      Instant reauthenticatedUntil) {}

  public record UpdateMeRequest(
      @JsonProperty(required = true) @NotNull @Text(max = 60) String displayName) {}

  public record SeenNotificationsRequest(@JsonProperty(required = true) @NotNull @Size(min = 1, max = 200)
      @UniqueElements List<@NotEmpty @Text(max = 200, blank = true) String> keys) {}

  private final Profile profile;

  public MeController(Profile profile) {
    this.profile = profile;
  }

  @GetMapping
  public Me get(@AuthenticationPrincipal CurrentUser user, HttpServletResponse response) {
    return me(profile.get(user), response);
  }

  @PatchMapping
  public Me rename(@AuthenticationPrincipal CurrentUser user,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody UpdateMeRequest request, HttpServletResponse response) {
    return me(profile.rename(user, EntityVersion.required(ifMatch), request.displayName()), response);
  }

  @PostMapping("/seen-notifications")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void markSeen(@AuthenticationPrincipal CurrentUser user,
      @Valid @RequestBody SeenNotificationsRequest request) {
    profile.markSeen(user, request.keys());
  }

  /** El {@code ETag} va directo en la respuesta: con {@code ResponseEntity}, Spring contestaría {@code 304}. */
  private static Me me(Profile.View view, HttpServletResponse response) {
    var account = view.account();
    response.setHeader(HttpHeaders.ETAG, EntityVersion.etag(account.version()));
    return new Me(account.id(), account.version(), account.displayName(), account.email(),
        view.seenNotifications(), view.reauthenticatedUntil());
  }
}
