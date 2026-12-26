package com.serbaros.traveler.tripimport.application;

import com.serbaros.traveler.shared.domain.ExpenseSplit;
import com.serbaros.traveler.tripimport.application.TripBundle.Contribution;
import com.serbaros.traveler.tripimport.application.TripBundle.Journey;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.IntStream;

/**
 * El mismo viaje con otros ids (C7). Todas las referencias se cambian aquí: ningún módulo sabe que es una copia.
 *
 * <p>Las listas se ordenan por fecha de alta y, si coincide, por id. Con ids nuevos ese orden se perdería, así que
 * cada elemento lleva un microsegundo más que el anterior.
 */
final class BundleCopy {

  private static final Pattern ID = Pattern.compile("[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}");

  private final Map<UUID, UUID> ids = new HashMap<>();
  private final Set<UUID> present = new HashSet<>();
  private final Map<UUID, UUID> files;
  private final Instant now;

  private BundleCopy(Map<UUID, UUID> files, Instant now) {
    this.files = new HashMap<>(files); // Admite preguntar por null.
    this.now = now;
  }

  /**
   * @param title {@code null} conserva el del original
   * @param files la copia de cada archivo. El que no esté no se ha copiado: su referencia y su nombre se vacían
   */
  static TripBundle of(TripBundle original, UUID newId, String title, Map<UUID, UUID> files, Instant now) {
    return new BundleCopy(files, now).copy(original, newId, title);
  }

  private TripBundle copy(TripBundle original, UUID newId, String title) {
    var trip = original.trip();
    var plan = original.plan();
    trip.members().forEach(member -> register(member.id()));
    trip.origins().forEach(origin -> register(origin.id()));
    plan.routes().forEach(route -> {
      register(route.id());
      route.stops().forEach(stop -> register(stop.id()));
    });
    original.items().forEach(item -> register(item.id()));
    original.agendaEntries().forEach(entry -> register(entry.id()));

    var fund = original.fund();
    return new TripBundle(copy(trip, newId, title),
        original.personalData().stream().map(data -> new TripBundle.PersonalData(known(data.memberId()),
            data.birthDate(), data.document(), data.city(), data.country(), data.phone(), data.email())).toList(),
        new TripBundle.Plan(known(plan.agendaRouteId()), known(plan.editingRouteId()),
            plan.routes().stream().map(this::copy).toList(), plan.countries(), plan.budgetTier(),
            plan.displayCurrency(), plan.style()),
        original.gate(), inOrder(original.items(), this::copy), inOrder(original.agendaEntries(), this::copy),
        original.experiences().stream().map(this::copy).filter(Objects::nonNull).toList(),
        inOrder(original.payments(), this::copy),
        fund == null ? null : new TripBundle.Fund(fund.closed(), fund.contributions().stream().map(this::copy).toList(),
            null),
        original.rates(), List.of(), List.of());
  }

  private TripBundle.TripData copy(TripBundle.TripData trip, UUID newId, String title) {
    return new TripBundle.TripData(newId, now, title == null ? trip.title() : title, trip.startDate(), trip.endDate(),
        trip.membersMin(), trip.membersMax(), trip.baseCurrency(), trip.goalScope(), trip.goal(),
        files.get(trip.coverFileId()), trip.fields(),
        trip.members().stream().map(member -> new TripBundle.Member(known(member.id()), member.name(), member.role(),
            member.status(), member.color(), member.livesIn(), known(member.originId()), copy(member.journey()),
            member.returnTo())).toList(),
        trip.origins().stream().map(origin -> new TripBundle.Origin(known(origin.id()), origin.name(),
            origin.countryName(), origin.point(), copy(origin.journey()))).toList(),
        trip.groups().stream().map(group -> new TripBundle.Group(fresh(group.id()), group.name(), group.types(),
            group.memberIds().stream().map(this::known).toList())).toList());
  }

  private Journey copy(Journey journey) {
    return new Journey(known(journey.joinStopId()), known(journey.leaveStopId()), journey.arrivalMode(),
        journey.departureMode());
  }

