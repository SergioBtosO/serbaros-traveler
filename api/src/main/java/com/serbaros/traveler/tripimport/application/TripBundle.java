package com.serbaros.traveler.tripimport.application;

import com.serbaros.traveler.shared.domain.AppliedRate;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.ExpenseSplit;
import com.serbaros.traveler.shared.domain.FileUpload;
import com.serbaros.traveler.shared.domain.GeoPoint;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.RateFraction;
import com.serbaros.traveler.shared.domain.TransportMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Un viaje entero del dispositivo ({@code TripBundle v1}, 03, §5). Cada módulo guarda su parte con una
 * {@link BundlePart}. Los valores que solo conoce un módulo van con su código: los convierte él con
 * {@link BundleCodes}.
 *
 * <p>{@code null} es lo que el contrato admite como tal. Lleva datos personales y localizadores: los registros que
 * los tienen no los escriben en {@code toString()}.
 */
public record TripBundle(TripData trip, List<PersonalData> personalData, Plan plan, Gate gate, List<Item> items,
    List<AgendaEntry> agendaEntries, List<Experience> experiences, List<Payment> payments, Fund fund, Rates rates,
    List<Activity> activity, List<FileUpload> files) {

  public record TripData(UUID id, Instant createdAt, String title, LocalDate startDate, LocalDate endDate,
      int membersMin, int membersMax, Currency baseCurrency, String goalScope, Money goal, UUID coverFileId,
      FieldRequirements fields, List<Member> members, List<Origin> origins, List<Group> groups) {}

  public record FieldRequirements(String birthDate, String document, String city, String country, String phone,
      String email) {}

  public record Member(UUID id, String name, String role, String status, String color, String livesIn, UUID originId,
      Journey journey, String returnTo) {}

  /** Dónde se une y deja la ruta, y en qué viaja. */
  public record Journey(UUID joinStopId, UUID leaveStopId, TransportMode arrivalMode, TransportMode departureMode) {}

  public record Origin(UUID id, String name, String countryName, GeoPoint point, Journey journey) {}

  public record Group(UUID id, String name, List<String> types, List<UUID> memberIds) {}

  public record PersonalData(UUID memberId, LocalDate birthDate, String document, String city, String country,
      String phone, String email) {

    @Override
    public String toString() {
      return "PersonalData[…]";
    }
  }

  /** @param editingRouteId pasa al estado personal de quien sube */
  public record Plan(UUID agendaRouteId, UUID editingRouteId, List<Route> routes, List<Country> countries,
      String budgetTier, Currency displayCurrency, RouteStyle style) {}

  public record Route(UUID id, String name, Instant createdAt, List<Stop> stops) {}

  public record Stop(UUID id, String placeName, String countryKey, String countryNameEs, String countryNameEn,
      GeoPoint point, int nights, TransportMode transportFromPrev, boolean connectedFromPrev, Money lodging,
      Money food, Money leg, Paint paint) {}

  public record Paint(String color, String category) {}

  public record Country(String key, String nameEs, String nameEn, Paint paint) {}

  public record RouteStyle(String curve, String dash, double width, double curvature, String colorMode, String color,
      double opacity, boolean showArrows, boolean showRoutes) {}

  public record Gate(boolean routeApproved, boolean budgetApproved, boolean membersConfirmed, boolean approved,
      List<Task> checklist) {}

  public record Task(String id, String text, boolean done) {}

  public record Item(UUID id, Instant createdAt, String category, String direction, String title, String status,
      Money cost, String payerKind, UUID payerId, String participantsMode, List<UUID> participants,
      ExpenseSplit split, LocalDate startDate, LocalDate endDate, String location, String code, String url,
      String notes, UUID routeStopRef, String sourceKey, Source source, boolean manuallyEdited,
      AppliedRate appliedRate, String receiptName, UUID receiptFileId) {

    @Override
    public String toString() {
      return "Item[" + id + "]";
    }
  }

  public record Source(String kind, UUID routeId, UUID stopId, UUID fromStopId) {}

  public record AgendaEntry(UUID id, Instant createdAt, LocalDate date, LocalTime time, String type, String title,
      String location, String notes) {}

  /** @param key en minúsculas */
  public record Experience(String key, Instant createdAt, boolean done, Integer rating, String review,
      UUID photoFileId) {}

  public record Payment(UUID id, Instant createdAt, UUID from, UUID to, Money amount, String type, LocalDate date,
      String method, String notes, AppliedRate appliedRate, UUID receiptFileId, String receiptName) {}

  /** @param orphans aportes antiguos que no se importaron ({@code D-55}), o {@code null} */
  public record Fund(boolean closed, List<Contribution> contributions, Orphans orphans) {}

  public record Contribution(UUID id, UUID memberId, Money amount, LocalDate date, String method, String notes,
      Money amountEur, AppliedRate appliedRate, String status, String origin) {}

  public record Orphans(int count, Money amountEur) {}

  public record Rates(int localVersion, Map<Currency, RateFraction> overrides) {}

  public record Activity(UUID id, Instant at, String category, String text) {}
}
