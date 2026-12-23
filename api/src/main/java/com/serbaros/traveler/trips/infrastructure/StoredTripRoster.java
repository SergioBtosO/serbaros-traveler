package com.serbaros.traveler.trips.infrastructure;

import com.serbaros.traveler.trips.application.TripRoster;
import com.serbaros.traveler.trips.application.port.TripStore;
import com.serbaros.traveler.trips.domain.Member;
import com.serbaros.traveler.trips.domain.Origin;
import com.serbaros.traveler.trips.domain.Trip;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

public class StoredTripRoster implements TripRoster {

  private final TripStore trips;

  public StoredTripRoster(TripStore trips) {
    this.trips = trips;
  }

  @Override
  public Roster of(UUID tripId) {
    Trip trip = trips.find(tripId).orElseThrow();
    Map<UUID, Origin.Preferences> origins = trip.origins().stream()
        .collect(Collectors.toMap(Origin::id, Origin::preferences));
    var definition = trip.definition();
    return new Roster(trip.version(), definition.startDate() != null && definition.endDate() != null,
        definition.membersMin(), trip.members().stream().map(member -> person(member, origins)).toList());
  }

  private static Person person(Member member, Map<UUID, Origin.Preferences> origins) {
    var origin = origins.getOrDefault(member.livesIn().originId(), Origin.Preferences.EMPTY);
    var own = member.itinerary();
    return new Person(member.id(), member.status() != Member.Status.INACTIVE,
        member.status() == Member.Status.CONFIRMED,
        own.joinStopId() != null ? own.joinStopId() : origin.joinStopId(),
        own.leaveStopId() != null ? own.leaveStopId() : origin.leaveStopId());
  }
}