  private TripBundle.Route copy(TripBundle.Route route) {
    return new TripBundle.Route(known(route.id()), route.name(), now, route.stops().stream().map(stop ->
        new TripBundle.Stop(known(stop.id()), stop.placeName(), stop.countryKey(), stop.countryNameEs(),
            stop.countryNameEn(), stop.point(), stop.nights(), stop.transportFromPrev(), stop.connectedFromPrev(),
            stop.lodging(), stop.food(), stop.leg(), stop.paint())).toList());
  }

  /** El hueco de la ruta que cubre sigue siendo el mismo, aunque su parada ya no exista: la sincronización lo mira. */
  private TripBundle.Item copy(TripBundle.Item item, Instant createdAt) {
    var source = item.source();
    UUID receipt = files.get(item.receiptFileId());
    return new TripBundle.Item(known(item.id()), createdAt, item.category(), item.direction(), item.title(),
        item.status(), item.cost(), item.payerKind(), known(item.payerId()), item.participantsMode(),
        item.participants().stream().map(this::known).toList(),
        new ExpenseSplit(item.split().kind(), item.split().entries().stream()
            .map(entry -> new ExpenseSplit.Entry(known(entry.memberId()), entry.weight())).toList()),
        item.startDate(), item.endDate(), item.location(), item.code(), item.url(), item.notes(),
        known(item.routeStopRef()),
        item.sourceKey() == null ? null
            : ID.matcher(item.sourceKey()).replaceAll(id -> fresh(UUID.fromString(id.group())).toString()),
        source == null ? null : new TripBundle.Source(source.kind(), fresh(source.routeId()), fresh(source.stopId()),
            source.fromStopId() == null ? null : fresh(source.fromStopId())),
        item.manuallyEdited(), item.appliedRate(), name(item.receiptFileId(), item.receiptName()), receipt);
  }

  private TripBundle.AgendaEntry copy(TripBundle.AgendaEntry entry, Instant createdAt) {
    return new TripBundle.AgendaEntry(known(entry.id()), createdAt, entry.date(), entry.time(), entry.type(),
        entry.title(), entry.location(), entry.notes());
  }

  /** {@code null} si era de algo que ya no está en el viaje. */
  private TripBundle.Experience copy(TripBundle.Experience experience) {
    if (ID.matcher(experience.key()).results().anyMatch(id -> !present.contains(UUID.fromString(id.group())))) {
      return null;
    }
    return new TripBundle.Experience(
        ID.matcher(experience.key()).replaceAll(id -> known(UUID.fromString(id.group())).toString()), now,
        experience.done(), experience.rating(), experience.review(), files.get(experience.photoFileId()));
  }

  private TripBundle.Payment copy(TripBundle.Payment payment, Instant createdAt) {
    return new TripBundle.Payment(UUID.randomUUID(), createdAt, known(payment.from()), known(payment.to()),
        payment.amount(), payment.type(), payment.date(), payment.method(), payment.notes(), payment.appliedRate(),
        files.get(payment.receiptFileId()), name(payment.receiptFileId(), payment.receiptName()));
  }

  private Contribution copy(Contribution contribution) {
    return new Contribution(UUID.randomUUID(), known(contribution.memberId()), contribution.amount(),
        contribution.date(), contribution.method(), contribution.notes(), contribution.amountEur(),
        contribution.appliedRate(), contribution.status(), contribution.origin());
  }

  /** El nombre de un recibo que no se ha copiado no dice nada. */
  private String name(UUID receipt, String name) {
    return receipt != null && !files.containsKey(receipt) ? "" : name;
  }

  /** Algo que está en el viaje. */
  private void register(UUID id) {
    present.add(id);
    fresh(id);
  }

  /** Siempre el mismo para cada id, también si ya no está en el viaje. */
  private UUID fresh(UUID id) {
    return ids.computeIfAbsent(id, old -> UUID.randomUUID());
  }

  /** {@code null} si no está en el viaje: una referencia blanda rota (02, §9). */
  private UUID known(UUID id) {
    return present.contains(id) ? ids.get(id) : null;
  }

  private interface Copier<T> {
    T copy(T original, Instant createdAt);
  }

  private <T> List<T> inOrder(List<T> originals, Copier<T> copier) {
    return IntStream.range(0, originals.size())
        .mapToObj(index -> copier.copy(originals.get(index), now.plus(index, ChronoUnit.MICROS))).toList();
  }
}
