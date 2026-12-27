package com.serbaros.traveler.trips.presentation;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.TransportMode;
import com.serbaros.traveler.shared.presentation.CalendarDate;
import com.serbaros.traveler.shared.presentation.GeoPointRequest;
import com.serbaros.traveler.shared.presentation.HexColor;
import com.serbaros.traveler.shared.presentation.PatchField;
import com.serbaros.traveler.shared.presentation.PositiveMoneyRequest;
import com.serbaros.traveler.shared.presentation.Text;
import com.serbaros.traveler.trips.application.Trips;
import com.serbaros.traveler.trips.domain.BudgetGoal;
import com.serbaros.traveler.trips.domain.FieldRequirement;
import com.serbaros.traveler.trips.domain.Group;
import com.serbaros.traveler.trips.domain.Itinerary;
import com.serbaros.traveler.trips.domain.Member;
import com.serbaros.traveler.trips.domain.MemberFields;
import com.serbaros.traveler.trips.domain.MemberRole;
import com.serbaros.traveler.trips.domain.Origin;
import com.serbaros.traveler.trips.domain.PersonalData;
import com.serbaros.traveler.trips.domain.Residence;
import com.serbaros.traveler.trips.domain.TripDefinition;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.hibernate.validator.constraints.UniqueElements;

/** Cuerpos de las peticiones del viaje y su gente. */
final class TripRequests {

  private static final int NAME_MAX = 200;
  private static final int EMAIL_MAX = 254;
  private static final int NOTE_MAX = 2000;
  private static final int MAX_PEOPLE = 99;
  private static final int MAX_MEMBERS = 500;

  private TripRequests() {}

  record TripDefinitionRequest(@JsonProperty(required = true) @NotNull @Text(max = NAME_MAX) String title,
      @JsonProperty(required = true) @CalendarDate LocalDate startDate,
      @JsonProperty(required = true) @CalendarDate LocalDate endDate,
      @JsonProperty(required = true) @Min(1) @Max(MAX_PEOPLE) int membersMin,
      @JsonProperty(required = true) @Min(1) @Max(MAX_PEOPLE) int membersMax,
      @JsonProperty(required = true) @NotNull Currency baseCurrency) {

    TripDefinition toDomain() {
      return new TripDefinition(title, startDate, endDate, membersMin, membersMax, baseCurrency);
    }
  }

  /** Quitar la meta es enviar {@code null}. */
  record GoalRequest(@JsonProperty(required = true) @NotNull BudgetGoal.Scope scope,
      @JsonProperty(required = true) @NotNull @Valid PositiveMoneyRequest amount) {

    BudgetGoal toDomain() {
      return new BudgetGoal(scope, amount.toMoney());
    }
  }

  record BudgetGoalRequest(@JsonProperty(required = true) @Valid GoalRequest goal) {}

