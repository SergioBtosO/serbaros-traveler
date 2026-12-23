package com.serbaros.traveler.bookings.domain;

import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

/** La puerta de aprobación de un viaje y su lista de tareas. */
public record BookingGate(UUID tripId, int version, boolean routeApproved, boolean budgetApproved,
    boolean membersConfirmed, boolean approved, List<ChecklistTask> checklist) {

  public static final int MAX_TASKS = 200;

  public record ChecklistTask(String id, String text, boolean done) {}

  public enum Check {
    ROUTE_APPROVED("routeApproved"), BUDGET_APPROVED("budgetApproved"), MEMBERS_CONFIRMED("membersConfirmed");

    private final String code;

    Check(String code) {
      this.code = code;
    }

    @Override
    public String toString() {
      return code;
    }
  }

  public BookingGate {
    checklist = List.copyOf(checklist);
  }

  public BookingGate with(Check check, boolean value) {
    return new BookingGate(tripId, version, check == Check.ROUTE_APPROVED ? value : routeApproved,
        check == Check.BUDGET_APPROVED ? value : budgetApproved,
        check == Check.MEMBERS_CONFIRMED ? value : membersConfirmed, approved, checklist);
  }

  /** Marca las tres comprobaciones ({@code D-42}). */
  public BookingGate approve() {
    return new BookingGate(tripId, version, true, true, true, true, checklist);
  }

  /** Conserva las comprobaciones (RN-46). */
  public BookingGate reopen() {
    return new BookingGate(tripId, version, routeApproved, budgetApproved, membersConfirmed, false, checklist);
  }

  public boolean hasTask(String id) {
    return checklist.stream().anyMatch(task -> task.id().equals(id));
  }

  public BookingGate addTask(String id, String text) {
    if (checklist.size() >= MAX_TASKS) {
      throw new ProblemException(ProblemCode.COLLECTION_LIMIT_REACHED);
    }
    return with(Stream.concat(checklist.stream(),
        Stream.of(new ChecklistTask(id, text.strip().replaceAll("\\s+", " "), false))));
  }

  public BookingGate setDone(String id, boolean done) {
    requireTask(id);
    return with(checklist.stream().map(task -> task.id().equals(id) ? new ChecklistTask(id, task.text(), done) : task));
  }

  public BookingGate removeTask(String id) {
    requireTask(id);
    return with(checklist.stream().filter(task -> !task.id().equals(id)));
  }

  private void requireTask(String id) {
    if (!hasTask(id)) {
      throw new ProblemException(ProblemCode.RESOURCE_NOT_FOUND);
    }
  }

  private BookingGate with(Stream<ChecklistTask> tasks) {
    return new BookingGate(tripId, version, routeApproved, budgetApproved, membersConfirmed, approved, tasks.toList());
  }
}
