package com.serbaros.traveler.planning.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.PaintedCountry.PAINTED_COUNTRY;
import static com.serbaros.travelerdb.tables.Route.ROUTE;
import static com.serbaros.travelerdb.tables.RouteStop.ROUTE_STOP;
import static com.serbaros.travelerdb.tables.TripPlan.TRIP_PLAN;
import static com.serbaros.travelerdb.tables.TripUserState.TRIP_USER_STATE;
import static java.time.ZoneOffset.UTC;

import com.serbaros.traveler.planning.application.PlanCatalog;
import com.serbaros.traveler.planning.application.port.PlanStore;
import com.serbaros.traveler.planning.domain.BudgetSettings;
import com.serbaros.traveler.planning.domain.CustomRates;
import com.serbaros.traveler.planning.domain.PaintStyle;
import com.serbaros.traveler.planning.domain.PaintedCountry;
import com.serbaros.traveler.planning.domain.Place;
import com.serbaros.traveler.planning.domain.Route;
import com.serbaros.traveler.planning.domain.RouteStyle;
import com.serbaros.traveler.planning.domain.Stop;
import com.serbaros.traveler.planning.domain.TripPlan;
import com.serbaros.traveler.shared.domain.Codes;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.GeoPoint;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.TransportMode;
import com.serbaros.travelerdb.tables.records.PaintedCountryRecord;
import com.serbaros.travelerdb.tables.records.RouteRecord;
import com.serbaros.travelerdb.tables.records.RouteStopRecord;
import com.serbaros.travelerdb.tables.records.TripPlanRecord;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jooq.DSLContext;
import org.jooq.JSONB;
import org.jooq.Table;
import org.jooq.TableRecord;
import tools.jackson.databind.json.JsonMapper;

public class JooqPlans implements PlanStore, PlanCatalog {

  private final DSLContext database;
  private final JsonMapper json;

  public JooqPlans(DSLContext database, JsonMapper json) {
    this.database = database;
    this.json = json;
  }

  /** Bloquea la fila en modo compartido: así nadie cambia lo demás entre una consulta y otra. */
  @Override
  public Optional<TripPlan> find(UUID tripId) {
    return database.selectFrom(TRIP_PLAN).where(TRIP_PLAN.TRIP_ID.eq(tripId)).forShare()
        .fetchOptional(this::toDomain);
  }

  @Override
  public void create(UUID tripId, UUID firstRouteId, Currency currency, UUID createdBy, Instant now) {
    add(TripPlan.create(tripId, firstRouteId, currency, now), createdBy, now);
  }

  @Override
  public void add(TripPlan plan, UUID createdBy, Instant now) {
    var row = columns(plan);
    row.setTripId(plan.tripId());
    row.setCreatedAt(now.atOffset(UTC));
    row.setUpdatedAt(now.atOffset(UTC));
    row.setCreatedBy(createdBy);
    row.setUpdatedBy(createdBy);
    database.insertInto(TRIP_PLAN).set(row).execute();
    upsert(ROUTE, routes(plan));
    plan.routes().forEach(route -> saveStops(plan.tripId(), route));
    saveCountries(plan.tripId(), plan.paintedCountries());
  }

  @Override
  public boolean haveStops(UUID tripId, Set<UUID> stopIds) {
    return database.fetchCount(ROUTE_STOP, ROUTE_STOP.TRIP_ID.eq(tripId), ROUTE_STOP.ID.in(stopIds))
        == stopIds.size();
  }