  record NewOrganizerRequest(@JsonProperty(required = true) @NotNull UUID memberId,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX) String name) {}

  record CreateTripRequest(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Valid TripDefinitionRequest definition, @Valid GoalRequest budgetGoal,
      @JsonProperty(required = true) @NotNull UUID firstRouteId, @Valid NewOrganizerRequest organizer) {}

  record DuplicateTripRequest(@JsonProperty(required = true) @NotNull UUID newTripId,
      PatchField<@NotNull @Text(max = NAME_MAX) String> title, PatchField<@NotNull Boolean> includePersonalData) {}

  record MemberFieldsRequest(@JsonProperty(required = true) @NotNull FieldRequirement birthDate,
      @JsonProperty(required = true) @NotNull FieldRequirement document,
      @JsonProperty(required = true) @NotNull FieldRequirement city,
      @JsonProperty(required = true) @NotNull FieldRequirement country,
      @JsonProperty(required = true) @NotNull FieldRequirement phone,
      @JsonProperty(required = true) @NotNull FieldRequirement email) {

    MemberFields toDomain() {
      return new MemberFields(birthDate, document, city, country, phone, email);
    }
  }

  /** {@code originId} solo con {@code origin}, y entonces es obligatorio; ni siquiera admite {@code null}. */
  record ResidenceRequest(@JsonProperty(required = true) @NotNull Residence.Kind kind,
      PatchField<@NotNull UUID> originId) {

    Residence toDomain() {
      UUID origin = originId.orElse(null);
      if ((kind == Residence.Kind.ORIGIN) != (origin != null)) {
        throw new ProblemException(ProblemCode.REQUEST_INVALID);
      }
      return new Residence(kind, origin);
    }
  }

  record ItineraryRequest(@JsonProperty(required = true) UUID joinStopId,
      @JsonProperty(required = true) UUID leaveStopId, @JsonProperty(required = true) TransportMode arrivalMode,
      @JsonProperty(required = true) TransportMode departureMode,
      @JsonProperty(required = true) @NotNull @Text(max = NOTE_MAX, blank = true) String returnTo) {

    Itinerary toDomain() {
      return new Itinerary(joinStopId, leaveStopId, arrivalMode, departureMode, returnTo);
    }
  }

  /** PII: no se escribe en ningún registro. */
  record PersonalDataRequest(@JsonProperty(required = true) @CalendarDate LocalDate birthDate,
      @JsonProperty(required = true) @Text(max = NAME_MAX, blank = true) String document,
      @JsonProperty(required = true) @Text(max = NAME_MAX, blank = true) String city,
      @JsonProperty(required = true) @Text(max = NAME_MAX, blank = true) String country,
      @JsonProperty(required = true) @Text(max = NAME_MAX, blank = true) String phone,
      @JsonProperty(required = true) @Text(max = EMAIL_MAX, blank = true) String email) {

    PersonalData toDomain() {
      return new PersonalData(birthDate, document, city, country, phone, email);
    }

    @Override
    public String toString() {
      return "PersonalDataRequest[…]";
    }
  }

  record AddMemberRequest(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX) String name,
      PatchField<@NotNull MemberRole> role, PatchField<@NotNull Attendance> status,
      PatchField<@NotNull @HexColor String> color,
      PatchField<@NotNull @Valid ResidenceRequest> livesIn,
      PatchField<@NotNull @Valid ItineraryRequest> itinerary,
      PatchField<@NotNull @Valid PersonalDataRequest> personalData) {

    Trips.NewMember toMember() {
      return new Trips.NewMember(id, name, role.orElse(MemberRole.TRAVELER),
          status.orElse(Attendance.CONFIRMED).toDomain(), color.orElse(null),
          livesIn instanceof PatchField.Present<ResidenceRequest>(var place) ? place.toDomain() : Residence.NONE,
          itinerary instanceof PatchField.Present<ItineraryRequest>(var plan) ? plan.toDomain() : Itinerary.EMPTY,
          personalData instanceof PatchField.Present<PersonalDataRequest>(var data) ? data.toDomain() : null);
    }
  }

  record UpdateMemberRequest(@JsonProperty(required = true) @NotNull @Text(max = NAME_MAX) String name,
      @JsonProperty(required = true) @NotNull MemberRole role,
      @JsonProperty(required = true) @NotNull @HexColor String color,
      @JsonProperty(required = true) @NotNull @Valid ResidenceRequest livesIn,
      @JsonProperty(required = true) @NotNull @Valid ItineraryRequest itinerary) {}

  /** La baja no está: tiene su operación. */
  enum Attendance {
    CONFIRMED, PENDING;

    Member.Status toDomain() {
      return this == CONFIRMED ? Member.Status.CONFIRMED : Member.Status.PENDING;
    }

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  record MemberStatusRequest(@JsonProperty(required = true) @NotNull Attendance status) {}

  record SaveGroupRequest(@JsonProperty(required = true) @NotNull @Text(max = NAME_MAX) String name,
      @JsonProperty(required = true) @NotNull @Size(max = 5) @UniqueElements List<Group.@NotNull Type> types,
      @JsonProperty(required = true) @NotNull @Size(min = 1, max = MAX_MEMBERS) @UniqueElements
      List<@NotNull UUID> memberIds) {}

  record AddOriginRequest(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX) String name,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX, blank = true) String countryName,
      @JsonProperty(required = true) @Valid GeoPointRequest point) {

    Origin toDomain() {
      return new Origin(id, name, countryName, point == null ? null : point.toPoint(), Origin.Preferences.EMPTY);
    }
  }

  record OriginPreferencesRequest(@JsonProperty(required = true) UUID joinStopId,
      @JsonProperty(required = true) UUID leaveStopId, @JsonProperty(required = true) TransportMode arrivalMode,
      @JsonProperty(required = true) TransportMode departureMode) {}

  record UpdateOriginRequest(@JsonProperty(required = true) @NotNull OriginPreferencesRequest preferences) {

    Origin.Preferences toDomain() {
      return new Origin.Preferences(preferences.joinStopId(), preferences.leaveStopId(),
          preferences.arrivalMode(), preferences.departureMode());
    }
  }

  record SetResidentsRequest(@JsonProperty(required = true) @NotNull @Valid ResidenceRequest residence,
      @JsonProperty(required = true) @NotNull @Size(max = MAX_MEMBERS) @UniqueElements
      List<@NotNull UUID> memberIds) {

    Residence place() {
      if (residence.kind() == Residence.Kind.NONE) {
        throw new ProblemException(ProblemCode.REQUEST_INVALID); // «Ningún sitio» no tiene residentes.
      }
      return residence.toDomain();
    }
  }
}
