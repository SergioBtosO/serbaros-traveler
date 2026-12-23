package com.serbaros.traveler.trips.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.Trip.TRIP;

import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.trips.application.TripTitles;
import java.util.Optional;
import java.util.UUID;
import org.jooq.DSLContext;

public class JooqTrips implements TripLock, TripTitles {

  private final DSLContext database;

  public JooqTrips(DSLContext database) {
    this.database = database;
  }

  @Override
  public void lock(UUID tripId) {
    database.select(TRIP.ID).from(TRIP).where(TRIP.ID.eq(tripId)).forUpdate().execute();
  }

  @Override
  public Optional<String> title(UUID tripId) {
    return database.select(TRIP.TITLE).from(TRIP).where(TRIP.ID.eq(tripId)).fetchOptional(TRIP.TITLE);
  }
}
