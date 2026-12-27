package com.serbaros.traveler.tripimport.application;

import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.IdempotencyKeys;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.tripimport.application.BundleFiles.FileCopy;
import com.serbaros.traveler.tripimport.application.port.TripMembers;
import java.time.Instant;
import java.time.InstantSource;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Duplicar un viaje (01, §4). S3 no participa en la transacción, así que primero se copian los archivos y después se
 * guarda el viaje, comprobando que mientras tanto no han cambiado.
 */
public final class TripCopies {

  /** @param title {@code null} conserva el del original */
  public record Copy(UUID newId, String title, boolean includePersonalData) {}

  private enum Outcome { CREATED, REPEATED, FILES_CHANGED }

  private static final int ATTEMPTS = 2;

  private final TripMembers members;
  private final BundledTrips trips;
  private final List<BundlePart> parts;
  private final BundleFiles files;
  private final TripAccess access;
  private final TripLock lock;
  private final IdempotencyKeys keys;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  /** @param parts en el orden en que se guardan */
  public TripCopies(TripMembers members, BundledTrips trips, List<BundlePart> parts, BundleFiles files,
      TripAccess access, TripLock lock, IdempotencyKeys keys, TransactionRunner transactions, InstantSource clock) {
    this.members = members;
    this.trips = trips;
    this.parts = List.copyOf(parts);
    this.files = files;
    this.access = access;
    this.lock = lock;
    this.keys = keys;
    this.transactions = transactions;
    this.clock = clock;
  }

  /** @return {@code true} si es una petición repetida: la copia ya se hizo */
  public boolean duplicate(CurrentUser user, UUID tripId, UUID key, Copy copy) {
    var request = new IdempotencyKeys.Request(user.userId(), key, "duplicateTrip",
        Arrays.asList(tripId, copy).toString(), copy.newId());
    for (int attempt = 0; attempt < ATTEMPTS; attempt++) {
      // La clave no se gasta hasta guardar: si falla el almacén, se puede reintentar con la misma.
      List<FileCopy> copies = transactions.inTransaction(() -> {
        access.require(user, tripId, Capability.TRIP_DUPLICATE);
        Instant now = clock.instant();
        return keys.find(request, now).isPresent() ? null : files.prepare(tripId, user.userId(), now);
      });
      if (copies == null) {
        return true;
      }
      files.copy(copies);
      Outcome outcome = transactions.inTransaction(() -> store(user, tripId, request, copy, copies));
      if (outcome != Outcome.FILES_CHANGED) {
        return outcome == Outcome.REPEATED;
      }
    }
    throw new ProblemException(ProblemCode.STORAGE_UNAVAILABLE);
  }

  private Outcome store(CurrentUser user, UUID tripId, IdempotencyKeys.Request request, Copy copy,
      List<FileCopy> copies) {
    lock.share(tripId);
    access.require(user, tripId, Capability.TRIP_DUPLICATE);
    if (!files.areCurrent(tripId, copies)) {
      return Outcome.FILES_CHANGED;
    }
    Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS); // Como se guarda.
    if (keys.register(request, now).isPresent()) {
      return Outcome.REPEATED;
    }
    var mine = members.find(tripId, user.userId()).orElseThrow();
    TripBundle original = read(user, tripId, copy.includePersonalData(), mine);
    TripBundle bundle = BundleCopy.of(original, copy.newId(), copy.title(), copies.stream()
        .collect(Collectors.toMap(file -> file.original().fileId(), FileCopy::fileId)), now);
    if (!trips.add(bundle, user.userId(), now)) {
      throw new ProblemException(ProblemCode.ID_ALREADY_EXISTS);
    }
    members.own(copy.newId(), user.userId(), sameMember(original, bundle, mine.memberId()), now);
    files.store(copy.newId(), copies, user.userId(), now);
    parts.forEach(part -> part.store(bundle, user.userId(), now));
    return Outcome.CREATED;
  }

  /** Los datos personales de los demás solo los copia un {@code owner} ({@code D-89}). */
  private TripBundle read(CurrentUser user, UUID tripId, boolean includePersonalData, TripMembers.Membership mine) {
    var trip = trips.read(tripId);
    Set<UUID> people = !includePersonalData ? Set.of()
        : mine.owner() ? trip.members().stream().map(TripBundle.Member::id).collect(Collectors.toSet())
        : mine.memberId() == null ? Set.of() : Set.of(mine.memberId());
    var draft = new BundleDraft();
    parts.forEach(part -> part.read(tripId, user.userId(), draft));
    return draft.with(trip, trips.readPersonalData(tripId, people));
  }

  /** Quien duplica sigue siendo el mismo integrante en la copia, o {@code null} si no lo era. */
  private static UUID sameMember(TripBundle original, TripBundle copy, UUID memberId) {
    var members = original.trip().members();
    for (int index = 0; index < members.size(); index++) {
      if (members.get(index).id().equals(memberId)) {
        return copy.trip().members().get(index).id();
      }
    }
    return null;
  }
}
