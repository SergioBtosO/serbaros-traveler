package com.serbaros.traveler.tripimport.application;

import com.serbaros.traveler.shared.domain.AppliedRate;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.FilePurpose;
import com.serbaros.traveler.shared.domain.FileUpload;
import com.serbaros.traveler.shared.domain.Names;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.tripimport.application.TripBundle.Contribution;
import com.serbaros.traveler.tripimport.application.TripBundle.Item;
import com.serbaros.traveler.tripimport.application.TripBundle.Journey;
import com.serbaros.traveler.tripimport.application.TripBundle.Payment;
import com.serbaros.traveler.tripimport.application.TripBundle.Stop;
import com.serbaros.traveler.tripimport.domain.ImportNotice;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.BiConsumer;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Que el paquete cuadre por dentro: ids sin repetir y referencias que existen. Los datos incoherentes de la Beta los
 * arregla la app antes de subir (03, §5); si alguno llega, no se guarda nada.
 *
 * <p>Las referencias a paradas son blandas (02, §9): si están rotas, solo se avisa ({@code D-115}).
 */
final class BundleCheck {

  private static final int MAX_ACTIVE_MEMBERS = 99;
  private static final String INACTIVE = "inactive";
  private static final String ORIGIN = "origin";
  private static final String MEMBER = "member";
  private static final String MANUAL = "manual";

  private BundleCheck() {}

  /** @throws ProblemException {@code IMPORT_BUNDLE_INCONSISTENT} o {@code TRIP_MEMBERS_LIMIT} */
  static void check(TripBundle bundle) {
    var trip = bundle.trip();
    Set<UUID> members = unique(trip.members(), TripBundle.Member::id);
    if (trip.members().stream().filter(member -> !member.status().equals(INACTIVE)).count() > MAX_ACTIVE_MEMBERS) {
      throw new ProblemException(ProblemCode.TRIP_MEMBERS_LIMIT);
    }
    require(trip.membersMin() <= trip.membersMax() && inOrder(trip.startDate(), trip.endDate()));
    Set<UUID> origins = unique(trip.origins(), TripBundle.Origin::id);
    unique(trip.origins(), origin -> Names.key(origin.name()));
    require(trip.members().stream().allMatch(member ->
        member.livesIn().equals(ORIGIN) ? origins.contains(member.originId()) : member.originId() == null));
    unique(trip.groups(), TripBundle.Group::id);
    trip.groups().forEach(group -> require(members.containsAll(unique(group.memberIds(), Function.identity()))));
    require(members.containsAll(unique(bundle.personalData(), TripBundle.PersonalData::memberId)));

    var plan = bundle.plan();
    Set<UUID> routes = unique(plan.routes(), TripBundle.Route::id);
    require(routes.contains(plan.agendaRouteId()) && routes.contains(plan.editingRouteId()));
    unique(stops(bundle).toList(), Stop::id);
    unique(plan.countries(), TripBundle.Country::key);
    unique(bundle.gate().checklist(), TripBundle.Task::id);

    unique(bundle.items(), Item::id);
    bundle.items().forEach(item -> check(item, members));
    unique(bundle.agendaEntries(), TripBundle.AgendaEntry::id);
    unique(bundle.experiences(), TripBundle.Experience::key);
    unique(bundle.payments(), Payment::id);
    bundle.payments().forEach(payment -> require(members.contains(payment.from()) && members.contains(payment.to())
        && !payment.from().equals(payment.to()) && payment.appliedRate().from() == payment.amount().currency()));
    if (bundle.fund() != null) {
      unique(bundle.fund().contributions(), Contribution::id);
      bundle.fund().contributions().forEach(contribution -> check(contribution, members));
    }
    unique(bundle.activity(), TripBundle.Activity::id);
    // Los adjuntos elegidos: cada uno se cita una vez, en el sitio de su «purpose». Los demás no se citan (D-144).
    unique(bundle.files(), FileUpload::fileId);
    Map<UUID, FilePurpose> cited = new HashMap<>();
    files(bundle, (fileId, purpose) -> require(cited.put(fileId, purpose) == null));
    require(cited.equals(bundle.files().stream()
        .collect(Collectors.toMap(FileUpload::fileId, FileUpload::purpose))));
  }

