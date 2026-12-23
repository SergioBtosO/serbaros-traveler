package com.serbaros.traveler.agenda.application;

import com.serbaros.traveler.agenda.application.port.AgendaStore;
import com.serbaros.traveler.agenda.domain.AgendaEntry;
import com.serbaros.traveler.agenda.domain.ItemKey;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.Attachments;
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

/** Las entradas escritas a mano. No se anotan en la bitácora, como en la app. */
public final class AgendaEntries {

  /** @param replayed ya estaba creada: es su estado actual */
  public record Created(AgendaEntry entry, boolean replayed) {}

  private final AgendaStore agenda;
  private final Attachments attachments;
  private final TripAccess access;
  private final TripLock lock;
  private final IdempotencyKeys keys;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public AgendaEntries(AgendaStore agenda, Attachments attachments, TripAccess access, TripLock lock,
      IdempotencyKeys keys, TransactionRunner transactions, InstantSource clock) {
    this.agenda = agenda;
    this.attachments = attachments;
    this.access = access;
    this.lock = lock;
    this.keys = keys;
    this.transactions = transactions;
    this.clock = clock;
  }

  public Page<AgendaEntry> list(CurrentUser user, UUID tripId, Page.Position after, int limit) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      return Page.of(agenda.listEntries(tripId, after, limit + 1), limit,
          entry -> new Page.Position(entry.createdAt(), entry.id()));
    });
  }

  public AgendaEntry get(CurrentUser user, UUID tripId, UUID id) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      return find(tripId, id);
    });
  }

  public Created add(CurrentUser user, UUID tripId, UUID key, UUID id, AgendaEntry.Details details) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.AGENDA_EDIT);
      Instant now = clock.instant();
      var repeated = keys.register(new IdempotencyKeys.Request(
          user.userId(), key, "addAgendaEntry", tripId + " " + List.of(id, details), id), now);
      if (repeated.isPresent()) {
        return new Created(agenda.findEntry(tripId, id)
            .orElseThrow(() -> new ProblemException(ProblemCode.IDEMPOTENT_RESULT_GONE)), true);
      }
      if (agenda.findEntry(tripId, id).isPresent()) {
        throw new ProblemException(ProblemCode.ID_ALREADY_EXISTS);
      }
      if (agenda.countEntries(tripId) >= AgendaEntry.MAX_PER_TRIP) {
        throw new ProblemException(ProblemCode.COLLECTION_LIMIT_REACHED);
      }
      return new Created(agenda.addEntry(tripId, new AgendaEntry(id, 0, details, now), user.userId()), false);
    });
  }

  public AgendaEntry update(CurrentUser user, UUID tripId, UUID id, int version, AgendaEntry.Details details) {
    return transactions.inTransaction(() -> {
      AgendaEntry before = open(user, tripId, id, version);
      AgendaEntry after = before.with(details);
      return after.equals(before) ? before : agenda.saveEntry(tripId, after, user.userId(), clock.instant());
    });
  }

  /** Borra también su experiencia: sin la entrada, nadie llegaría a ella. */
  public void remove(CurrentUser user, UUID tripId, UUID id, int version) {
    transactions.inTransaction(() -> {
      open(user, tripId, id, version);
      agenda.findExperience(tripId, ItemKey.entry(id)).ifPresent(experience -> {
        agenda.deleteExperience(tripId, experience.key());
        if (experience.photoFileId() != null) {
          attachments.discard(tripId, experience.photoFileId(), clock.instant());
        }
      });
      agenda.deleteEntry(tripId, id);
      return null;
    });
  }

  private AgendaEntry open(CurrentUser user, UUID tripId, UUID id, int version) {
    lock.lock(tripId);
    access.require(user, tripId, Capability.AGENDA_EDIT);
    AgendaEntry entry = find(tripId, id);
    if (entry.version() != version) {
      throw ProblemException.versionConflict("AgendaEntry", id, entry.version());
    }
    return entry;
  }

  private AgendaEntry find(UUID tripId, UUID id) {
    return agenda.findEntry(tripId, id).orElseThrow(() -> new ProblemException(ProblemCode.RESOURCE_NOT_FOUND));
  }
}
