package com.serbaros.traveler.trips.application;

import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.ActivityLog;
import com.serbaros.traveler.shared.application.port.Attachments;
import com.serbaros.traveler.shared.application.port.IdempotencyKeys;
import com.serbaros.traveler.shared.application.port.RemovalLog;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.domain.ActivityNote;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.FilePurpose;
import com.serbaros.traveler.shared.domain.Page;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.trips.application.port.Accounts;
import com.serbaros.traveler.trips.application.port.PersonalDataStore;
import com.serbaros.traveler.trips.application.port.TripCopier;
import com.serbaros.traveler.trips.application.port.TripEvents.Event;
import com.serbaros.traveler.trips.application.port.TripEvents;
import com.serbaros.traveler.trips.application.port.TripFiles;
import com.serbaros.traveler.trips.application.port.TripParts;
import com.serbaros.traveler.trips.application.port.TripStore;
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
import java.time.Instant;
import java.time.InstantSource;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.function.Predicate;

/**
 * El viaje, su gente, sus orígenes y sus subgrupos. Las reglas son de {@link Trip}; aquí van permisos,
 * versión, repeticiones y lo que toca a otros módulos.
 *
 * <p>Todo cambio bloquea el viaje: se lee entero y sus reglas dependen de varias filas (01, §4).
 */
public final class Trips {

  public record View(Trip trip, Cover cover, MyAccess myAccess) {}

  public record SummaryView(TripSummary summary, Cover cover, String myRole) {}

  /** @param replayed ya estaba creado: es su estado actual */
  public record Created(View view, boolean replayed) {}

  /** @param conversion {@code null} si la meta no cambió de moneda */
  public record Redefined(View view, Trip.GoalConversion conversion) {}

  public record SavedGroup(View view, UUID groupId, boolean merged) {}

  /** Quien crea el viaje, como integrante ya vinculado. */
  public record Organizer(UUID memberId, String name) {}

  /** @param color {@code null}: el que toca de la paleta; @param personalData puede ser {@code null} */
  public record NewMember(UUID id, String name, MemberRole role, Member.Status status, String color,
      Residence livesIn, Itinerary itinerary, PersonalData personalData) {}

  /** Lo que hace un cambio con el viaje leído. */
  private interface Work {
    Trip apply(Trip before, Instant now);
  }

  private final TripStore trips;
  private final PersonalDataStore sheets;
  private final Accounts accounts;
  private final TripFiles files;
  private final Attachments attachments;
  private final TripParts parts;
  private final TripCopier copier;
  private final TripAccess access;
  private final TripLock lock;
  private final IdempotencyKeys keys;
  private final ActivityLog activity;
  private final TripEvents events;
  private final RemovalLog removals;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public Trips(TripStore trips, PersonalDataStore sheets, Accounts accounts, TripFiles files,
      Attachments attachments, TripParts parts, TripCopier copier, TripAccess access, TripLock lock, IdempotencyKeys keys, ActivityLog activity, TripEvents events,
      RemovalLog removals, TransactionRunner transactions, InstantSource clock) {
    this.trips = trips;
    this.sheets = sheets;
    this.accounts = accounts;
    this.files = files;
    this.attachments = attachments;
    this.parts = parts;
    this.copier = copier;
    this.access = access;
    this.lock = lock;
    this.keys = keys;
    this.activity = activity;
    this.events = events;
    this.removals = removals;
    this.transactions = transactions;
    this.clock = clock;
  }

  /** Los viajes de los que es miembro. */
  public Page<SummaryView> list(CurrentUser user, Page.Position after, int limit) {
    return transactions.inTransaction(() -> {
      var mine = accounts.of(user.userId());
      var page = Page.of(trips.list(mine.keySet(), after, limit + 1), limit,
          trip -> new Page.Position(trip.createdAt(), trip.id()));
      Map<UUID, UUID> coverIds = new HashMap<>();
      for (TripSummary trip : page.items()) {
        if (trip.coverFileId() != null) {
          coverIds.put(trip.id(), trip.coverFileId());
        }
      }
      var covers = files.covers(coverIds);
      return page.with(page.items().stream()
          .map(trip -> new SummaryView(trip, covers.get(trip.id()), mine.get(trip.id()).role())).toList());
    });
  }

