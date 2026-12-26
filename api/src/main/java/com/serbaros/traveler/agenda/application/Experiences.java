package com.serbaros.traveler.agenda.application;

import com.serbaros.traveler.agenda.application.port.AgendaStore;
import com.serbaros.traveler.agenda.domain.Experience;
import com.serbaros.traveler.agenda.domain.ItemKey;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.Attachments;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.FilePurpose;
import com.serbaros.traveler.shared.domain.FileRef;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.time.InstantSource;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.UnaryOperator;
import java.util.stream.Collectors;

/** Lo que el grupo guarda de cada elemento de la agenda. */
public final class Experiences {

  /** @param photo {@code null} si no tiene */
  public record View(Experience experience, FileRef photo) {}

  /** @param next la última clave entregada, o {@code null} si no hay más */
  public record Listing(List<View> items, ItemKey next) {}

  private final AgendaStore agenda;
  private final Attachments attachments;
  private final TripAccess access;
  private final TripLock lock;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public Experiences(AgendaStore agenda, Attachments attachments, TripAccess access, TripLock lock,
      TransactionRunner transactions, InstantSource clock) {
    this.agenda = agenda;
    this.attachments = attachments;
    this.access = access;
    this.lock = lock;
    this.transactions = transactions;
    this.clock = clock;
  }

  /** También las vacías: llevan la versión que hace falta para cambiarlas. */
  public Listing list(CurrentUser user, UUID tripId, ItemKey after, int limit) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      lock.share(tripId);
      List<Experience> found = agenda.listExperiences(tripId, after, limit + 1);
      List<Experience> items = found.subList(0, Math.min(limit, found.size()));
      var photos = attachments.find(tripId, items.stream().map(Experience::photoFileId).filter(Objects::nonNull)
          .collect(Collectors.toSet()));
      return new Listing(items.stream().map(item -> new View(item, photos.get(item.photoFileId()))).toList(),
          found.size() > limit ? items.getLast().key() : null);
    });
  }

  /** Vacía y sin versión si nadie la ha guardado. */
  public View get(CurrentUser user, UUID tripId, ItemKey key) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      lock.share(tripId);
      return view(tripId, find(tripId, key));
    });
  }

  /** @param version {@code null} si nadie la ha guardado */
  public View update(CurrentUser user, UUID tripId, ItemKey key, Integer version, UnaryOperator<Experience> change) {
    return transactions.inTransaction(() -> {
      lock.lock(tripId);
      access.require(user, tripId, Capability.AGENDA_EDIT);
      Experience before = find(tripId, key);
      Integer current = before.version() == 0 ? null : before.version();
      if (!Objects.equals(current, version)) {
        throw ProblemException.versionConflict("Experience", key.value(), current);
      }
      Experience after = change.apply(before);
      if (current != null && after.equals(before)) {
        return view(tripId, before);
      }
      if (current == null && agenda.countExperiences(tripId) >= Experience.MAX_PER_TRIP) {
        throw new ProblemException(ProblemCode.COLLECTION_LIMIT_REACHED);
      }
      replacePhoto(tripId, before.photoFileId(), after.photoFileId(),
          () -> agenda.saveExperience(tripId, after, user.userId(), clock.instant()));
      return view(tripId, find(tripId, key));
    });
  }

  /** La anterior se borra. @param version {@code null} si nadie la ha guardado */
  public View setPhoto(CurrentUser user, UUID tripId, ItemKey key, Integer version, UUID fileId) {
    return update(user, tripId, key, version, before -> before.withPhoto(fileId));
  }

  public View removePhoto(CurrentUser user, UUID tripId, ItemKey key, int version) {
    return update(user, tripId, key, version, before -> {
      if (before.photoFileId() == null) {
        throw new ProblemException(ProblemCode.RESOURCE_NOT_FOUND);
      }
      return before.withPhoto(null);
    });
  }

  private void replacePhoto(UUID tripId, UUID previous, UUID next, Runnable save) {
    boolean replaced = !Objects.equals(previous, next);
    if (next != null && replaced) {
      attachments.link(tripId, next, FilePurpose.EXPERIENCE_PHOTO);
    }
    save.run();
    if (previous != null && replaced) {
      attachments.discard(tripId, previous, clock.instant());
    }
  }

  private Experience find(UUID tripId, ItemKey key) {
    return agenda.findExperience(tripId, key).orElseGet(() -> Experience.empty(key));
  }

  private View view(UUID tripId, Experience experience) {
    UUID photo = experience.photoFileId();
    return new View(experience, photo == null ? null : attachments.find(tripId, Set.of(photo)).get(photo));
  }
}
