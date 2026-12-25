package com.serbaros.traveler.bookings.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.BookingChecklistTask.BOOKING_CHECKLIST_TASK;
import static com.serbaros.travelerdb.tables.BookingGate.BOOKING_GATE;
import static java.time.ZoneOffset.UTC;

import com.serbaros.traveler.bookings.application.BookingGates;
import com.serbaros.traveler.bookings.application.port.GateStore;
import com.serbaros.traveler.bookings.domain.BookingGate;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.travelerdb.tables.records.BookingChecklistTaskRecord;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.jooq.DSLContext;

public class JooqBookingGates implements BookingGates, GateStore {

  private static final List<String> DEFAULT_CHECKLIST = List.of("Verificar vigencia de pasaportes y visados",
      "Contratar seguro médico de viaje", "Activar eSIM / roaming internacional",
      "Confirmar equipaje permitido en vuelos y trenes");

  private final DSLContext database;

  public JooqBookingGates(DSLContext database) {
    this.database = database;
  }

  @Override
  public void create(UUID tripId, UUID createdBy, Instant now) {
    List<BookingGate.ChecklistTask> tasks = new ArrayList<>();
    for (String text : DEFAULT_CHECKLIST) {
      tasks.add(new BookingGate.ChecklistTask("chk_" + (tasks.size() + 1), text, false));
    }
    add(new BookingGate(tripId, 1, false, false, false, false, tasks), createdBy, now);
  }

  @Override
  public void add(BookingGate gate, UUID createdBy, Instant now) {
    database.insertInto(BOOKING_GATE)
        .set(BOOKING_GATE.TRIP_ID, gate.tripId())
        .set(BOOKING_GATE.ROUTE_APPROVED, gate.routeApproved())
        .set(BOOKING_GATE.BUDGET_APPROVED, gate.budgetApproved())
        .set(BOOKING_GATE.MEMBERS_CONFIRMED, gate.membersConfirmed())
        .set(BOOKING_GATE.APPROVED, gate.approved())
        .set(BOOKING_GATE.CREATED_AT, now.atOffset(UTC))
        .set(BOOKING_GATE.UPDATED_AT, now.atOffset(UTC))
        .set(BOOKING_GATE.CREATED_BY, createdBy)
        .set(BOOKING_GATE.UPDATED_BY, createdBy)
        .execute();
    saveChecklist(gate.tripId(), gate.checklist());
  }

  @Override
  public State current(UUID tripId) {
    var gate = database.fetchSingle(BOOKING_GATE, BOOKING_GATE.TRIP_ID.eq(tripId));
    return new State(gate.getVersion(), gate.getRouteApproved());
  }

  @Override
  public BookingGate find(UUID tripId) {
    var gate = database.fetchSingle(BOOKING_GATE, BOOKING_GATE.TRIP_ID.eq(tripId));
    return new BookingGate(tripId, gate.getVersion(), gate.getRouteApproved(), gate.getBudgetApproved(),
        gate.getMembersConfirmed(), gate.getApproved(), database.selectFrom(BOOKING_CHECKLIST_TASK)
            .where(BOOKING_CHECKLIST_TASK.TRIP_ID.eq(tripId)).orderBy(BOOKING_CHECKLIST_TASK.POSITION)
            .fetch(task -> new BookingGate.ChecklistTask(task.getId(), task.getText(), task.getDone())));
  }

  @Override
  public BookingGate save(BookingGate before, BookingGate after, UUID changedBy, Instant now) {
    UUID tripId = before.tripId();
    int updated = database.update(BOOKING_GATE)
        .set(BOOKING_GATE.ROUTE_APPROVED, after.routeApproved())
        .set(BOOKING_GATE.BUDGET_APPROVED, after.budgetApproved())
        .set(BOOKING_GATE.MEMBERS_CONFIRMED, after.membersConfirmed())
        .set(BOOKING_GATE.APPROVED, after.approved())
        .set(BOOKING_GATE.VERSION, BOOKING_GATE.VERSION.plus(1))
        .set(BOOKING_GATE.UPDATED_AT, now.atOffset(UTC))
        .set(BOOKING_GATE.UPDATED_BY, changedBy)
        .where(BOOKING_GATE.TRIP_ID.eq(tripId), BOOKING_GATE.VERSION.eq(before.version()))
        .execute();
    if (updated == 0) {
      throw ProblemException.versionConflict("BookingGate", tripId, current(tripId).version());
    }
    if (!before.checklist().equals(after.checklist())) {
      saveChecklist(tripId, after.checklist());
    }
    return find(tripId);
  }

  /** Son 200 como mucho: se escriben todas. */
  private void saveChecklist(UUID tripId, List<BookingGate.ChecklistTask> checklist) {
    database.deleteFrom(BOOKING_CHECKLIST_TASK).where(BOOKING_CHECKLIST_TASK.TRIP_ID.eq(tripId)).execute();
    List<BookingChecklistTaskRecord> rows = new ArrayList<>();
    for (var task : checklist) {
      rows.add(new BookingChecklistTaskRecord(tripId, task.id(), rows.size(), task.text(), task.done()));
    }
    if (!rows.isEmpty()) {
      database.insertInto(BOOKING_CHECKLIST_TASK, BOOKING_CHECKLIST_TASK.fields()).valuesOfRecords(rows).execute();
    }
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
