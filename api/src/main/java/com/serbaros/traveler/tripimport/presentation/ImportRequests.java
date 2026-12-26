package com.serbaros.traveler.tripimport.presentation;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.serbaros.traveler.shared.domain.AppliedRate;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.RateFraction;
import com.serbaros.traveler.shared.domain.TransportMode;
import com.serbaros.traveler.shared.presentation.CalendarDate;
import com.serbaros.traveler.shared.presentation.ExpenseSplitRequest;
import com.serbaros.traveler.shared.presentation.GeoPointRequest;
import com.serbaros.traveler.shared.presentation.FileUploadRequest;
import com.serbaros.traveler.shared.presentation.HexColor;
import com.serbaros.traveler.shared.presentation.MoneyRequest;
import com.serbaros.traveler.shared.presentation.PatchField;
import com.serbaros.traveler.shared.presentation.PositiveMoneyRequest;
import com.serbaros.traveler.shared.presentation.Text;
import com.serbaros.traveler.shared.presentation.WebAddress;
import com.serbaros.traveler.tripimport.application.TripBundle;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.hibernate.validator.constraints.UniqueElements;

/**
 * El cuerpo de la subida: formato y límites. Que los datos cuadren entre sí lo mira el caso de uso, y los códigos de
 * cada módulo, su {@code BundlePart}.
 *
 * <p>Sin {@code @NotNull}, un campo obligatorio admite {@code null}.
 */
final class ImportRequests {

  private static final int NAME_MAX = 200;
  private static final int ROUTE_NAME_MAX = 40;
  private static final int TITLE_MAX = 120;
  private static final int TEXT_MAX = 2000;
  private static final int LONG_TEXT_MAX = 10_000;
  private static final int EMAIL_MAX = 254;
  private static final int SOURCE_KEY_MAX = 300;
  private static final int METHOD_MAX = 40;
  private static final int MAX_PEOPLE = 99;
  private static final int MAX_MEMBERS = 500;
  private static final int MAX_ITEMS = 2000;
  /** Un recibo por partida y por pago, una foto por experiencia y la portada. */
  private static final int MAX_FILES = 3 * MAX_ITEMS + 1;
  private static final int MAX_VERSION = 999_999_999;
  private static final String INSTANT = "(?!0000)[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\\.[0-9]{1,9})?Z";
  private static final String ID = "[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}";
  private static final String ITEM_KEY =
      "leg:" + ID + ":" + ID + "|night:" + ID + ":" + ID + ":[0-9]{1,4}|(booking|entry):" + ID;

  private ImportRequests() {}

  record ImportTripRequest(@JsonProperty(required = true) @NotNull @Valid Bundle bundle,
      @JsonProperty(required = true) @NotNull @Size(max = MAX_MEMBERS) List<@NotNull @Valid NetBalance> netBalances) {

    Map<UUID, Long> balances() {
      try {
        return netBalances.stream().collect(Collectors.toMap(NetBalance::memberId, NetBalance::netMinor));
      } catch (IllegalStateException repeated) {
        throw new ProblemException(ProblemCode.IMPORT_BUNDLE_INCONSISTENT);
      }
    }

    /** Lleva datos personales y localizadores. */
    @Override
    public String toString() {
      return "ImportTripRequest[…]";
    }
  }

  record NetBalance(@JsonProperty(required = true) @NotNull UUID memberId,
      @JsonProperty(required = true) @Min(-Money.MAX) @Max(Money.MAX) long netMinor) {}