  @Override
  public TripPlan save(TripPlan before, TripPlan after, UUID changedBy, Instant now) {
    UUID tripId = before.tripId();
    int updated = database.update(TRIP_PLAN)
        .set(columns(after))
        .set(TRIP_PLAN.VERSION, TRIP_PLAN.VERSION.plus(1))
        .set(TRIP_PLAN.UPDATED_AT, now.atOffset(UTC))
        .set(TRIP_PLAN.UPDATED_BY, changedBy)
        .where(TRIP_PLAN.TRIP_ID.eq(tripId), TRIP_PLAN.VERSION.eq(before.version()))
        .execute();
    if (updated == 0) {
      throw ProblemException.versionConflict("TripPlan", tripId, database.select(TRIP_PLAN.VERSION)
          .from(TRIP_PLAN).where(TRIP_PLAN.TRIP_ID.eq(tripId)).fetchOne(TRIP_PLAN.VERSION));
    }
    if (!before.routes().equals(after.routes())) {
      // Al renumerar, dos filas comparten posición un momento.
      database.execute("SET CONSTRAINTS ALL DEFERRED");
      database.deleteFrom(ROUTE).where(ROUTE.TRIP_ID.eq(tripId),
          ROUTE.ID.notIn(after.routes().stream().map(Route::id).toList())).execute();
      upsert(ROUTE, routes(after));
      for (Route route : after.routes()) {
        if (!before.route(route.id()).equals(Optional.of(route))) {
          saveStops(tripId, route);
        }
      }
    }
    if (!before.paintedCountries().equals(after.paintedCountries())) {
      saveCountries(tripId, after.paintedCountries());
    }
    return find(tripId).orElseThrow();
  }

  @Override
  public Optional<UUID> findEditingRoute(UUID tripId, UUID userId) {
    return database.select(TRIP_USER_STATE.EDITING_ROUTE_ID).from(TRIP_USER_STATE)
        .where(TRIP_USER_STATE.TRIP_ID.eq(tripId), TRIP_USER_STATE.USER_ID.eq(userId))
        .fetchOptional(TRIP_USER_STATE.EDITING_ROUTE_ID);
  }

  @Override
  public void setEditingRoute(UUID tripId, UUID userId, UUID routeId) {
    database.insertInto(TRIP_USER_STATE)
        .set(TRIP_USER_STATE.TRIP_ID, tripId)
        .set(TRIP_USER_STATE.USER_ID, userId)
        .set(TRIP_USER_STATE.EDITING_ROUTE_ID, routeId)
        .onDuplicateKeyUpdate().set(TRIP_USER_STATE.EDITING_ROUTE_ID, routeId)
        .execute();
  }

  private void saveStops(UUID tripId, Route route) {
    database.deleteFrom(ROUTE_STOP).where(ROUTE_STOP.TRIP_ID.eq(tripId), ROUTE_STOP.ROUTE_ID.eq(route.id()),
        ROUTE_STOP.ID.notIn(route.stops().stream().map(Stop::id).toList())).execute();
    List<RouteStopRecord> rows = new ArrayList<>();
    for (Stop stop : route.stops()) {
      Place place = stop.place();
      CustomRates rates = stop.customRates();
      var row = new RouteStopRecord();
      row.setTripId(tripId);
      row.setId(stop.id());
      row.setRouteId(route.id());
      row.setPosition(rows.size());
      row.setPlaceName(place.name());
      row.setCountryKey(place.countryKey());
      row.setCountryNameEs(place.countryNameEs());
      row.setCountryNameEn(place.countryNameEn());
      row.setLat(place.point().lat());
      row.setLon(place.point().lon());
      row.setNights(stop.nights());
      row.setTransportFromPrev(stop.transportFromPrev().toString());
      row.setConnectedFromPrev(stop.connectedFromPrev());
      row.setLodgingMinor(minor(rates.lodging()));
      row.setLodgingCurrency(currency(rates.lodging()));
      row.setFoodMinor(minor(rates.food()));
      row.setFoodCurrency(currency(rates.food()));
      row.setLegMinor(minor(rates.leg()));
      row.setLegCurrency(currency(rates.leg()));
      row.setPaintColor(stop.paint().color());
      row.setPaintCategory(stop.paint().category().toString());
      rows.add(row);
    }
    if (!rows.isEmpty()) {
      upsert(ROUTE_STOP, rows);
    }
  }

