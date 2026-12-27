package com.serbaros.traveler.trips.domain;

import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.Names;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.IntStream;

/**
 * El viaje, su gente, sus orígenes y sus subgrupos: todo comparte una versión. Es inmutable: cada orden
 * devuelve otro, igual al anterior si no cambia nada. Los datos personales no están aquí.
 *
 * @param coverFileId {@code null} si no tiene portada
 */
public record Trip(UUID id, int version, TripDefinition definition, BudgetGoal budgetGoal, UUID coverFileId,
    MemberFields fieldsConfig, List<Member> members, List<Origin> origins, List<Group> groups,
    Instant createdAt, Instant updatedAt) {

  /** @param conversion {@code null} si la meta no cambió de moneda */
  public record Redefined(Trip trip, GoalConversion conversion) {}

  /** La meta, convertida a la nueva moneda base ({@code D-33}). */
  public record GoalConversion(Money from, Money to, String ratesVersion) {}

  /** @param groupId el resultante: el que ya existía si se fusionaron */
  public record SavedGroup(Trip trip, UUID groupId, boolean merged) {}

  private static final int MAX_ACTIVE_MEMBERS = 99;
  private static final int MAX_MEMBERS = 500;
  private static final int MAX_ORIGINS = 50;
  private static final int MAX_GROUPS = 50;

  public Trip {
    members = List.copyOf(members);
    origins = List.copyOf(origins);
    groups = List.copyOf(groups);
  }

  public static Trip create(UUID id, TripDefinition definition, BudgetGoal goal, Instant now) {
    definition.requireValid();
    return new Trip(id, 1, definition, goal, null, MemberFields.NONE_REQUIRED, List.of(), List.of(), List.of(),
        now, now);
  }

  /** Una meta en la moneda base anterior se convierte; en otra, elegida a propósito, se conserva. */
  public Redefined redefine(TripDefinition changed) {
    changed.requireValid();
    Currency base = changed.baseCurrency();
    if (budgetGoal == null || base == definition.baseCurrency()
        || budgetGoal.amount().currency() != definition.baseCurrency()) {
      return new Redefined(with(changed, budgetGoal), null);
    }
    try {
      Money converted = budgetGoal.amount().convertTo(base);
      return new Redefined(
          with(changed, converted.amountMinor() == 0 ? null : new BudgetGoal(budgetGoal.scope(), converted)),
          new GoalConversion(budgetGoal.amount(), converted, Currency.RATES_VERSION));
    } catch (ArithmeticException tooLarge) {
      throw new ProblemException(ProblemCode.TRIP_DEFINITION_INVALID);
    }
  }

  public Trip withGoal(BudgetGoal goal) {
    return with(definition, goal);
  }

  /** @param fileId {@code null} la quita */
  public Trip withCover(UUID fileId) {
    return new Trip(id, version, definition, budgetGoal, fileId, fieldsConfig, members, origins, groups, createdAt,
        updatedAt);
  }

  public Trip asking(MemberFields fields) {
    return new Trip(id, version, definition, budgetGoal, coverFileId, fields, members, origins, groups, createdAt,
        updatedAt);
  }

  public Optional<Member> member(UUID memberId) {
    return members.stream().filter(member -> member.id().equals(memberId)).findFirst();
  }

  /** Va al final: el orden decide quién recibe el céntimo sobrante. */
  public Trip add(Member member) {
    requireRoomForOneMore();
    if (members.size() >= MAX_MEMBERS) {
      throw new ProblemException(ProblemCode.TRIP_MEMBERS_LIMIT);
    }
    requireResidence(member.livesIn());
    var all = new ArrayList<>(members);
    all.add(member);
    return with(all, origins, groups).admittingEveryone();
  }

  /** No cambia su estado. */
  public Trip update(UUID memberId, String name, MemberRole role, String color, Residence livesIn,
      Itinerary itinerary) {
    Member current = find(memberId);
    requireResidence(livesIn);
    return replace(new Member(memberId, name, role, current.status(), color, livesIn, itinerary));
  }

  /** También reactiva a alguien de baja ({@code D-32}). */
  public Trip setStatus(UUID memberId, Member.Status status) {
    Member current = find(memberId);
    if (current.status() != Member.Status.INACTIVE || status == Member.Status.INACTIVE) {
      return replace(current.with(status));
    }
    requireRoomForOneMore();
    return replace(current.with(status)).admittingEveryone();
  }

  /** Sale también de sus grupos: los que se vacían desaparecen y los que quedan iguales se fusionan. */
  public Trip remove(UUID memberId) {
    find(memberId);
    List<Group> remaining = new ArrayList<>();
    for (Group group : groups) {
      Group reduced = group.without(memberId);
      if (!reduced.memberIds().isEmpty()) {
        int twin = twinOf(reduced, remaining);
        if (twin < 0) {
          remaining.add(reduced);
        } else {
          remaining.set(twin, remaining.get(twin).withTypesOf(reduced));
        }
      }
    }
    return with(members.stream().filter(member -> !member.id().equals(memberId)).toList(), origins, remaining);
  }

  /** Crea o cambia un grupo. Si otro tiene las mismas personas, le suma los tipos y queda solo ese (RN-19). */
  public SavedGroup save(Group group) {
    if (!members.stream().map(Member::id).toList().containsAll(group.memberIds())) {
      throw new ProblemException(ProblemCode.REFERENCE_INVALID);
    }
    List<Group> others = new ArrayList<>(groups);
    others.removeIf(other -> other.id().equals(group.id()));
    int twin = twinOf(group, others);
    if (twin >= 0) {
      Group merged = others.get(twin).withTypesOf(group);
      others.set(twin, merged);
      return new SavedGroup(with(members, origins, others), merged.id(), true);
    }
    if (others.size() < groups.size()) {
      return new SavedGroup(with(members, origins, groups.stream()
          .map(other -> other.id().equals(group.id()) ? group : other).toList()), group.id(), false);
    }
    if (groups.size() >= MAX_GROUPS) {
      throw new ProblemException(ProblemCode.COLLECTION_LIMIT_REACHED);
    }
    others.add(group);
    return new SavedGroup(with(members, origins, others), group.id(), false);
  }

  public Trip removeGroup(UUID groupId) {
    var remaining = groups.stream().filter(group -> !group.id().equals(groupId)).toList();
    requireFound(remaining.size() < groups.size());
    return with(members, origins, remaining);
  }

  public Optional<Origin> origin(UUID originId) {
    return origins.stream().filter(origin -> origin.id().equals(originId)).findFirst();
  }

  public Trip add(Origin origin) {
    if (origins.stream().anyMatch(other -> Names.key(other.name()).equals(Names.key(origin.name())))) {
      throw new ProblemException(ProblemCode.ORIGIN_DUPLICATED);
    }
    if (origins.size() >= MAX_ORIGINS) {
      throw new ProblemException(ProblemCode.COLLECTION_LIMIT_REACHED);
    }
    var all = new ArrayList<>(origins);
    all.add(origin);
    return with(members, all, groups);
  }

  public Trip prefer(UUID originId, Origin.Preferences preferences) {
    requireFound(origin(originId).isPresent());
    return with(members, origins.stream().map(origin -> origin.id().equals(originId)
        ? new Origin(originId, origin.name(), origin.countryName(), origin.point(), preferences) : origin).toList(),
        groups);
  }

  /** Sus residentes quedan sin origen (RN-16). */
  public Trip removeOrigin(UUID originId) {
    requireFound(origin(originId).isPresent());
    Residence gone = Residence.origin(originId);
    return with(
        members.stream().map(member -> member.livesIn().equals(gone) ? member.with(Residence.NONE) : member).toList(),
        origins.stream().filter(origin -> !origin.id().equals(originId)).toList(), groups);
  }

  /** Los de la lista viven ahí, y solo ellos. */
  public Trip setResidents(Residence place, Collection<UUID> memberIds) {
    requireResidence(place);
    if (!members.stream().map(Member::id).toList().containsAll(memberIds)) {
      throw new ProblemException(ProblemCode.REFERENCE_INVALID);
    }
    return with(members.stream().map(member -> memberIds.contains(member.id()) ? member.with(place)
        : member.livesIn().equals(place) ? member.with(Residence.NONE) : member).toList(), origins, groups);
  }

  /** Las paradas que cita y antes no citaba en ese mismo sitio: solo esas deben existir ({@code D-115}). */
  public Set<UUID> newStopReferences(Trip before) {
    Set<UUID> added = new HashSet<>();
    for (Member member : members) {
      var old = before.member(member.id()).map(Member::itinerary).orElse(Itinerary.EMPTY);
      addIfNew(added, member.itinerary().joinStopId(), old.joinStopId());
      addIfNew(added, member.itinerary().leaveStopId(), old.leaveStopId());
    }
    for (Origin origin : origins) {
      var old = before.origin(origin.id()).map(Origin::preferences).orElse(Origin.Preferences.EMPTY);
      addIfNew(added, origin.preferences().joinStopId(), old.joinStopId());
      addIfNew(added, origin.preferences().leaveStopId(), old.leaveStopId());
    }
    return added;
  }

  private static void addIfNew(Set<UUID> added, UUID stop, UUID before) {
    if (stop != null && !stop.equals(before)) {
      added.add(stop);
    }
  }

  private Member find(UUID memberId) {
    return member(memberId).orElseThrow(() -> new ProblemException(ProblemCode.RESOURCE_NOT_FOUND));
  }

  private int activeMembers() {
    return (int) members.stream().filter(member -> member.status() != Member.Status.INACTIVE).count();
  }

  private void requireRoomForOneMore() {
    if (activeMembers() >= MAX_ACTIVE_MEMBERS) {
      throw new ProblemException(ProblemCode.TRIP_MEMBERS_LIMIT);
    }
  }

  private void requireResidence(Residence residence) {
    if (residence.originId() != null && origin(residence.originId()).isEmpty()) {
      throw new ProblemException(ProblemCode.REFERENCE_INVALID);
    }
  }

  private static void requireFound(boolean found) {
    if (!found) {
      throw new ProblemException(ProblemCode.RESOURCE_NOT_FOUND);
    }
  }

  private static int twinOf(Group group, List<Group> others) {
    return IntStream.range(0, others.size())
        .filter(index -> others.get(index).hasSamePeopleAs(group)).findFirst().orElse(-1);
  }

  private Trip replace(Member changed) {
    return with(members.stream().map(member -> member.id().equals(changed.id()) ? changed : member).toList(),
        origins, groups);
  }

  private Trip admittingEveryone() {
    return with(definition.admitting(activeMembers()), budgetGoal);
  }

  private Trip with(TripDefinition changed, BudgetGoal goal) {
    return new Trip(id, version, changed, goal, coverFileId, fieldsConfig, members, origins, groups, createdAt,
        updatedAt);
  }

  private Trip with(List<Member> people, List<Origin> places, List<Group> subgroups) {
    return new Trip(id, version, definition, budgetGoal, coverFileId, fieldsConfig, people, places, subgroups,
        createdAt, updatedAt);
  }
}