  /** @param organizer {@code null}: quien lo crea no viaja */
  public Created create(CurrentUser user, UUID key, UUID id, TripDefinition definition, BudgetGoal goal,
      UUID firstRouteId, Organizer organizer) {
    return transactions.inTransaction(() -> {
      Instant now = clock.instant();
      var repeated = keys.register(new IdempotencyKeys.Request(user.userId(), key, "createTrip",
          Arrays.asList(id, definition, goal, firstRouteId, organizer).toString(), id), now);
      if (repeated.isPresent()) {
        return new Created(created(user, id), true);
      }
      Trip trip = Trip.create(id, definition, goal, now);
      if (organizer != null) {
        trip = trip.add(new Member(organizer.memberId(), organizer.name(), MemberRole.ORGANIZER,
            Member.Status.CONFIRMED, Member.paletteColor(0), Residence.NONE, Itinerary.EMPTY));
      }
      if (!trips.add(trip, user.userId())) {
        throw new ProblemException(ProblemCode.ID_ALREADY_EXISTS);
      }
      accounts.own(id, user.userId(), organizer == null ? null : organizer.memberId(), now);
      parts.create(id, firstRouteId, definition.baseCurrency(), user.userId(), now);
      return new Created(view(user, trips.find(id).orElseThrow()), false);
    });
  }