  /** @param files solo los elegidos: los demás llegan con su referencia a {@code null} */
  record Bundle(@JsonProperty(required = true) @Min(1) @Max(1) int formatVersion,
      @JsonProperty(required = true) @NotNull @Valid Trip trip,
      @JsonProperty(required = true) @NotNull @Size(max = MAX_MEMBERS) List<@NotNull @Valid Person> personalData,
      @JsonProperty(required = true) @NotNull @Valid Plan plan,
      @JsonProperty(required = true) @NotNull @Valid Gate bookingGate,
      @JsonProperty(required = true) @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid Item> bookingItems,
      @JsonProperty(required = true) @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid AgendaEntry> agendaEntries,
      @JsonProperty(required = true) @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid Experience> experiences,
      @JsonProperty(required = true) @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid Payment> payments,
      @JsonProperty(required = true) @Valid Fund commonFund,
      @JsonProperty(required = true) @Valid Rates exchangeRates,
      @JsonProperty(required = true) @NotNull @Size(max = 50) List<@NotNull @Valid Activity> activity,
      @JsonProperty(required = true) @NotNull @Size(max = MAX_FILES) List<@NotNull @Valid FileUploadRequest> files) {

    TripBundle toBundle() {
      return new TripBundle(trip.toBundle(), personalData.stream().map(Person::toBundle).toList(), plan.toBundle(),
          bookingGate.toBundle(), bookingItems.stream().map(Item::toBundle).toList(),
          agendaEntries.stream().map(AgendaEntry::toBundle).toList(),
          experiences.stream().map(Experience::toBundle).toList(), payments.stream().map(Payment::toBundle).toList(),
          commonFund == null ? null : commonFund.toBundle(), exchangeRates == null ? null : exchangeRates.toBundle(),
          activity.stream().map(Activity::toBundle).toList(),
          files.stream().map(FileUploadRequest::toDomain).toList());
    }

    @Override
    public String toString() {
      return "Bundle[…]";
    }
  }

  // --- El viaje y su gente

  record Trip(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Pattern(regexp = INSTANT) String createdAt,
      @JsonProperty(required = true) @NotNull @Valid Definition definition,
      @JsonProperty(required = true) @Valid Goal budgetGoal, @JsonProperty(required = true) UUID coverFileId,
      @JsonProperty(required = true) @NotNull @Valid Fields fieldsConfig,
      @JsonProperty(required = true) @NotNull @Size(max = MAX_MEMBERS) List<@NotNull @Valid Member> members,
      @JsonProperty(required = true) @NotNull @Size(max = 50) List<@NotNull @Valid Origin> origins,
      @JsonProperty(required = true) @NotNull @Size(max = 50) List<@NotNull @Valid Group> groups) {

    private TripBundle.TripData toBundle() {
      return new TripBundle.TripData(id, instant(createdAt), definition.title(), definition.startDate(),
          definition.endDate(), definition.membersMin(), definition.membersMax(), definition.baseCurrency(),
          budgetGoal == null ? null : budgetGoal.scope(), budgetGoal == null ? null : budgetGoal.amount().toMoney(),
          coverFileId, new TripBundle.FieldRequirements(fieldsConfig.birthDate(), fieldsConfig.document(),
              fieldsConfig.city(), fieldsConfig.country(), fieldsConfig.phone(), fieldsConfig.email()),
          members.stream().map(Member::toBundle).toList(), origins.stream().map(Origin::toBundle).toList(),
          groups.stream().map(Group::toBundle).toList());
    }
  }

  record Definition(@JsonProperty(required = true) @NotNull @Text(max = NAME_MAX) String title,
      @JsonProperty(required = true) @CalendarDate LocalDate startDate,
      @JsonProperty(required = true) @CalendarDate LocalDate endDate,
      @JsonProperty(required = true) @Min(1) @Max(MAX_PEOPLE) int membersMin,
      @JsonProperty(required = true) @Min(1) @Max(MAX_PEOPLE) int membersMax,
      @JsonProperty(required = true) @NotNull Currency baseCurrency) {}

  record Goal(@JsonProperty(required = true) @NotNull String scope,
      @JsonProperty(required = true) @NotNull @Valid PositiveMoneyRequest amount) {}

  record Fields(@JsonProperty(required = true) @NotNull String birthDate,
      @JsonProperty(required = true) @NotNull String document, @JsonProperty(required = true) @NotNull String city,
      @JsonProperty(required = true) @NotNull String country, @JsonProperty(required = true) @NotNull String phone,
      @JsonProperty(required = true) @NotNull String email) {}

