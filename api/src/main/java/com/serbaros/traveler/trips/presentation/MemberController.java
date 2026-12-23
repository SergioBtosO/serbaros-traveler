package com.serbaros.traveler.trips.presentation;

import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.IdempotencyKey;
import com.serbaros.traveler.trips.application.PersonalDataSheets;
import com.serbaros.traveler.trips.application.Trips;
import com.serbaros.traveler.trips.domain.Member;
import com.serbaros.traveler.trips.domain.PersonalData;
import com.serbaros.traveler.trips.presentation.TripRequests.PersonalDataRequest;
import com.serbaros.traveler.trips.presentation.TripRequests.AddMemberRequest;
import com.serbaros.traveler.trips.presentation.TripRequests.UpdateMemberRequest;
import com.serbaros.traveler.trips.presentation.TripRequests.MemberStatusRequest;
import com.serbaros.traveler.trips.presentation.TripResponses.TripResponse;
import com.serbaros.traveler.trips.presentation.TripResponses.MemberPersonalData;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/trips/{tripId}/members")
public class MemberController {

  /** «Aún no existe»: así se crea una ficha, que nace sin versión (09, §1). */
  private static final String NONE = "*";

  private final Trips trips;
  private final PersonalDataSheets personalData;

  public MemberController(Trips trips, PersonalDataSheets personalData) {
    this.trips = trips;
    this.personalData = personalData;
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  TripResponse addMember(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @RequestHeader(name = IdempotencyKey.HEADER, required = false) String key,
      @Valid @RequestBody AddMemberRequest request, HttpServletResponse response) {
    return TripResponses.body(trips.addMember(user, tripId, EntityVersion.required(ifMatch),
        IdempotencyKey.required(key), request.toMember()), response);
  }

  @PutMapping("/{memberId}")
  TripResponse updateMember(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID memberId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody UpdateMemberRequest request, HttpServletResponse response) {
    return TripResponses.body(trips.updateMember(user, tripId, EntityVersion.required(ifMatch), memberId,
        request.name(), request.role(), request.color(), request.livesIn().toDomain(),
        request.itinerary().toDomain()), response);
  }

  @DeleteMapping("/{memberId}")
  TripResponse removeMember(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID memberId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      HttpServletResponse response) {
    return TripResponses.body(
        trips.removeMember(user, tripId, EntityVersion.required(ifMatch), memberId), response);
  }

  @PutMapping("/{memberId}/status")
  TripResponse setMemberStatus(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID memberId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody MemberStatusRequest request, HttpServletResponse response) {
    return TripResponses.body(trips.setMemberStatus(
        user, tripId, EntityVersion.required(ifMatch), memberId, request.status().toDomain()), response);
  }

  @PostMapping("/{memberId}/deactivate")
  TripResponse deactivateMember(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID memberId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      HttpServletResponse response) {
    return TripResponses.body(trips.setMemberStatus(
        user, tripId, EntityVersion.required(ifMatch), memberId, Member.Status.INACTIVE), response);
  }

  @GetMapping("/{memberId}/personal-data")
  MemberPersonalData getMemberPersonalData(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID memberId, HttpServletResponse response) {
    return body(personalData.get(user, tripId, memberId), response);
  }

  @PutMapping("/{memberId}/personal-data")
  MemberPersonalData updateMemberPersonalData(@AuthenticationPrincipal CurrentUser user,
      @PathVariable UUID tripId, @PathVariable UUID memberId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @RequestHeader(name = HttpHeaders.IF_NONE_MATCH, required = false) String ifNoneMatch,
      @Valid @RequestBody PersonalDataRequest request, HttpServletResponse response) {
    return body(personalData.put(
        user, tripId, memberId, version(ifMatch, ifNoneMatch), request.toDomain()), response);
  }

  @DeleteMapping("/{memberId}/personal-data")
  MemberPersonalData clearMemberPersonalData(@AuthenticationPrincipal CurrentUser user,
      @PathVariable UUID tripId, @PathVariable UUID memberId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch, HttpServletResponse response) {
    return body(personalData.clear(user, tripId, memberId, EntityVersion.required(ifMatch)), response);
  }

  /** Una de las dos cabeceras, nunca ambas. {@code null} si se crea. */
  private static Integer version(String ifMatch, String ifNoneMatch) {
    if (ifNoneMatch == null) {
      return EntityVersion.required(ifMatch);
    }
    if (ifMatch != null) {
      throw new ProblemException(ProblemCode.PRECONDITION_REQUIRED);
    }
    if (!NONE.equals(ifNoneMatch)) {
      throw new ProblemException(ProblemCode.REQUEST_INVALID);
    }
    return null;
  }

  private static MemberPersonalData body(PersonalDataSheets.View view, HttpServletResponse response) {
    if (view.sheet() == null) {
      return new MemberPersonalData(view.memberId(), null, PersonalData.EMPTY);
    }
    response.setHeader(HttpHeaders.ETAG, EntityVersion.etag(view.sheet().version()));
    return new MemberPersonalData(view.memberId(), view.sheet().version(), view.sheet().data());
  }
}