  private void saveCountries(UUID tripId, List<PaintedCountry> countries) {
    database.deleteFrom(PAINTED_COUNTRY).where(PAINTED_COUNTRY.TRIP_ID.eq(tripId),
        PAINTED_COUNTRY.COUNTRY_KEY.notIn(countries.stream().map(PaintedCountry::countryKey).toList())).execute();
    if (!countries.isEmpty()) {
      upsert(PAINTED_COUNTRY, countries.stream().map(country -> new PaintedCountryRecord(tripId, country.countryKey(),
          country.paint().color(), country.paint().category().toString(), country.nameEs(), country.nameEn()))
          .toList());
    }
  }

  /** Solo por la clave primaria: {@code merge()} también empareja por posición, y al mover pisaría otra fila. */
  private <R extends TableRecord<R>> void upsert(Table<R> table, List<R> rows) {
    database.insertInto(table, table.fields()).valuesOfRecords(rows)
        .onConflict(table.getPrimaryKey().getFields()).doUpdate().setAllToExcluded().execute();
  }

  private static List<RouteRecord> routes(TripPlan plan) {
    List<RouteRecord> rows = new ArrayList<>();
    for (Route route : plan.routes()) {
      rows.add(new RouteRecord(plan.tripId(), route.id(), (short) rows.size(), route.name(),
          route.createdAt().atOffset(UTC)));
    }
    return rows;
  }

  private TripPlanRecord columns(TripPlan plan) {
    var row = new TripPlanRecord();
    row.setAgendaRouteId(plan.agendaRouteId());
    row.setBudgetTier(plan.budget().tier().toString());
    row.setDisplayCurrency(plan.budget().displayCurrency().name());
    row.setRouteStyle(JSONB.jsonb(json.writeValueAsString(plan.routeStyle())));
    return row;
  }

  private TripPlan toDomain(TripPlanRecord row) {
    UUID tripId = row.getTripId();
    var stops = database.selectFrom(ROUTE_STOP).where(ROUTE_STOP.TRIP_ID.eq(tripId)).orderBy(ROUTE_STOP.POSITION)
        .fetchGroups(ROUTE_STOP.ROUTE_ID, JooqPlans::toDomain);
    return new TripPlan(tripId, row.getVersion(), row.getAgendaRouteId(),
        database.selectFrom(ROUTE).where(ROUTE.TRIP_ID.eq(tripId)).orderBy(ROUTE.POSITION)
            .fetch(route -> new Route(route.getId(), route.getName(), route.getCreatedAt().toInstant(),
                stops.getOrDefault(route.getId(), List.of()))),
        database.selectFrom(PAINTED_COUNTRY).where(PAINTED_COUNTRY.TRIP_ID.eq(tripId))
            .orderBy(PAINTED_COUNTRY.COUNTRY_KEY)
            .fetch(country -> new PaintedCountry(country.getCountryKey(), country.getNameEs(), country.getNameEn(),
                paint(country.getColor(), country.getCategory()))),
        new BudgetSettings(Codes.of(BudgetSettings.Tier.class, row.getBudgetTier()),
            Currency.valueOf(row.getDisplayCurrency())),
        json.readValue(row.getRouteStyle().data(), RouteStyle.class));
  }

  private static Stop toDomain(RouteStopRecord row) {
    return new Stop(row.getId(),
        new Place(row.getPlaceName(), row.getCountryKey(), row.getCountryNameEs(), row.getCountryNameEn(),
            new GeoPoint(row.getLat(), row.getLon())),
        row.getNights(), Codes.of(TransportMode.class, row.getTransportFromPrev()), row.getConnectedFromPrev(),
        new CustomRates(money(row.getLodgingMinor(), row.getLodgingCurrency()),
            money(row.getFoodMinor(), row.getFoodCurrency()), money(row.getLegMinor(), row.getLegCurrency())),
        paint(row.getPaintColor(), row.getPaintCategory()));
  }

  private static PaintStyle paint(String color, String category) {
    return new PaintStyle(color, Codes.of(PaintStyle.Category.class, category));
  }

  private static Money money(Long amountMinor, String currency) {
    return amountMinor == null ? null : new Money(amountMinor, Currency.valueOf(currency));
  }

  private static Long minor(Money money) {
    return money == null ? null : money.amountMinor();
  }

  private static String currency(Money money) {
    return money == null ? null : money.currency().name();
  }
}
