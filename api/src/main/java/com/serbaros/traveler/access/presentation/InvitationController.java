package com.serbaros.traveler.access.presentation;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.serbaros.traveler.access.application.Invitations;
import com.serbaros.traveler.access.domain.Role;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.IdempotencyKey;
import com.serbaros.traveler.shared.presentation.PageCursor;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** El token viaja siempre en un cuerpo: nunca en una URL, que acabaría en los registros. */
@RestController
@RequestMapping("/api/v1")
public class InvitationController {

  public record InvitationResponse(UUID id, int version, String role, UUID memberId, String status,
      Instant createdAt, Instant expiresAt) {}

  public record InvitationPage(List<InvitationResponse> items, String nextCursor) {}

  public record CreateInvitationRequest(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Pattern(regexp = "editor|viewer") String role, UUID memberId) {}

  public record CreatedInvitation(InvitationResponse invitation, String token) {}

  public record InvitationTokenRequest(
      @JsonProperty(required = true) @NotNull @Pattern(regexp = "[A-Za-z0-9_-]{43}") String token) {}

  public record InvitationPreview(String tripTitle, String invitedBy, String role, Instant expiresAt,
      UUID existingTripId) {}

  public record AcceptedInvitation(UUID tripId, String role, boolean linkPending) {}

  private final Invitations invitations;

  public InvitationController(Invitations invitations) {
    this.invitations = invitations;
  }

  @GetMapping("/trips/{tripId}/invitations")
  public InvitationPage listInvitations(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") @Min(1) @Max(200) int limit) {
    var page = invitations.list(user, tripId, PageCursor.decode(cursor), limit);
    return new InvitationPage(page.items().stream().map(InvitationController::body).toList(),
        PageCursor.encode(page.next()));
  }

  @PostMapping("/trips/{tripId}/invitations")
  @ResponseStatus(HttpStatus.CREATED)
  public CreatedInvitation createInvitation(@AuthenticationPrincipal CurrentUser user,
      @PathVariable UUID tripId, @RequestHeader(name = IdempotencyKey.HEADER, required = false) String key,
      @Valid @RequestBody CreateInvitationRequest request, HttpServletResponse response) {
    var created = invitations.create(user, tripId, IdempotencyKey.required(key), request.id(),
        Role.of(request.role()), request.memberId());
    if (created.replayed()) {
      response.setHeader(IdempotencyKey.REPLAYED, "true");
    }
    return new CreatedInvitation(body(created.invitation()), created.token());
  }

  @DeleteMapping("/trips/{tripId}/invitations/{invitationId}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void revokeInvitation(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID invitationId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch) {
    invitations.revoke(user, tripId, invitationId, EntityVersion.required(ifMatch));
  }

  @PostMapping("/invitations/preview")
  public InvitationPreview previewInvitation(@AuthenticationPrincipal CurrentUser user,
      @Valid @RequestBody InvitationTokenRequest request) {
    var preview = invitations.preview(user, request.token());
    return new InvitationPreview(preview.tripTitle(), preview.invitedBy(), preview.role().code(),
        preview.expiresAt(), preview.existingTripId());
  }

  @PostMapping("/invitations/accept")
  public AcceptedInvitation acceptInvitation(@AuthenticationPrincipal CurrentUser user,
      @Valid @RequestBody InvitationTokenRequest request) {
    var membership = invitations.accept(user, request.token());
    return new AcceptedInvitation(
        membership.tripId(), membership.role().code(), membership.isLinkPending());
  }

  private static InvitationResponse body(Invitations.View view) {
    var invitation = view.invitation();
    return new InvitationResponse(invitation.id(), invitation.version(), invitation.role().code(),
        invitation.memberId(), view.expired() ? "expired" : invitation.state().name().toLowerCase(Locale.ROOT),
        invitation.createdAt(), invitation.expiresAt());
  }
}
