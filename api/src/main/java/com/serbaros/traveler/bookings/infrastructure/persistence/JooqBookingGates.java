package com.serbaros.traveler.bookings.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.BookingChecklistTask.BOOKING_CHECKLIST_TASK;
import static com.serbaros.travelerdb.tables.BookingGate.BOOKING_GATE;
import static java.time.ZoneOffset.UTC;

import com.serbaros.traveler.bookings.application.BookingGates;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jooq.DSLContext;

public class JooqBookingGates implements BookingGates {

  private static final List<String> DEFAULT_CHECKLIST = List.of("Verificar vigencia de pasaportes y visados",
      "Contratar seguro médico de viaje", "Activar eSIM / roaming internacional",
      "Confirmar equipaje permitido en vuelos y trenes");

  private final DSLContext database;

  public JooqBookingGates(DSLContext database) {
    this.database = database;
  }

  @Override
  public void create(UUID tripId, UUID createdBy, Instant now) {
    database.insertInto(BOOKING_GATE)
        .set(BOOKING_GATE.TRIP_ID, tripId)
        .set(BOOKING_GATE.CREATED_AT, now.atOffset(UTC))
        .set(BOOKING_GATE.UPDATED_AT, now.atOffset(UTC))
        .set(BOOKING_GATE.CREATED_BY, createdBy)
        .set(BOOKING_GATE.UPDATED_BY, createdBy)
        .execute();
    var tasks = database.insertInto(BOOKING_CHECKLIST_TASK, BOOKING_CHECKLIST_TASK.TRIP_ID,
        BOOKING_CHECKLIST_TASK.ID, BOOKING_CHECKLIST_TASK.POSITION, BOOKING_CHECKLIST_TASK.TEXT);
    for (int position = 0; position < DEFAULT_CHECKLIST.size(); position++) {
      tasks = tasks.values(tripId, "chk_" + (position + 1), position, DEFAULT_CHECKLIST.get(position));
    }
    tasks.execute();
  }

  @Override
  public State current(UUID tripId) {
    var gate = database.fetchSingle(BOOKING_GATE, BOOKING_GATE.TRIP_ID.eq(tripId));
    return new State(gate.getVersion(), gate.getRouteApproved());
  }

  @Override
  public State agendaRouteChanged(UUID tripId, UUID changedBy, Instant now) {
    database.update(BOOKING_GATE)
        .set(BOOKING_GATE.ROUTE_APPROVED, false)
        .set(BOOKING_GATE.VERSION, BOOKING_GATE.VERSION.plus(1))
        .set(BOOKING_GATE.UPDATED_AT, now.atOffset(UTC))
        .set(BOOKING_GATE.UPDATED_BY, changedBy)
        .where(BOOKING_GATE.TRIP_ID.eq(tripId), BOOKING_GATE.ROUTE_APPROVED.isTrue())
        .execute();
    return current(tripId);
  }
}