  static List<ImportNotice> notices(TripBundle bundle) {
    List<ImportNotice> notices = new ArrayList<>();
    if (bundle.fund() != null && bundle.fund().orphans() != null) {
      var orphans = bundle.fund().orphans();
      notices.add(new ImportNotice(
          ImportNotice.Code.LEGACY_FUND_ORPHANS, orphans.count(), orphans.amountEur().amountMinor()));
    }
    Set<UUID> stops = stops(bundle).map(Stop::id).collect(Collectors.toSet());
    var journeys = Stream.concat(bundle.trip().members().stream().map(TripBundle.Member::journey),
        bundle.trip().origins().stream().map(TripBundle.Origin::journey));
    long broken = Stream.concat(
            journeys.flatMap(BundleCheck::stops), bundle.items().stream().map(Item::routeStopRef))
        .filter(stop -> stop != null && !stops.contains(stop)).count();
    if (broken > 0) {
      notices.add(new ImportNotice(ImportNotice.Code.STOP_REFERENCES_BROKEN, (int) broken, null));
    }
    return notices;
  }

  private static void check(Item item, Set<UUID> members) {
    require(item.payerKind().equals(MEMBER) ? members.contains(item.payerId()) : item.payerId() == null);
    require(members.containsAll(unique(item.participants(), Function.identity())));
    require(item.split().entries().isEmpty() || item.participantsMode().equals(MANUAL));
    require(inOrder(item.startDate(), item.endDate()));
    require(item.appliedRate() == null || item.appliedRate().from() == item.cost().currency());
    try {
      item.split().check(item.cost().amountMinor(), item.participants());
    } catch (ProblemException invalid) {
      throw new ProblemException(ProblemCode.IMPORT_BUNDLE_INCONSISTENT);
    }
  }

  /** Su valor en EUR se copia, pero ninguna suma puede salirse de lo que admite el contrato. */
  private static void check(Contribution contribution, Set<UUID> members) {
    require(members.contains(contribution.memberId())
        && contribution.appliedRate().from() == contribution.amount().currency()
        && contribution.amountEur().currency() == Currency.EUR
        && contribution.amountEur().amountMinor() <= AppliedRate.MAX_EUR_MINOR);
  }

  private static Stream<Stop> stops(TripBundle bundle) {
    return bundle.plan().routes().stream().flatMap(route -> route.stops().stream());
  }

  private static Stream<UUID> stops(Journey journey) {
    return Stream.of(journey.joinStopId(), journey.leaveStopId());
  }

  private static void files(TripBundle bundle, BiConsumer<UUID, FilePurpose> citation) {
    BiConsumer<UUID, FilePurpose> present = (fileId, purpose) -> {
      if (fileId != null) {
        citation.accept(fileId, purpose);
      }
    };
    present.accept(bundle.trip().coverFileId(), FilePurpose.COVER);
    bundle.items().forEach(item -> present.accept(item.receiptFileId(), FilePurpose.BOOKING_RECEIPT));
    bundle.payments().forEach(payment -> present.accept(payment.receiptFileId(), FilePurpose.PAYMENT_RECEIPT));
    bundle.experiences().forEach(item -> present.accept(item.photoFileId(), FilePurpose.EXPERIENCE_PHOTO));
  }

  private static boolean inOrder(LocalDate start, LocalDate end) {
    return start == null || end == null || !end.isBefore(start);
  }

  private static <T, K> Set<K> unique(Collection<T> items, Function<T, K> key) {
    Set<K> keys = new HashSet<>();
    items.forEach(item -> require(keys.add(key.apply(item))));
    return keys;
  }

  private static void require(boolean consistent) {
    if (!consistent) {
      throw new ProblemException(ProblemCode.IMPORT_BUNDLE_INCONSISTENT);
    }
  }
}
