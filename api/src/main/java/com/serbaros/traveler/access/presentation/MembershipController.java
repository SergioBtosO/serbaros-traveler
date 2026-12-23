package com.serbaros.traveler.access.presentation;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.serbaros.traveler.access.application.Memberships;
import com.serbaros.traveler.access.domain.Role;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.PageCursor;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/trips/{tripId}")
public class MembershipController {

  public record PendingLink(UUID memberId, String verifiedEmail) {}

  /** {@code pendingLink}: Java {@code null} si no se debe ver, y no sale; vacío, si no hay propuesta. */
  public record MembershipResponse(UUID userId, int version, String displayName, String role, UUID memberId,
      @JsonInclude(JsonInclude.Include.NON_NULL) Optional<PendingLink> pendingLink, boolean isMe,
      Instant joinedAt) {}

  public record MembershipPage(List<MembershipResponse> items, String nextCursor) {}

  public record ChangeRoleRequest(
      @JsonProperty(required = true) @NotNull @Pattern(regexp = "owner|editor|viewer") String role) {}

  public record MemberLinkRequest(@JsonProperty(required = true) @NotNull UUID memberId) {}

  private final Memberships memberships;

  public MembershipController(Memberships memberships) {
    this.memberships = memberships;
  }

  @GetMapping("/memberships")
  public MembershipPage listMemberships(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") @Min(1) @Max(200) int limit) {
    var page = memberships.list(user, tripId, PageCursor.decode(cursor), limit);
    return new MembershipPage(page.items().stream().map(MembershipController::body).toList(),
        PageCursor.encode(page.next()));
  }

  @PostMapping("/leave")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void leaveTrip(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId) {
    memberships.leave(user, tripId);
  }

  @PutMapping("/memberships/{userId}/role")
  public MembershipResponse changeMembershipRole(@AuthenticationPrincipal CurrentUser user,
      @PathVariable UUID tripId, @PathVariable UUID userId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody ChangeRoleRequest request, HttpServletResponse response) {
    return body(memberships.changeRole(
        user, tripId, userId, EntityVersion.required(ifMatch), Role.of(request.role())), response);
  }

  @DeleteMapping("/memberships/{userId}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void removeMembership(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID userId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch) {
    memberships.expel(user, tripId, userId, EntityVersion.required(ifMatch));
  }

  @PutMapping("/memberships/{userId}/link-proposal")
  public MembershipResponse proposeMemberLink(@AuthenticationPrincipal CurrentUser user,
      @PathVariable UUID tripId, @PathVariable UUID userId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody MemberLinkRequest request, HttpServletResponse response) {
    return body(memberships.proposeLink(
        user, tripId, userId, EntityVersion.required(ifMatch), request.memberId()), response);
  }

  @PostMapping("/memberships/{userId}/link-proposal/confirm")
  public MembershipResponse confirmMemberLink(@AuthenticationPrincipal CurrentUser user,
      @PathVariable UUID tripId, @PathVariable UUID userId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody MemberLinkRequest request, HttpServletResponse response) {
    return body(memberships.confirmLink(
        user, tripId, userId, EntityVersion.required(ifMatch), request.memberId()), response);
  }

  @PostMapping("/memberships/{userId}/link-proposal/reject")
  public MembershipResponse rejectMemberLink(@AuthenticationPrincipal CurrentUser user,
      @PathVariable UUID tripId, @PathVariable UUID userId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody MemberLinkRequest request, HttpServletResponse response) {
    return body(memberships.rejectLink(
        user, tripId, userId, EntityVersion.required(ifMatch), request.memberId()), response);
  }

  @DeleteMapping("/memberships/{userId}/link")
  public MembershipResponse unlinkMember(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID userId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      HttpServletResponse response) {
    return body(memberships.unlink(user, tripId, userId, EntityVersion.required(ifMatch)), response);
  }

  @PutMapping("/my-link")
  public MembershipResponse linkMyself(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody MemberLinkRequest request, HttpServletResponse response) {
    return body(memberships.linkMyself(
        user, tripId, EntityVersion.required(ifMatch), request.memberId()), response);
  }

  private static MembershipResponse body(Memberships.View view, HttpServletResponse response) {
    response.setHeader(HttpHeaders.ETAG, EntityVersion.etag(view.membership().version()));
    return body(view);
  }

  private static MembershipResponse body(Memberships.View view) {
    var membership = view.membership();
    var pending = view.showsPendingLink()
        ? Optional.ofNullable(membership.proposedMemberId()).map(member -> new PendingLink(member, view.pendingEmail()))
        : null;
    return new MembershipResponse(membership.userId(), membership.version(), view.displayName(),
        membership.role().code(), membership.memberId(), pending, view.isMe(), membership.createdAt());
  }
}
