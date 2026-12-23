package com.serbaros.traveler.planning.application;

import com.serbaros.traveler.planning.application.port.BookingGate;
import com.serbaros.traveler.planning.application.port.PlanEvents;
import com.serbaros.traveler.planning.application.port.PlanStore;
import com.serbaros.traveler.planning.domain.BudgetSettings;
import com.serbaros.traveler.planning.domain.CustomRates;
import com.serbaros.traveler.planning.domain.GateVersion;
import com.serbaros.traveler.planning.domain.PaintStyle;
import com.serbaros.traveler.planning.domain.PaintedCountry;
import com.serbaros.traveler.planning.domain.Place;
import com.serbaros.traveler.planning.domain.RouteStyle;
import com.serbaros.traveler.planning.domain.TripPlan;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.ActivityLog;
import com.serbaros.traveler.shared.application.port.IdempotencyKeys;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.domain.ActivityNote;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.TransportMode;
import java.time.Instant;
import java.time.InstantSource;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.function.BiFunction;
import java.util.function.Predicate;
import java.util.function.UnaryOperator;

/**
 * El plan del viaje. Las reglas son de {@link TripPlan}; aquí van permisos, versión, repeticiones y el aviso a
 * las reservas. Como en {@code trips}, todo cambio bloquea el viaje.
 */
public final class TripPlans {

  /** @param replayed ya estaba creado: es su estado actual */
  public record Created(TripPlan plan, boolean replayed) {}

  /** @param agendaRouteChanged si es {@code false} al borrar una ruta, {@code gate} es {@code null} */
  public record AgendaRoute(TripPlan plan, boolean agendaRouteChanged, GateVersion gate) {}

  /** @param selected {@code false}: no eligió ninguna, o ya no existe, y es la de agenda */
  public record EditingRoute(UUID routeId, boolean selected) {}

  /** @param paintsCountry exige que el lugar tenga país; @param transport {@code null}: el que se sugiere */
  public record NewStop(UUID id, Place place, PaintStyle paint, boolean paintsCountry, int nights,
      TransportMode transport) {}

  /** Lo que se anota en la bitácora, o {@code null}: pintar o mover no se anota. */
  private interface Note {
    ActivityNote of(TripPlan before, TripPlan after);
  }

  private static final Note NO_NOTE = (before, after) -> null;

  private final PlanStore plans;
  private final BookingGate gate;
  private final TripAccess access;
  private final TripLock lock;
  private final IdempotencyKeys keys;
  private final ActivityLog activity;
  private final PlanEvents events;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public TripPlans(PlanStore plans, BookingGate gate, TripAccess access, TripLock lock, IdempotencyKeys keys,
      ActivityLog activity, PlanEvents events, TransactionRunner transactions, InstantSource clock) {
    this.plans = plans;
    this.gate = gate;
    this.access = access;
    this.lock = lock;
    this.keys = keys;
    this.activity = activity;
    this.events = events;
    this.transactions = transactions;
    this.clock = clock;
  }

