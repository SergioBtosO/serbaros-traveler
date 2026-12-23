package com.serbaros.traveler.access.application;

import com.serbaros.traveler.access.application.port.AccessEvents;
import com.serbaros.traveler.access.application.port.AccessEvents.Event;
import com.serbaros.traveler.access.application.port.InvitationStore;
import com.serbaros.traveler.access.application.port.MembershipStore;
import com.serbaros.traveler.access.application.port.People;
import com.serbaros.traveler.access.domain.Membership;
import com.serbaros.traveler.access.domain.Role;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.RemovalLog;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.Page;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.time.Instant;
import java.time.InstantSource;
import java.util.List;
import java.util.UUID;
import java.util.function.BiFunction;

/**
 * Quién entra en un viaje, con qué rol y con qué ficha. Todo cambio bloquea antes el viaje: que siempre
 * quede un {@code owner} y que una ficha sea de una sola cuenta dependen de varias filas.
 */
public final class Memberships {

  /**
   * @param showsPendingLink solo si quien consulta es {@code owner}: los demás no saben ni que se omite
   * @param pendingEmail el correo verificado, solo con el vínculo pendiente ({@code D-99})
   */
  public record View(Membership membership, String displayName, boolean isMe, boolean showsPendingLink,
      String pendingEmail) {}

  private final MembershipStore memberships;
  private final InvitationStore invitations;
  private final People people;
  private final TripAccess access;
  private final TripLock trips;
  private final AccessEvents events;
  private final RemovalLog removals;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public Memberships(MembershipStore memberships, InvitationStore invitations, People people, TripAccess access,
      TripLock trips, AccessEvents events, RemovalLog removals, TransactionRunner transactions,
      InstantSource clock) {
    this.memberships = memberships;
    this.invitations = invitations;
    this.people = people;
    this.access = access;
    this.trips = trips;
    this.events = events;
    this.removals = removals;
    this.transactions = transactions;
    this.clock = clock;
  }

