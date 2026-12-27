package com.serbaros.traveler.tripimport.application;

import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.IdempotencyKeys;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.FileUpload;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.tripimport.application.port.TripImportStore;
import com.serbaros.traveler.tripimport.application.port.TripImportStore.Stored;
import com.serbaros.traveler.tripimport.application.port.TripMembers;
import com.serbaros.traveler.tripimport.domain.TripImport;
import java.time.Instant;
import java.time.InstantSource;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Subida única de un viaje del dispositivo (03, §5): se guarda entero o no se guarda. */
public final class TripImports {

  /**
   * @param replayed la misma petición, repetida
   * @param alreadyInAccount ya era miembro de ese viaje: no se ha cambiado nada
   */
  public record Result(TripImport tripImport, boolean replayed, boolean alreadyInAccount) {}

  private final TripImportStore imports;
  private final TripMembers members;
  private final BundledTrips trips;
  private final List<BundlePart> parts;
  private final BundleFiles files;
  private final BundleBalances balances;
  private final TripAccess access;
  private final IdempotencyKeys keys;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  /** @param parts en el orden en que se guardan */
  public TripImports(TripImportStore imports, TripMembers members, BundledTrips trips, List<BundlePart> parts,
      BundleFiles files, BundleBalances balances, TripAccess access, IdempotencyKeys keys, TransactionRunner transactions,
      InstantSource clock) {
    this.imports = imports;
    this.members = members;
    this.trips = trips;
    this.parts = List.copyOf(parts);
    this.files = files;
    this.balances = balances;
    this.access = access;
    this.keys = keys;
    this.transactions = transactions;
    this.clock = clock;
  }

  /**
   * La membresía se mira siempre primero: el id de un viaje migrado puede ser el de otra persona ({@code D-24}).
   *
   * @param digest SHA-256 de los bytes recibidos, en base64
   * @param netBalances los que calculó el dispositivo, de cada integrante
   */
  public Result store(CurrentUser user, UUID key, String digest, TripBundle bundle, Map<UUID, Long> netBalances) {
    UUID id = bundle.trip().id();
    return transactions.inTransaction(() -> {
      if (members.find(id, user.userId()).isPresent()) {
        return existing(user, id, key, digest);
      }
      Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS); // Como se guarda.
      var repeated = keys.register(
          new IdempotencyKeys.Request(user.userId(), key, "importTrip", digest, id), now);
      if (repeated.isEmpty()) {
        BundleCheck.check(bundle);
        if (trips.add(bundle, user.userId(), now)) {
          return new Result(complete(user, key, digest, bundle, netBalances, now), false, false);
        }
      }
      // Otra petición a la vez pudo haberlo subido mientras esta esperaba.
      if (members.find(id, user.userId()).isPresent()) {
        return existing(user, id, key, digest);
      }
      throw new ProblemException(
          repeated.isPresent() ? ProblemCode.IDEMPOTENT_RESULT_GONE : ProblemCode.IMPORT_NOT_AVAILABLE);
    });
  }

  /** Solo la de quien pregunta: que otra persona subiera el viaje no es asunto suyo. */
  public TripImport get(CurrentUser user, UUID tripId) {
    return transactions.inTransaction(() -> {
      access.require(user, tripId, Capability.TRIP_READ);
      return imports.find(tripId, user.userId())
          .map(stored -> stored.tripImport().waitingFor(files.pending(tripId)))
          .orElseThrow(() -> new ProblemException(ProblemCode.RESOURCE_NOT_FOUND));
    });
  }

  private Result existing(CurrentUser user, UUID id, UUID key, String digest) {
    var mine = imports.find(id, user.userId());
    // También con otra clave: la app sabe así qué adjuntos le faltan por enviar.
    var pending = mine.isPresent() ? files.pending(id) : List.<FileUpload>of();
    if (mine.isPresent() && mine.get().key().equals(key)) {
      if (!mine.get().digest().equals(digest)) {
        throw new ProblemException(ProblemCode.IDEMPOTENCY_KEY_REUSED);
      }
      return new Result(mine.get().tripImport().waitingFor(pending), true, false);
    }
    return new Result(new TripImport(id, pending, List.of(),
        mine.map(stored -> stored.tripImport().createdAt()).orElseGet(clock::instant)), false, true);
  }

  private TripImport complete(CurrentUser user, UUID key, String digest, TripBundle bundle,
      Map<UUID, Long> netBalances, Instant now) {
    UUID id = bundle.trip().id();
    members.own(id, user.userId(), null, now); // Sin ficha: la elige después, con linkMyself.
    files.expect(id, bundle.files(), user.userId(), now);
    parts.forEach(part -> part.store(bundle, user.userId(), now));
    if (!balances.of(user, id).equals(netBalances)) {
      throw new ProblemException(ProblemCode.IMPORT_BALANCE_MISMATCH);
    }
    var done = new TripImport(id, bundle.files(), BundleCheck.notices(bundle), now);
    imports.add(user.userId(), new Stored(done, key, digest), counts(bundle));
    return done;
  }

  private static Map<String, Integer> counts(TripBundle bundle) {
    Map<String, Integer> counts = new LinkedHashMap<>();
    counts.put("members", bundle.trip().members().size());
    counts.put("personalData", bundle.personalData().size());
    counts.put("routes", bundle.plan().routes().size());
    counts.put("bookingItems", bundle.items().size());
    counts.put("agendaEntries", bundle.agendaEntries().size());
    counts.put("experiences", bundle.experiences().size());
    counts.put("payments", bundle.payments().size());
    counts.put("contributions", bundle.fund() == null ? 0 : bundle.fund().contributions().size());
    counts.put("activity", bundle.activity().size());
    counts.put("files", bundle.files().size());
    return counts;
  }
}