  record Member(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX) String name,
      @JsonProperty(required = true) @NotNull String role, @JsonProperty(required = true) @NotNull String status,
      @JsonProperty(required = true) @NotNull @HexColor String color,
      @JsonProperty(required = true) @NotNull @Valid Residence livesIn,
      @JsonProperty(required = true) @NotNull @Valid Itinerary itinerary) {

    private TripBundle.Member toBundle() {
      return new TripBundle.Member(id, name, role, status, color, livesIn.kind(), livesIn.originId().orElse(null),
          new TripBundle.Journey(itinerary.joinStopId(), itinerary.leaveStopId(), itinerary.arrivalMode(),
              itinerary.departureMode()), itinerary.returnTo());
    }
  }

  record Residence(@JsonProperty(required = true) @NotNull String kind, PatchField<@NotNull UUID> originId) {}

  record Itinerary(@JsonProperty(required = true) UUID joinStopId, @JsonProperty(required = true) UUID leaveStopId,
      @JsonProperty(required = true) TransportMode arrivalMode,
      @JsonProperty(required = true) TransportMode departureMode,
      @JsonProperty(required = true) @NotNull @Text(max = TEXT_MAX, blank = true) String returnTo) {}

  record Origin(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX) String name,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX, blank = true) String countryName,
      @JsonProperty(required = true) @Valid GeoPointRequest point,
      @JsonProperty(required = true) @NotNull Preferences preferences) {

    private TripBundle.Origin toBundle() {
      return new TripBundle.Origin(id, name, countryName, point == null ? null : point.toPoint(),
          new TripBundle.Journey(preferences.joinStopId(), preferences.leaveStopId(), preferences.arrivalMode(),
              preferences.departureMode()));
    }
  }

  record Preferences(@JsonProperty(required = true) UUID joinStopId,
      @JsonProperty(required = true) UUID leaveStopId, @JsonProperty(required = true) TransportMode arrivalMode,
      @JsonProperty(required = true) TransportMode departureMode) {}

  record Group(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX) String name,
      @JsonProperty(required = true) @NotNull @Size(min = 1, max = 5) @UniqueElements List<@NotNull String> types,
      @JsonProperty(required = true) @NotNull @Size(min = 1, max = MAX_MEMBERS) @UniqueElements
      List<@NotNull UUID> memberIds) {

    private TripBundle.Group toBundle() {
      return new TripBundle.Group(id, name, types, memberIds);
    }
  }

  record Person(@JsonProperty(required = true) @NotNull UUID memberId,
      @JsonProperty(required = true) @NotNull @Valid PersonalData data) {

    private TripBundle.PersonalData toBundle() {
      return new TripBundle.PersonalData(memberId, data.birthDate(), data.document(), data.city(), data.country(),
          data.phone(), data.email());
    }
  }

  record PersonalData(@JsonProperty(required = true) @CalendarDate LocalDate birthDate,
      @JsonProperty(required = true) @Text(max = NAME_MAX, blank = true) String document,
      @JsonProperty(required = true) @Text(max = NAME_MAX, blank = true) String city,
      @JsonProperty(required = true) @Text(max = NAME_MAX, blank = true) String country,
      @JsonProperty(required = true) @Text(max = NAME_MAX, blank = true) String phone,
      @JsonProperty(required = true) @Text(max = EMAIL_MAX, blank = true) String email) {

    @Override
    public String toString() {
      return "PersonalData[…]";
    }
  }

  // --- El plan

  record Plan(@JsonProperty(required = true) @NotNull UUID agendaRouteId,
      @JsonProperty(required = true) @NotNull UUID editingRouteId,
      @JsonProperty(required = true) @NotNull @Size(min = 1, max = 3) List<@NotNull @Valid Route> routes,
      @JsonProperty(required = true) @NotNull @Size(max = 300) List<@NotNull @Valid Country> paintedCountries,
      @JsonProperty(required = true) @NotNull @Valid Budget budget,
      @JsonProperty(required = true) @NotNull @Valid RouteStyle routeStyle) {

    private TripBundle.Plan toBundle() {
      return new TripBundle.Plan(agendaRouteId, editingRouteId, routes.stream().map(Route::toBundle).toList(),
          paintedCountries.stream().map(country -> new TripBundle.Country(country.countryKey(), country.nameEs(),
              country.nameEn(), country.paint().toBundle())).toList(),
          budget.tier(), budget.displayCurrency(), routeStyle.toBundle());
    }
  }

  record Route(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Text(max = ROUTE_NAME_MAX) String name,
      @JsonProperty(required = true) @NotNull @Pattern(regexp = INSTANT) String createdAt,
      @JsonProperty(required = true) @NotNull @Size(max = 100) List<@NotNull @Valid Stop> stops) {

    private TripBundle.Route toBundle() {
      return new TripBundle.Route(id, name, instant(createdAt), stops.stream().map(Stop::toBundle).toList());
    }
  }

  record Stop(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Valid Place place,
      @JsonProperty(required = true) @Min(0) @Max(3650) int nights,
      @JsonProperty(required = true) @NotNull TransportMode transportFromPrev,
      @JsonProperty(required = true) boolean connectedFromPrev,
      @JsonProperty(required = true) @NotNull @Valid CustomRates customRates,
      @JsonProperty(required = true) @NotNull @Valid Paint paint) {

    private TripBundle.Stop toBundle() {
      return new TripBundle.Stop(id, place.name(), place.countryKey(), place.countryNameEs(), place.countryNameEn(),
          place.point().toPoint(), nights, transportFromPrev, connectedFromPrev, money(customRates.lodging()),
          money(customRates.food()), money(customRates.leg()), paint.toBundle());
    }
  }

  record Place(@JsonProperty(required = true) @NotNull @Text(max = NAME_MAX) String name,
      @JsonProperty(required = true) @Size(min = 1) @Text(max = NAME_MAX, blank = true) String countryKey,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX, blank = true) String countryNameEs,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX, blank = true) String countryNameEn,
      @JsonProperty(required = true) @NotNull @Valid GeoPointRequest point) {}

  record CustomRates(@JsonProperty(required = true) @Valid MoneyRequest lodging,
      @JsonProperty(required = true) @Valid MoneyRequest food, @JsonProperty(required = true) @Valid MoneyRequest leg) {}

  record Paint(@JsonProperty(required = true) @NotNull @HexColor String color,
      @JsonProperty(required = true) @NotNull String category) {

    private TripBundle.Paint toBundle() {
      return new TripBundle.Paint(color, category);
    }
  }

  record Country(@JsonProperty(required = true) @NotEmpty @Text(max = NAME_MAX, blank = true) String countryKey,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX, blank = true) String nameEs,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX, blank = true) String nameEn,
      @JsonProperty(required = true) @NotNull @Valid Paint paint) {}

  record Budget(@JsonProperty(required = true) @NotNull String tier,
      @JsonProperty(required = true) @NotNull Currency displayCurrency) {}

  record RouteStyle(@JsonProperty(required = true) @NotNull String curveStyle,
      @JsonProperty(required = true) @NotNull String dashStyle,
      @JsonProperty(required = true) @DecimalMin(value = "0", inclusive = false) @DecimalMax("1E300") double width,
      @JsonProperty(required = true) @DecimalMin("0") @DecimalMax("85") double curvature,
      @JsonProperty(required = true) @NotNull String colorMode,
      @JsonProperty(required = true) @NotNull @HexColor String color,
      @JsonProperty(required = true) @DecimalMin("0") @DecimalMax("1") double opacity,
      @JsonProperty(required = true) boolean showArrows, @JsonProperty(required = true) boolean showRoutes) {

    private TripBundle.RouteStyle toBundle() {
      return new TripBundle.RouteStyle(
          curveStyle, dashStyle, width, curvature, colorMode, color, opacity, showArrows, showRoutes);
    }
  }

  // --- Reservas

  record Gate(@JsonProperty(required = true) boolean routeApproved,
      @JsonProperty(required = true) boolean budgetApproved, @JsonProperty(required = true) boolean membersConfirmed,
      @JsonProperty(required = true) boolean approved,
      @JsonProperty(required = true) @NotNull @Size(max = 200) List<@NotNull @Valid Task> checklist) {

    private TripBundle.Gate toBundle() {
      return new TripBundle.Gate(routeApproved, budgetApproved, membersConfirmed, approved,
          checklist.stream().map(task -> new TripBundle.Task(task.id(), task.text(), task.done())).toList());
    }
  }

  record Task(@JsonProperty(required = true) @NotNull @Pattern(regexp = "[A-Za-z0-9_-]{1,60}") String id,
      @JsonProperty(required = true) @NotNull @Text(max = TITLE_MAX) String text,
      @JsonProperty(required = true) boolean done) {}

  record Item(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Pattern(regexp = INSTANT) String createdAt,
      @JsonProperty(required = true) @NotNull String category,
      @JsonProperty(required = true) @NotNull String direction,
      @JsonProperty(required = true) @NotNull @Text(max = TITLE_MAX) String title,
      @JsonProperty(required = true) @NotNull String status,
      @JsonProperty(required = true) @NotNull @Valid MoneyRequest cost,
      @JsonProperty(required = true) @NotNull @Valid Payer payer,
      @JsonProperty(required = true) @NotNull @Valid Participants participants,
      @JsonProperty(required = true) @NotNull @Valid ExpenseSplitRequest split,
      @JsonProperty(required = true) @CalendarDate LocalDate startDate,
      @JsonProperty(required = true) @CalendarDate LocalDate endDate,
      @JsonProperty(required = true) @NotNull @Text(max = TEXT_MAX, blank = true) String location,
      @JsonProperty(required = true) @NotNull @Text(max = TEXT_MAX, blank = true) String code,
      @JsonProperty(required = true) @WebAddress String url,
      @JsonProperty(required = true) @NotNull @Text(max = TEXT_MAX, blank = true) String notes,
      @JsonProperty(required = true) UUID routeStopRef,
      @JsonProperty(required = true) @Text(max = SOURCE_KEY_MAX, blank = true) String sourceKey,
      @JsonProperty(required = true) @Valid Source source, @JsonProperty(required = true) boolean manuallyEdited,
      @JsonProperty(required = true) @Valid Rate appliedRate,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX, blank = true) String receiptName,
      @JsonProperty(required = true) UUID receiptFileId) {

    private TripBundle.Item toBundle() {
      return new TripBundle.Item(id, instant(createdAt), category, direction, title, status, cost.toMoney(),
          payer.kind(), payer.memberId().orElse(null), participants.mode(), participants.memberIds(),
          split.toDomain(), startDate, endDate, location, code, url, notes, routeStopRef, sourceKey,
          source == null ? null
              : new TripBundle.Source(source.kind(), source.routeId(), source.stopId(), source.fromStopId()),
          manuallyEdited, appliedRate == null ? null : appliedRate.toDomain(), receiptName, receiptFileId);
    }

    @Override
    public String toString() {
      return "Item[…]";
    }
  }

  record Payer(@JsonProperty(required = true) @NotNull String kind, PatchField<@NotNull UUID> memberId) {}

  record Participants(@JsonProperty(required = true) @NotNull String mode,
      @JsonProperty(required = true) @NotNull @Size(max = MAX_MEMBERS) @UniqueElements
      List<@NotNull UUID> memberIds) {}

  record Source(@JsonProperty(required = true) @NotNull String kind,
      @JsonProperty(required = true) @NotNull UUID routeId, @JsonProperty(required = true) @NotNull UUID stopId,
      @JsonProperty(required = true) UUID fromStopId) {}

  /** La tasa con que se registró un importe. Solo la envía la subida: en lo demás la pone el servidor. */
  record Rate(@JsonProperty(required = true) @NotNull @Size(min = 1) @Text(max = 60) String tableVersion,
      @JsonProperty(required = true) @NotNull Currency from, @JsonProperty(required = true) @NotNull Currency to,
      @JsonProperty(required = true) @NotNull String rate) {

    private AppliedRate toDomain() {
      if (to != Currency.EUR) {
        throw new ProblemException(ProblemCode.IMPORT_BUNDLE_INCONSISTENT);
      }
      return new AppliedRate(tableVersion, from, to, fraction(rate));
    }
  }

  // --- Agenda

  record AgendaEntry(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Pattern(regexp = INSTANT) String createdAt,
      @JsonProperty(required = true) @NotNull @CalendarDate LocalDate date,
      @JsonProperty(required = true) @Pattern(regexp = "([01][0-9]|2[0-3]):[0-5][0-9]") String time,
      @JsonProperty(required = true) @NotNull String type,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX) String title,
      @JsonProperty(required = true) @NotNull @Text(max = TEXT_MAX, blank = true) String location,
      @JsonProperty(required = true) @NotNull @Text(max = LONG_TEXT_MAX, blank = true) String notes) {

    private TripBundle.AgendaEntry toBundle() {
      return new TripBundle.AgendaEntry(id, instant(createdAt), date, time == null ? null : LocalTime.parse(time),
          type, title, location, notes);
    }
  }

  record Experience(@JsonProperty(required = true) @NotNull @Pattern(regexp = ITEM_KEY) String itemKey,
      @JsonProperty(required = true) @NotNull @Pattern(regexp = INSTANT) String createdAt,
      @JsonProperty(required = true) boolean done, @JsonProperty(required = true) @Min(1) @Max(5) Integer rating,
      @JsonProperty(required = true) @NotNull @Text(max = LONG_TEXT_MAX, blank = true) String review,
      @JsonProperty(required = true) UUID photoFileId) {

    private TripBundle.Experience toBundle() {
      return new TripBundle.Experience(
          itemKey.toLowerCase(Locale.ROOT), instant(createdAt), done, rating, review, photoFileId);
    }
  }

  // --- Finanzas

  record Payment(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Pattern(regexp = INSTANT) String createdAt,
      @JsonProperty(required = true) @NotNull UUID from, @JsonProperty(required = true) @NotNull UUID to,
      @JsonProperty(required = true) @NotNull @Valid PositiveMoneyRequest amount,
      @JsonProperty(required = true) @NotNull String type,
      @JsonProperty(required = true) @NotNull @CalendarDate LocalDate date,
      @JsonProperty(required = true) @NotNull String method,
      @JsonProperty(required = true) @NotNull @Text(max = TEXT_MAX, blank = true) String notes,
      @JsonProperty(required = true) @NotNull @Valid Rate appliedRate,
      @JsonProperty(required = true) UUID receiptFileId,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX, blank = true) String receiptName) {

    private TripBundle.Payment toBundle() {
      return new TripBundle.Payment(id, instant(createdAt), from, to, amount.toMoney(), type, date, method, notes,
          appliedRate.toDomain(), receiptFileId, receiptName);
    }
  }

  record Fund(@JsonProperty(required = true) boolean closed,
      @JsonProperty(required = true) @NotNull @Size(max = MAX_ITEMS) List<@NotNull @Valid Contribution> contributions,
      PatchField<@NotNull @Valid Orphans> legacyOrphans) {

    private TripBundle.Fund toBundle() {
      Orphans orphans = legacyOrphans.orElse(null);
      if (orphans != null && orphans.amountEur().currency() != Currency.EUR) {
        throw new ProblemException(ProblemCode.IMPORT_BUNDLE_INCONSISTENT);
      }
      return new TripBundle.Fund(closed, contributions.stream().map(Contribution::toBundle).toList(),
          orphans == null ? null : new TripBundle.Orphans(orphans.count(), orphans.amountEur().toMoney()));
    }
  }

  record Orphans(@JsonProperty(required = true) @Min(1) int count,
      @JsonProperty(required = true) @NotNull @Valid MoneyRequest amountEur) {}

  record Contribution(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull UUID memberId,
      @JsonProperty(required = true) @NotNull @Valid PositiveMoneyRequest amount,
      @JsonProperty(required = true) @NotNull @CalendarDate LocalDate date,
      @JsonProperty(required = true) @NotNull @Text(max = METHOD_MAX) String method,
      @JsonProperty(required = true) @NotNull @Text(max = NAME_MAX, blank = true) String notes,
      @JsonProperty(required = true) @NotNull @Valid MoneyRequest amountEur,
      @JsonProperty(required = true) @NotNull @Valid Rate appliedRate,
      @JsonProperty(required = true) @NotNull String status, @JsonProperty(required = true) @NotNull String origin) {

    private TripBundle.Contribution toBundle() {
      return new TripBundle.Contribution(id, memberId, amount.toMoney(), date, method, notes, amountEur.toMoney(),
          appliedRate.toDomain(), status, origin);
    }
  }

  record Rates(@JsonProperty(required = true) @Min(1) @Max(MAX_VERSION) int localVersion,
      @JsonProperty(required = true) @NotNull Map<Currency, @NotNull String> overrides) {

    private TripBundle.Rates toBundle() {
      if (overrides.containsKey(Currency.EUR)) {
        throw new ProblemException(ProblemCode.REQUEST_INVALID);
      }
      return new TripBundle.Rates(localVersion, overrides.entrySet().stream()
          .collect(Collectors.toMap(Map.Entry::getKey, rate -> fraction(rate.getValue()))));
    }
  }

  record Activity(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Pattern(regexp = INSTANT) String at,
      @JsonProperty(required = true) @NotNull String category,
      @JsonProperty(required = true) @NotNull @Text(max = TEXT_MAX, blank = true) String text) {

    private TripBundle.Activity toBundle() {
      return new TripBundle.Activity(id, instant(at), category, text);
    }
  }

  private static Money money(MoneyRequest amount) {
    return amount == null ? null : amount.toMoney();
  }

  /** El formato ya está comprobado, pero no que la fecha exista. */
  private static Instant instant(String text) {
    try {
      return Instant.parse(text);
    } catch (DateTimeException invalid) {
      throw new ProblemException(ProblemCode.REQUEST_INVALID);
    }
  }

  private static RateFraction fraction(String text) {
    try {
      return RateFraction.parse(text);
    } catch (IllegalArgumentException invalid) {
      throw new ProblemException(ProblemCode.REQUEST_INVALID);
    }
  }
}