  public TripPlan get(CurrentUser user, UUID tripId) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      return plans.find(tripId).orElseThrow();
    });
  }

  public EditingRoute editingRoute(CurrentUser user, UUID tripId) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.PLAN_MY_VIEW);
      return plans.findEditingRoute(tripId, user.userId()).map(route -> new EditingRoute(route, true))
          .orElseGet(() -> new EditingRoute(plans.find(tripId).orElseThrow().agendaRouteId(), false));
    });
  }

  /** Solo es de quien la elige: no cambia la versión del plan. */
  public EditingRoute selectEditingRoute(CurrentUser user, UUID tripId, UUID routeId) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.PLAN_MY_VIEW);
      if (plans.find(tripId).orElseThrow().route(routeId).isEmpty()) {
        throw new ProblemException(ProblemCode.REFERENCE_INVALID);
      }
      plans.setEditingRoute(tripId, user.userId(), routeId);
      return new EditingRoute(routeId, true);
    });
  }

  public AgendaRoute setAgendaRoute(CurrentUser user, UUID tripId, int version, UUID routeId) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.PLAN_AGENDA_ROUTE);
      TripPlan before = load(tripId, version);
      TripPlan after = before.setAgendaRoute(routeId);
      return after.equals(before) ? new AgendaRoute(before, false, gate.current(tripId))
          : changeAgendaRoute(user, before, after, PlanNotes.agendaRouteChosen(after));
    });
  }

  /** Borrar la de agenda es elegir otra: solo un {@code owner}. */
  public AgendaRoute deleteRoute(CurrentUser user, UUID tripId, int version, UUID routeId) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.PLAN_EDIT);
      boolean isAgendaRoute = plans.find(tripId).orElseThrow().agendaRouteId().equals(routeId);
      if (isAgendaRoute) {
        access.require(user, tripId, Capability.PLAN_AGENDA_ROUTE);
      }
      TripPlan before = load(tripId, version);
      TripPlan after = before.deleteRoute(routeId);
      ActivityNote note = PlanNotes.routeDeleted(before, routeId);
      return isAgendaRoute ? changeAgendaRoute(user, before, after, note)
          : new AgendaRoute(store(user, before, after, note, clock.instant()), false, null);
    });
  }

  /** @param copyFrom {@code null}: vacía; @param name {@code null}: lo pone el servidor */
  public Created createRoute(CurrentUser user, UUID tripId, int version, UUID key, UUID routeId, UUID copyFrom,
      String name) {
    return add(user, tripId, version, key, "createRoute", Arrays.asList(routeId, copyFrom, name), routeId,
        plan -> plan.route(routeId).isPresent(),
        (plan, now) -> copyFrom == null ? plan.addRoute(routeId, name, now)
            : plan.copyRoute(copyFrom, routeId, name, now, UUID::randomUUID),
        (before, after) -> PlanNotes.routeCreated(after, routeId, copyFrom != null));
  }

  public TripPlan renameRoute(CurrentUser user, UUID tripId, int version, UUID routeId, String name) {
    return change(user, tripId, version, plan -> plan.renameRoute(routeId, name),
        (before, after) -> PlanNotes.routeRenamed(before, after, routeId));
  }

  public Created addStop(CurrentUser user, UUID tripId, int version, UUID key, UUID routeId, NewStop stop) {
    Place place = stop.place();
    return add(user, tripId, version, key, "addRouteStop", Arrays.asList(routeId, stop), stop.id(),
        plan -> plan.stop(stop.id()).isPresent(), (plan, now) -> {
          TripPlan changed = plan.addStop(routeId, stop.id(), place, stop.nights(), stop.transport(), stop.paint());
          return stop.paintsCountry() ? changed.paint(new PaintedCountry(
              place.countryKey(), place.countryNameEs(), place.countryNameEn(), stop.paint())) : changed;
        }, (before, after) -> PlanNotes.stopAdded(after, routeId));
  }

  public TripPlan removeStop(CurrentUser user, UUID tripId, int version, UUID routeId, UUID stopId) {
    return change(user, tripId, version, plan -> plan.removeStop(routeId, stopId),
        (before, after) -> PlanNotes.stopRemoved(before, stopId));
  }

  public TripPlan moveStop(CurrentUser user, UUID tripId, int version, UUID routeId, UUID stopId, int position) {
    return change(user, tripId, version, plan -> plan.moveStop(routeId, stopId, position), NO_NOTE);
  }

  public TripPlan setNights(CurrentUser user, UUID tripId, int version, UUID routeId, UUID stopId, int nights) {
    return change(user, tripId, version, plan -> plan.setNights(routeId, stopId, nights),
        (before, after) -> PlanNotes.nightsChanged(after, stopId, nights));
  }

  public TripPlan setTransport(CurrentUser user, UUID tripId, int version, UUID routeId, UUID stopId,
      TransportMode mode) {
    return change(user, tripId, version, plan -> plan.setTransport(routeId, stopId, mode),
        (before, after) -> PlanNotes.transportChanged(after, stopId, mode));
  }

  public TripPlan connectLeg(CurrentUser user, UUID tripId, int version, UUID routeId, UUID stopId,
      boolean connected) {
    return change(user, tripId, version, plan -> plan.connectLeg(routeId, stopId, connected), NO_NOTE);
  }

  /** @param rate {@code null} quita la tarifa */
  public TripPlan setRate(CurrentUser user, UUID tripId, int version, UUID routeId, UUID stopId,
      CustomRates.Kind kind, Money rate) {
    return change(user, tripId, version, plan -> plan.setRate(routeId, stopId, kind, rate),
        (before, after) -> PlanNotes.rateChanged(after, stopId, kind, rate));
  }

  public TripPlan resetRates(CurrentUser user, UUID tripId, int version, UUID routeId) {
    return change(user, tripId, version, plan -> plan.resetRates(routeId),
        (before, after) -> PlanNotes.ratesReset());
  }

  public TripPlan setFreeStays(CurrentUser user, UUID tripId, int version, UUID routeId, List<UUID> stopIds,
      boolean free) {
    return change(user, tripId, version, plan -> plan.setFreeStays(routeId, stopIds, free),
        (before, after) -> PlanNotes.freeStays(after, stopIds, free));
  }

  public TripPlan.ToggledCountry toggleCountry(CurrentUser user, UUID tripId, int version,
      PaintedCountry country) {
    return transactions.inTransaction(() -> {
      TripPlan before = open(user, tripId, version);
      var toggled = before.toggle(country);
      return new TripPlan.ToggledCountry(
          store(user, before, toggled.plan(), null, clock.instant()), toggled.outcome());
    });
  }

  public TripPlan clearMap(CurrentUser user, UUID tripId, int version, UUID routeId) {
    return change(user, tripId, version, plan -> plan.clearMap(routeId),
        (before, after) -> PlanNotes.mapCleared());
  }

  public TripPlan setStyle(CurrentUser user, UUID tripId, int version, RouteStyle style) {
    return change(user, tripId, version, plan -> plan.with(style), NO_NOTE);
  }

  public TripPlan setBudget(CurrentUser user, UUID tripId, int version, BudgetSettings budget) {
    return change(user, tripId, version, plan -> plan.with(budget), NO_NOTE);
  }

  private AgendaRoute changeAgendaRoute(CurrentUser user, TripPlan before, TripPlan after, ActivityNote note) {
    Instant now = clock.instant();
    TripPlan saved = store(user, before, after, note, now);
    events.agendaRouteChanged(user.userId(), saved.tripId(), saved.agendaRouteId());
    return new AgendaRoute(saved, true, gate.agendaRouteChanged(saved.tripId(), user.userId(), now));
  }

  /** Una repetición se responde antes de mirar la versión, que ya será otra (09, §1). */
  private Created add(CurrentUser user, UUID tripId, int version, UUID key, String operation, List<?> content,
      UUID resourceId, Predicate<TripPlan> exists, BiFunction<TripPlan, Instant, TripPlan> work, Note note) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.PLAN_EDIT);
      Instant now = clock.instant();
      var repeated = keys.register(new IdempotencyKeys.Request(user.userId(), key, operation,
          tripId + " " + version + " " + content, resourceId), now);
      if (repeated.isPresent()) {
        TripPlan current = plans.find(tripId).orElseThrow();
        if (!exists.test(current)) {
          throw new ProblemException(ProblemCode.IDEMPOTENT_RESULT_GONE);
        }
        return new Created(current, true);
      }
      TripPlan before = load(tripId, version);
      if (exists.test(before)) {
        throw new ProblemException(ProblemCode.ID_ALREADY_EXISTS);
      }
      TripPlan after = work.apply(before, now);
      return new Created(store(user, before, after, note.of(before, after), now), false);
    });
  }

  private TripPlan change(CurrentUser user, UUID tripId, int version, UnaryOperator<TripPlan> work, Note note) {
    return transactions.inTransaction(() -> {
      TripPlan before = open(user, tripId, version);
      TripPlan after = work.apply(before);
      return store(user, before, after, note.of(before, after), clock.instant());
    });
  }

  private TripPlan open(CurrentUser user, UUID tripId, int version) {
    lock.lock(tripId);
    access.require(user, tripId, Capability.PLAN_EDIT);
    return load(tripId, version);
  }

  private TripPlan load(UUID tripId, int version) {
    TripPlan plan = plans.find(tripId).orElseThrow();
    if (plan.version() != version) {
      throw ProblemException.versionConflict("TripPlan", tripId, plan.version());
    }
    return plan;
  }

  /** Si no cambia nada, ni sube la versión ni se anota. */
  private TripPlan store(CurrentUser user, TripPlan before, TripPlan after, ActivityNote note, Instant now) {
    if (after.equals(before)) {
      return before;
    }
    TripPlan saved = plans.save(before, after, user.userId(), now);
    if (note != null) {
      activity.record(before.tripId(), user.userId(), note, now);
    }
    return saved;
  }
}