  public View get(CurrentUser user, UUID tripId) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      return view(user, trips.find(tripId).orElseThrow());
    });
  }

  /** Quien duplica es {@code owner} de la copia ({@code D-89}). No va en una transacción: copia archivos (01, §4). */
  public Created duplicate(CurrentUser user, UUID tripId, UUID key, UUID newId, String title,
      boolean includePersonalData) {
    transactions.inTransaction(() -> access.require(user, tripId, Capability.TRIP_DUPLICATE));
    boolean repeated = copier.duplicate(user, tripId, key, newId, title, includePersonalData);
    return transactions.inTransaction(() -> new Created(created(user, newId), repeated));
  }

  private View created(CurrentUser user, UUID id) {
    return accounts.find(id, user.userId()).flatMap(mine -> trips.find(id)).map(trip -> view(user, trip))
        .orElseThrow(() -> new ProblemException(ProblemCode.IDEMPOTENT_RESULT_GONE));
  }

  /** Para todos sus miembros y sin vuelta atrás: no hay papelera (04, §4). */
  public void delete(CurrentUser user, UUID tripId, int version) {
    transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.TRIP_DELETE);
      load(tripId, version);
      Instant now = clock.instant();
      files.discardAll(tripId, now);
      trips.delete(tripId);
      removals.tripDeleted(tripId, now);
      events.record(Event.TRIP_DELETED, user.userId(), tripId, null);
      return null;
    });
  }

  public Redefined redefine(CurrentUser user, UUID tripId, int version, TripDefinition definition) {
    return transactions.inTransaction(() -> {
      Trip before = open(user, tripId, Capability.TRIP_DEFINE, version);
      var redefined = before.redefine(definition);
      return new Redefined(store(user, before, redefined.trip(), TripNotes.definitionUpdated(redefined.trip()),
          clock.instant()), redefined.conversion());
    });
  }

  /** @param goal {@code null} la quita */
  public View setGoal(CurrentUser user, UUID tripId, int version, BudgetGoal goal) {
    return change(user, tripId, Capability.TRIP_BUDGET_GOAL, version, (trip, now) -> trip.withGoal(goal),
        TripNotes::definitionUpdated);
  }

  /** La anterior se borra. @param fileId {@code null} la quita */
  public View setCover(CurrentUser user, UUID tripId, int version, UUID fileId) {
    return transactions.inTransaction(() -> {
      Trip before = open(user, tripId, Capability.TRIP_DEFINE, version);
      UUID previous = before.coverFileId();
      if (Objects.equals(previous, fileId)) {
        return view(user, before);
      }
      if (fileId != null) {
        attachments.link(tripId, fileId, FilePurpose.COVER);
      }
      Instant now = clock.instant();
      Trip after = before.withCover(fileId);
      View saved = store(user, before, after, TripNotes.coverChanged(after), now);
      if (previous != null) {
        attachments.discard(tripId, previous, now);
      }
      return saved;
    });
  }

  public View configureFields(CurrentUser user, UUID tripId, int version, MemberFields fields) {
    return change(user, tripId, Capability.TRIP_DEFINE, version, (trip, now) -> trip.asking(fields),
        trip -> TripNotes.fieldsConfigured());
  }

  /** Sus datos personales se guardan aparte y no vuelven en la respuesta. */
  public Created addMember(CurrentUser user, UUID tripId, int version, UUID key, NewMember added) {
    PersonalData data = added.personalData() == null ? PersonalData.EMPTY : added.personalData();
    // PersonalData no se escribe en un texto: cada dato, aparte. Solo se guarda el hash.
    String content = Arrays.asList(added, data.birthDate(), data.document(), data.city(), data.country(),
        data.phone(), data.email()).toString();
    return add(user, tripId, Capability.TRIP_PEOPLE, version, new Addition(key, "addMember", content, added.id()),
        trip -> trip.member(added.id()).isPresent(), (trip, now) -> {
          trip.fieldsConfig().check(data);
          return trip.add(new Member(added.id(), added.name(), added.role(), added.status(),
              added.color() == null ? Member.paletteColor(trip.members().size()) : added.color(),
              added.livesIn(), added.itinerary()));
        }, now -> {
          if (!data.equals(PersonalData.EMPTY)) {
            sheets.add(tripId, added.id(), data, user.userId(), now);
            events.record(Event.PERSONAL_DATA_CHANGED, user.userId(), tripId, added.id());
          }
        }, TripNotes.memberAdded(added.id()));
  }

  public View updateMember(CurrentUser user, UUID tripId, int version, UUID memberId, String name,
      MemberRole role, String color, Residence livesIn, Itinerary itinerary) {
    return change(user, tripId, Capability.TRIP_PEOPLE, version,
        (trip, now) -> trip.update(memberId, name, role, color, livesIn, itinerary),
        trip -> TripNotes.memberUpdated(memberId));
  }

  /** Dar de baja no borra nada ({@code D-16}). Con otro estado, vuelve al viaje. */
  public View setMemberStatus(CurrentUser user, UUID tripId, int version, UUID memberId, Member.Status status) {
    return change(user, tripId, Capability.TRIP_PEOPLE, version, (trip, now) -> {
      Trip changed = trip.setStatus(memberId, status);
      if (status == Member.Status.INACTIVE && !changed.equals(trip)) {
        events.record(Event.MEMBER_DEACTIVATED, user.userId(), tripId, memberId);
      }
      return changed;
    }, trip -> TripNotes.memberStatus(memberId, status));
  }

  /** La cuenta que tuviera vinculada conserva su acceso, sin ficha ({@code D-115}). */
  public View removeMember(CurrentUser user, UUID tripId, int version, UUID memberId) {
    return change(user, tripId, Capability.TRIP_PEOPLE, version, (trip, now) -> {
      Trip changed = trip.remove(memberId);
      accounts.forgetMember(tripId, memberId, user.userId(), now);
      if (sheets.find(tripId, memberId).isPresent()) {
        removals.personalDataDeleted(tripId, memberId, now);
      }
      return changed;
    }, trip -> TripNotes.memberRemoved());
  }

  public SavedGroup saveGroup(CurrentUser user, UUID tripId, int version, Group group) {
    return transactions.inTransaction(() -> {
      Trip before = open(user, tripId, Capability.TRIP_PEOPLE, version);
      var saved = before.save(group);
      return new SavedGroup(store(user, before, saved.trip(), TripNotes.groupSaved(before, saved),
          clock.instant()), saved.groupId(), saved.merged());
    });
  }

  public View removeGroup(CurrentUser user, UUID tripId, int version, UUID groupId) {
    return change(user, tripId, Capability.TRIP_PEOPLE, version, (trip, now) -> trip.removeGroup(groupId),
        trip -> TripNotes.groupRemoved());
  }

  public Created addOrigin(CurrentUser user, UUID tripId, int version, UUID key, Origin origin) {
    return add(user, tripId, Capability.TRIP_ORIGINS, version,
        new Addition(key, "addOrigin", origin.toString(), origin.id()),
        trip -> trip.origin(origin.id()).isPresent(), (trip, now) -> trip.add(origin), now -> {},
        TripNotes.originAdded(origin.name()));
  }

  public View updateOrigin(CurrentUser user, UUID tripId, int version, UUID originId,
      Origin.Preferences preferences) {
    return change(user, tripId, Capability.TRIP_ORIGINS, version,
        (trip, now) -> trip.prefer(originId, preferences), trip -> TripNotes.originUpdated(trip, originId));
  }

  public View removeOrigin(CurrentUser user, UUID tripId, int version, UUID originId) {
    return transactions.inTransaction(() -> {
      Trip before = open(user, tripId, Capability.TRIP_ORIGINS, version);
      Trip after = before.removeOrigin(originId);
      return store(user, before, after, TripNotes.originRemoved(before, originId), clock.instant());
    });
  }

  public View setResidents(CurrentUser user, UUID tripId, int version, Residence place, List<UUID> memberIds) {
    return change(user, tripId, Capability.TRIP_ORIGINS, version,
        (trip, now) -> trip.setResidents(place, memberIds), trip -> TripNotes.residentsSet(memberIds.size()));
  }

  /** @param content todo lo que distingue el alta, salvo el viaje y la versión */
  private record Addition(UUID key, String operation, String content, UUID resourceId) {}

  /** Una repetición se responde antes de mirar la versión, que ya será otra (09, §1). */
  private Created add(CurrentUser user, UUID tripId, Capability capability, int version, Addition addition,
      Predicate<Trip> exists, Work work, Consumer<Instant> afterwards, ActivityNote note) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, capability);
      Instant now = clock.instant();
      var repeated = keys.register(new IdempotencyKeys.Request(user.userId(), addition.key(),
          addition.operation(), tripId + " " + version + " " + addition.content(), addition.resourceId()), now);
      if (repeated.isPresent()) {
        Trip current = trips.find(tripId).orElseThrow();
        if (!exists.test(current)) {
          throw new ProblemException(ProblemCode.IDEMPOTENT_RESULT_GONE);
        }
        return new Created(view(user, current), true);
      }
      Trip before = load(tripId, version);
      if (exists.test(before)) {
        throw new ProblemException(ProblemCode.ID_ALREADY_EXISTS);
      }
      View saved = store(user, before, work.apply(before, now), note, now);
      afterwards.accept(now);
      return new Created(saved, false);
    });
  }

  private View change(CurrentUser user, UUID tripId, Capability capability, int version, Work work,
      Function<Trip, ActivityNote> note) {
    return transactions.inTransaction(() -> {
      Trip before = open(user, tripId, capability, version);
      Instant now = clock.instant();
      Trip after = work.apply(before, now);
      return store(user, before, after, note.apply(after), now);
    });
  }

  private Trip open(CurrentUser user, UUID tripId, Capability capability, int version) {
    lock.lock(tripId);
    access.require(user, tripId, capability);
    return load(tripId, version);
  }

  private Trip load(UUID tripId, int version) {
    Trip trip = trips.find(tripId).orElseThrow();
    if (trip.version() != version) {
      throw ProblemException.versionConflict("Trip", tripId, trip.version());
    }
    return trip;
  }

  /** Si no cambia nada, ni sube la versión ni se anota. */
  private View store(CurrentUser user, Trip before, Trip after, ActivityNote note, Instant now) {
    if (after.equals(before)) {
      return view(user, before);
    }
    var stops = after.newStopReferences(before);
    if (!stops.isEmpty() && !parts.haveStops(before.id(), stops)) {
      throw new ProblemException(ProblemCode.REFERENCE_INVALID);
    }
    Trip saved = trips.save(before, after, user.userId(), now);
    activity.record(before.id(), user.userId(), note, now);
    return view(user, saved);
  }

  private View view(CurrentUser user, Trip trip) {
    Cover cover = trip.coverFileId() == null ? null
        : files.covers(Map.of(trip.id(), trip.coverFileId())).get(trip.id());
    return new View(trip, cover, accounts.find(trip.id(), user.userId()).orElseThrow());
  }
}
