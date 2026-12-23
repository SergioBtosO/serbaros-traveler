package com.serbaros.traveler.bookings.domain;

import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Los integrantes del viaje y en qué paradas de la ruta de agenda está cada uno.
 *
 * @param members en orden de alta, con los de baja
 * @param stops la ruta de agenda, en orden
 */
public record People(List<Person> members, int membersMin, List<UUID> stops) {

  /** @param joinStopId {@code null} o fuera de la ruta: desde el principio (RN-18) */
  public record Person(UUID id, boolean active, boolean confirmed, UUID joinStopId, UUID leaveStopId) {}

  /** @param memberIds vacío si el viaje no tiene integrantes: se cuenta el mínimo del viaje */
  record Group(int size, List<UUID> memberIds) {}

  private static final String ID = "([0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12})";
  private static final Pattern LODGING = Pattern.compile("lodging_" + ID);
  private static final Pattern LEG = Pattern.compile("transport_" + ID + "_" + ID);

  static String lodgingKey(UUID stop) {
    return "lodging_" + stop;
  }

  static String legKey(UUID from, UUID to) {
    return "transport_" + from + "_" + to;
  }

  /** Con lo que se reparte al guardar un formulario: no mira la ruta. */
  People withoutRoute() {
    return new People(members, membersMin, List.of());
  }

  Optional<UUID> firstActive() {
    return active().map(Person::id).findFirst();
  }

  private Stream<Person> active() {
    return members.stream().filter(Person::active);
  }

  /**
   * Quienes cuentan en esas paradas ({@code D-18}): los confirmados que están en todas o, si no hay, los que
   * están. Vacío si no hay nadie.
   */
  Optional<Group> presentAt(UUID... stopIds) {
    if (active().findAny().isEmpty()) {
      return Optional.of(new Group(Math.max(1, membersMin), List.of()));
    }
    List<Person> here = active().filter(person -> Arrays.stream(stopIds).allMatch(stop -> isAt(person, stop))).toList();
    if (here.isEmpty()) {
      return Optional.empty();
    }
    List<Person> confirmed = here.stream().filter(Person::confirmed).toList();
    List<UUID> chosen = (confirmed.isEmpty() ? here : confirmed).stream().map(Person::id).toList();
    return Optional.of(new Group(chosen.size(), chosen));
  }

  /** Si la parada donde deja la ruta no está después de donde se une, sigue hasta el final. */
  private boolean isAt(Person person, UUID stop) {
    int index = stops.indexOf(stop);
    int join = person.joinStopId() == null ? 0 : Math.max(0, stops.indexOf(person.joinStopId()));
    int leave = person.leaveStopId() == null ? -1 : stops.indexOf(person.leaveStopId());
    return index >= join && (leave < join || index <= leave);
  }

  /** Entre quiénes se reparte una partida prevista: los elegidos, los presentes, los guardados o todos. */
  List<UUID> planned(BookingDetails details, String sourceKey) {
    List<UUID> stored = details.participants().memberIds();
    if (details.participants().mode() == Participants.Mode.MANUAL && !stored.isEmpty()) {
      return stored;
    }
    if (details.participants().mode() == Participants.Mode.AUTO) {
      List<UUID> present = present(sourceKey);
      if (!present.isEmpty()) {
        return present;
      }
    }
    List<UUID> active = active().map(Person::id).toList();
    List<UUID> saved = stored.stream().filter(active::contains).toList();
    return saved.isEmpty() ? active : saved;
  }

  /** Entre quiénes se reparte un gasto real: los guardados o, si no hay, todos, también los de baja. */
  public List<UUID> actual(BookingDetails details) {
    List<UUID> stored = details.participants().memberIds();
    return stored.isEmpty() ? members.stream().map(Person::id).toList() : stored;
  }

  private List<UUID> present(String sourceKey) {
    if (sourceKey == null) {
      return List.of();
    }
    var lodging = LODGING.matcher(sourceKey);
    var leg = LEG.matcher(sourceKey);
    UUID[] at = lodging.matches() ? new UUID[] {UUID.fromString(lodging.group(1))}
        : leg.matches() ? new UUID[] {UUID.fromString(leg.group(1)), UUID.fromString(leg.group(2))} : null;
    return at == null || !stops.containsAll(List.of(at)) ? List.of()
        : presentAt(at).map(Group::memberIds).orElse(List.of());
  }

  /**
   * Quien está de baja conserva lo que ya tenía, pero no entra en nada nuevo ({@code D-16}).
   *
   * @param before {@code null} en un alta
   */
  void checkAssignments(BookingDetails details, BookingItem before) {
    Map<UUID, Boolean> known = members.stream().collect(Collectors.toMap(Person::id, Person::active));
    UUID payer = details.payer().memberId();
    List<UUID> participants = details.participants().memberIds();
    if (payer != null && !known.containsKey(payer) || !known.keySet().containsAll(participants)) {
      throw new ProblemException(ProblemCode.REFERENCE_INVALID);
    }
    if (payer != null && !known.get(payer)
        && (before == null || !payer.equals(before.details().payer().memberId()))) {
      throw new ProblemException(ProblemCode.BOOKING_PAYER_INACTIVE);
    }
    List<UUID> already = before == null ? List.of()
        : before.details().isActual() ? actual(before.details()) : before.details().participants().memberIds();
    if (participants.stream().anyMatch(member -> !known.get(member) && !already.contains(member))) {
      throw new ProblemException(ProblemCode.BOOKING_PARTICIPANT_INACTIVE);
    }
  }
}
