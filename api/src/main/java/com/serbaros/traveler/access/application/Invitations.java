package com.serbaros.traveler.access.application;

import com.serbaros.traveler.access.application.port.AccessEvents;
import com.serbaros.traveler.access.application.port.AccessEvents.Event;
import com.serbaros.traveler.access.application.port.InvitationStore;
import com.serbaros.traveler.access.application.port.MembershipStore;
import com.serbaros.traveler.access.application.port.People;
import com.serbaros.traveler.access.application.port.TripTitles;
import com.serbaros.traveler.access.domain.Invitation;
import com.serbaros.traveler.access.domain.Membership;
import com.serbaros.traveler.access.domain.Role;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.Secrets;
import com.serbaros.traveler.shared.application.port.IdempotencyKeys;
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

/**
 * Invitaciones de un solo uso (07, §5). Caducada, usada, revocada o inexistente dan la misma respuesta.
 * Aceptar no vincula la ficha: solo la propone.
 */
public final class Invitations {

  /** @param expired se calcula al leer: no se guarda */
  public record View(Invitation invitation, boolean expired) {}

  /** @param token {@code null} en una repetición: solo se entrega una vez */
  public record Created(View invitation, String token, boolean replayed) {}

  /** @param existingTripId con valor si quien pregunta ya es miembro */
  public record Preview(String tripTitle, String invitedBy, Role role, Instant expiresAt, UUID existingTripId) {}

  private final InvitationStore invitations;
  private final MembershipStore memberships;
  private final People people;
  private final TripTitles titles;
  private final TripAccess access;
  private final TripLock trips;
  private final IdempotencyKeys keys;
  private final AccessEvents events;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public Invitations(InvitationStore invitations, MembershipStore memberships, People people, TripTitles titles,
      TripAccess access, TripLock trips, IdempotencyKeys keys, AccessEvents events,
      TransactionRunner transactions, InstantSource clock) {
    this.invitations = invitations;
    this.memberships = memberships;
    this.people = people;
    this.titles = titles;
    this.access = access;
    this.trips = trips;
    this.keys = keys;
    this.events = events;
    this.transactions = transactions;
    this.clock = clock;
  }

  public Page<View> list(CurrentUser user, UUID tripId, Page.Position after, int limit) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.MEMBERSHIP_MANAGE);
      var page = Page.of(invitations.list(tripId, after, limit + 1), limit,
          invitation -> new Page.Position(invitation.createdAt(), invitation.id()));
      return page.with(page.items().stream().map(this::view).toList());
    });
  }

  /** Bloquea el viaje: así no se cuela una mientras se expulsa a quien la crea ({@code D-115}). */
  public Created create(CurrentUser user, UUID tripId, UUID key, UUID id, Role role, UUID memberId) {
    return transactions.inTransaction(() -> {
      trips.lock(tripId);
      access.require(user, tripId, Capability.MEMBERSHIP_MANAGE);
      Instant now = clock.instant();
      var repeated = keys.register(new IdempotencyKeys.Request(user.userId(), key, "createInvitation",
          tripId + " " + id + " " + role + " " + memberId, id), now);
      if (repeated.isPresent()) {
        return new Created(view(invitations.find(tripId, repeated.get())
            .orElseThrow(() -> new ProblemException(ProblemCode.IDEMPOTENT_RESULT_GONE))), null, true);
      }
      if (invitations.find(tripId, id).isPresent()) {
        throw new ProblemException(ProblemCode.ID_ALREADY_EXISTS);
      }
      if (memberId != null && memberships.isLinked(tripId, memberId)) {
        throw new ProblemException(ProblemCode.MEMBER_LINK_CHANGED);
      }
      String token = Secrets.create();
      Invitation created = invitations.add(
          Invitation.create(tripId, id, role, memberId, user.userId(), now), Secrets.hash(token));
      events.record(Event.INVITATION_CREATED, user.userId(), tripId, id);
      return new Created(view(created), token, false);
    });
  }

  /** No expulsa a quien ya la aceptó. Revocar una usada o revocada no cambia nada. */
  public void revoke(CurrentUser user, UUID tripId, UUID id, int version) {
    transactions.inTransaction(() -> {
      trips.lock(tripId);
      access.require(user, tripId, Capability.MEMBERSHIP_MANAGE);
      Invitation found = invitations.find(tripId, id)
          .orElseThrow(() -> new ProblemException(ProblemCode.RESOURCE_NOT_FOUND));
      if (found.version() != version) {
        throw ProblemException.versionConflict("TripInvitation", id, found.version());
      }
      if (found.state() == Invitation.State.PENDING) {
        invitations.revoke(found, user.userId(), clock.instant());
        events.record(Event.INVITATION_REVOKED, user.userId(), tripId, id);
      }
      return null;
    });
  }

  /** No la gasta. Quien ya es miembro la ve aunque ya no valga: la app le abre el viaje. */
  public Preview preview(CurrentUser user, String token) {
    return transactions.inTransaction(() -> {
      Invitation found = findByToken(token);
      boolean member = memberships.find(found.tripId(), user.userId()).isPresent();
      if (!member && !found.isUsable(clock.instant())) {
        throw notValid();
      }
      var inviter = found.createdBy() == null ? null
          : people.find(List.of(found.createdBy())).get(found.createdBy());
      return new Preview(titles.title(found.tripId()).orElseThrow(Invitations::notValid),
          inviter == null ? null : inviter.displayName(), found.role(), found.expiresAt(),
          member ? found.tripId() : null);
    });
  }

  /**
   * Quien ya es miembro recibe su membresía actual y no gasta la invitación, ni cambia de rol. Así un corte
   * de red al aceptar no deja a nadie fuera.
   */
  public Membership accept(CurrentUser user, String token) {
    return transactions.inTransaction(() -> {
      Invitation found = findByToken(token);
      trips.lock(found.tripId());
      var mine = memberships.find(found.tripId(), user.userId());
      if (mine.isPresent()) {
        return mine.get();
      }
      Instant now = clock.instant();
      Invitation accepted = invitations.accept(found, user.userId(), now).orElseThrow(Invitations::notValid);
      UUID member = accepted.memberId();
      boolean free = member != null && !memberships.isLinked(accepted.tripId(), member);
      Membership joined = memberships.add(new Membership(accepted.tripId(), user.userId(), 1, accepted.role(),
          null, free ? member : null, now));
      events.record(Event.INVITATION_ACCEPTED, user.userId(), accepted.tripId(), accepted.id());
      return joined;
    });
  }

  private Invitation findByToken(String token) {
    return invitations.findByToken(Secrets.hash(token)).orElseThrow(Invitations::notValid);
  }

  private View view(Invitation invitation) {
    return new View(invitation, invitation.isExpired(clock.instant()));
  }

  private static ProblemException notValid() {
    return new ProblemException(ProblemCode.INVITATION_NOT_VALID);
  }
}
