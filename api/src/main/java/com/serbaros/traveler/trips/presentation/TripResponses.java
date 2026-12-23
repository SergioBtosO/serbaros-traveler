package com.serbaros.traveler.trips.presentation;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.IdempotencyKey;
import com.serbaros.traveler.trips.application.Trips;
import com.serbaros.traveler.trips.domain.BudgetGoal;
import com.serbaros.traveler.trips.domain.Cover;
import com.serbaros.traveler.trips.domain.Group;
import com.serbaros.traveler.trips.domain.Itinerary;
import com.serbaros.traveler.trips.domain.Member;
import com.serbaros.traveler.trips.domain.MemberFields;
import com.serbaros.traveler.trips.domain.MemberRole;
import com.serbaros.traveler.trips.domain.MyAccess;
import com.serbaros.traveler.trips.domain.Origin;
import com.serbaros.traveler.trips.domain.PersonalData;
import com.serbaros.traveler.trips.domain.Residence;
import com.serbaros.traveler.trips.domain.Trip;
import com.serbaros.traveler.trips.domain.TripDefinition;
import com.serbaros.traveler.trips.domain.TripSummary;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpHeaders;

/** Respuestas del viaje. Lo que coincide con el contrato sale tal cual del dominio. */
final class TripResponses {

  private TripResponses() {}

  /** Sin {@code originId} si no vive en un origen: el contrato no admite la clave. */
  record ResidenceResponse(Residence.Kind kind,
      @JsonInclude(JsonInclude.Include.NON_NULL) UUID originId) {}

  /** Sin datos personales: tienen su propio recurso. */
  record MemberResponse(UUID id, String name, MemberRole role, Member.Status status, String color,
      ResidenceResponse livesIn, Itinerary itinerary) {}

  record TripResponse(UUID id, int version, TripDefinition definition, BudgetGoal budgetGoal, Cover cover,
      MemberFields fieldsConfig, List<MemberResponse> members, List<Origin> origins, List<Group> groups,
      MyAccess myAccess, Instant createdAt, Instant updatedAt) {}

  record TripSummaryResponse(UUID id, int version, String title, LocalDate startDate, LocalDate endDate,
      Cover cover, int activeMembers, String myRole, Instant updatedAt) {}

  record TripSummaryPage(List<TripSummaryResponse> items, String nextCursor) {}

  record UpdatedTripDefinition(TripResponse trip, Trip.GoalConversion goalConversion) {}

  record SavedGroup(TripResponse trip, UUID groupId, boolean merged) {}

  /** @param version {@code null} si la ficha aún no existe */
  record MemberPersonalData(UUID memberId, Integer version, PersonalData data) {}

  static TripResponse body(Trips.View view) {
    Trip trip = view.trip();
    return new TripResponse(trip.id(), trip.version(), trip.definition(), trip.budgetGoal(), view.cover(),
        trip.fieldsConfig(), trip.members().stream().map(TripResponses::body).toList(), trip.origins(),
        trip.groups(), view.myAccess(), trip.createdAt(), trip.updatedAt());
  }

  static TripResponse body(Trips.View view, HttpServletResponse response) {
    response.setHeader(HttpHeaders.ETAG, EntityVersion.etag(view.trip().version()));
    return body(view);
  }

  static TripResponse body(Trips.Created created, HttpServletResponse response) {
    if (created.replayed()) {
      response.setHeader(IdempotencyKey.REPLAYED, "true");
    }
    return body(created.view(), response);
  }

  static TripSummaryResponse body(Trips.SummaryView view) {
    TripSummary trip = view.summary();
    return new TripSummaryResponse(trip.id(), trip.version(), trip.title(), trip.startDate(), trip.endDate(),
        view.cover(), trip.activeMembers(), view.myRole(), trip.updatedAt());
  }

  private static MemberResponse body(Member member) {
    return new MemberResponse(member.id(), member.name(), member.role(), member.status(), member.color(),
        new ResidenceResponse(member.livesIn().kind(), member.livesIn().originId()), member.itinerary());
  }
}
