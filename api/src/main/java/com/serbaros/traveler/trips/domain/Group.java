package com.serbaros.traveler.trips.domain;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/** Subgrupo (RN-19): al menos una persona y un tipo, y nunca dos con las mismas personas. */
public record Group(UUID id, String name, List<Type> types, List<UUID> memberIds) {

  public enum Type {
    COUPLE, FAMILY, ROOM, FRIENDS, GROUP;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  public Group {
    name = name.strip();
    types = types.isEmpty() ? List.of(Type.GROUP) : List.copyOf(types);
    memberIds = List.copyOf(memberIds);
  }

  boolean hasSamePeopleAs(Group other) {
    return Set.copyOf(memberIds).equals(Set.copyOf(other.memberIds));
  }

  Group withTypesOf(Group other) {
    var all = new LinkedHashSet<>(types);
    all.addAll(other.types);
    return new Group(id, name, List.copyOf(all), memberIds);
  }

  Group without(UUID memberId) {
    return new Group(id, name, types, memberIds.stream().filter(member -> !member.equals(memberId)).toList());
  }
}