  public Page<View> list(CurrentUser user, UUID tripId, Page.Position after, int limit) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.MEMBERSHIP_READ);
      var page = Page.of(memberships.list(tripId, after, limit + 1), limit,
          membership -> new Page.Position(membership.createdAt(), membership.userId()));
      return page.with(views(user, tripId, page.items()));
    });
  }

  /** La ficha y sus movimientos se conservan. */
  public void leave(CurrentUser user, UUID tripId) {
    transactions.inTransaction(() -> {
      trips.lock(tripId);
      access.require(user, tripId, Capability.MEMBERSHIP_LEAVE);
      Membership mine = memberships.find(tripId, user.userId()).orElseThrow();
      remove(user, mine, Event.MEMBERSHIP_LEFT);
      return null;
    });
  }

  public void expel(CurrentUser user, UUID tripId, UUID userId, int version) {
    transactions.inTransaction(() -> {
      trips.lock(tripId);
      access.require(user, tripId, Capability.MEMBERSHIP_MANAGE);
      remove(user, find(tripId, userId, version), Event.MEMBERSHIP_REMOVED);
      return null;
    });
  }

  /** Sirve también para nombrar a otro {@code owner}. */
  public View changeRole(CurrentUser user, UUID tripId, UUID userId, int version, Role role) {
    return change(user, tripId, Capability.MEMBERSHIP_MANAGE, userId, version, (current, now) -> {
      if (role == current.role()) {
        return current;
      }
      if (current.isOwner()) {
        requireAnotherOwner(current);
        invitations.revokePendingCreatedBy(tripId, userId, user.userId(), now);
      }
      Membership saved = memberships.save(current.withRole(role), user.userId(), now);
      if (role.isLowerThan(current.role())) {
        removals.roleLowered(tripId, userId, role.code(), now);
      }
      events.record(Event.ROLE_CHANGED, user.userId(), tripId, userId);
      return saved;
    });
  }

  /** Mientras está pendiente, un {@code owner} ve el correo verificado de la cuenta. */
  public View proposeLink(CurrentUser user, UUID tripId, UUID userId, int version, UUID memberId) {
    return change(user, tripId, Capability.MEMBERSHIP_LINK, userId, version, (current, now) -> {
      Membership proposed = current.propose(memberId);
      requireUnlinked(tripId, memberId);
      events.record(Event.MEMBER_LINK_PROPOSED, user.userId(), tripId, userId);
      return memberships.save(proposed, user.userId(), now);
    });
  }

  /** Desde aquí la persona ve la ficha, y su correo deja de salir. */
  public View confirmLink(CurrentUser user, UUID tripId, UUID userId, int version, UUID memberId) {
    return change(user, tripId, Capability.MEMBERSHIP_LINK, userId, version, (current, now) ->
        link(user, current.confirm(memberId), Event.MEMBER_LINK_CONFIRMED, now));
  }

  /** No expulsa: conserva el acceso y el rol, sin ficha. */
  public View rejectLink(CurrentUser user, UUID tripId, UUID userId, int version, UUID memberId) {
    return change(user, tripId, Capability.MEMBERSHIP_LINK, userId, version, (current, now) -> {
      Membership rejected = current.reject(memberId);
      events.record(Event.MEMBER_LINK_REJECTED, user.userId(), tripId, userId);
      return memberships.save(rejected, user.userId(), now);
    });
  }

  /** No toca una propuesta pendiente: para eso está rechazarla. */
  public View unlink(CurrentUser user, UUID tripId, UUID userId, int version) {
    return change(user, tripId, Capability.MEMBERSHIP_LINK, userId, version, (current, now) -> {
      if (current.memberId() == null) {
        return current;
      }
      removals.memberUnlinked(tripId, userId, current.memberId(), now);
      events.record(Event.MEMBER_UNLINKED, user.userId(), tripId, userId);
      return memberships.save(current.unlink(), user.userId(), now);
    });
  }

  /** Un {@code owner}, a sí mismo y sin propuesta: nadie tiene que comprobar quién es. */
  public View linkMyself(CurrentUser user, UUID tripId, int version, UUID memberId) {
    return change(user, tripId, Capability.MEMBERSHIP_LINK, user.userId(), version, (current, now) ->
        memberId.equals(current.memberId()) ? current
            : link(user, current.linkTo(memberId), Event.MEMBER_LINKED, now));
  }

  private View change(CurrentUser user, UUID tripId, Capability capability, UUID userId, int version,
      BiFunction<Membership, Instant, Membership> work) {
    return transactions.inTransaction(() -> {
      trips.lock(tripId);
      access.require(user, tripId, capability);
      Membership changed = work.apply(find(tripId, userId, version), clock.instant());
      return views(user, tripId, List.of(changed)).getFirst();
    });
  }

  private Membership find(UUID tripId, UUID userId, int version) {
    Membership found = memberships.find(tripId, userId)
        .orElseThrow(() -> new ProblemException(ProblemCode.RESOURCE_NOT_FOUND));
    if (found.version() != version) {
      throw ProblemException.versionConflict("TripMembership", userId, found.version());
    }
    return found;
  }

  private Membership link(CurrentUser user, Membership linked, Event event, Instant now) {
    requireUnlinked(linked.tripId(), linked.memberId());
    Membership saved = memberships.save(linked, user.userId(), now);
    memberships.clearProposals(linked.tripId(), linked.memberId(), user.userId(), now);
    events.record(event, user.userId(), linked.tripId(), linked.userId());
    return saved;
  }

  private void remove(CurrentUser user, Membership membership, Event event) {
    if (membership.isOwner()) {
      requireAnotherOwner(membership);
    }
    Instant now = clock.instant();
    invitations.revokePendingCreatedBy(membership.tripId(), membership.userId(), user.userId(), now);
    memberships.remove(membership);
    removals.membershipRemoved(membership.tripId(), membership.userId(), now);
    events.record(event, user.userId(), membership.tripId(), membership.userId());
  }

  private void requireAnotherOwner(Membership leaving) {
    if (!memberships.hasOtherOwner(leaving.tripId(), leaving.userId())) {
      throw new ProblemException(ProblemCode.LAST_OWNER_REQUIRED);
    }
  }

  private void requireUnlinked(UUID tripId, UUID memberId) {
    if (memberships.isLinked(tripId, memberId)) {
      throw new ProblemException(ProblemCode.MEMBER_LINK_CHANGED);
    }
  }

  /** El rol se lee otra vez: quien acaba de dejar de ser {@code owner} ya no ve las propuestas. */
  private List<View> views(CurrentUser user, UUID tripId, List<Membership> found) {
    boolean owner = memberships.find(tripId, user.userId()).filter(Membership::isOwner).isPresent();
    var persons = people.find(found.stream().map(Membership::userId).toList());
    return found.stream().map(membership -> {
      var person = persons.get(membership.userId());
      return new View(membership, person.displayName(), membership.userId().equals(user.userId()), owner,
          owner && membership.isLinkPending() ? person.verifiedEmail() : null);
    }).toList();
  }
}
