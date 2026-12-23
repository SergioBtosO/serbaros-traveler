package com.serbaros.traveler.shared.domain;

/**
 * Lo que se puede hacer en un viaje ({@code 08-matriz-de-permisos.md}, §2). Cada caso de uso exige una con
 * {@code TripAccess} (BR-6). Qué rol tiene cada una lo sabe solo {@code access}.
 *
 * <p>Las capacidades de cuenta no están: basta con tener sesión.
 */
public enum Capability {
  TRIP_READ("trip.read"),
  TRIP_EXPORT("trip.export"),
  TRIP_DUPLICATE("trip.duplicate"),
  TRIP_BUDGET_GOAL("trip.budget-goal"),
  TRIP_DEFINE("trip.define"),
  TRIP_PEOPLE("trip.people"),
  TRIP_ORIGINS("trip.origins"),
  PERSONAL_DATA_OWN("personal-data.own"),
  PERSONAL_DATA_ANY("personal-data.any"),
  ACTIVITY_CLEAR("activity.clear"),
  TRIP_DELETE("trip.delete"),
  MEMBERSHIP_READ("membership.read"),
  MEMBERSHIP_LEAVE("membership.leave"),
  MEMBERSHIP_MANAGE("membership.manage"),
  MEMBERSHIP_LINK("membership.link"),
  PLAN_EDIT("plan.edit"),
  PLAN_MY_VIEW("plan.my-view"),
  PLAN_AGENDA_ROUTE("plan.agenda-route"),
  BOOKINGS_EDIT("bookings.edit"),
  BOOKINGS_CHECKLIST("bookings.checklist"),
  BOOKINGS_GATE("bookings.gate"),
  AGENDA_EDIT("agenda.edit"),
  MONEY_RECORD("money.record"),
  MONEY_DELETE("money.delete"),
  MONEY_SETTLE_FUND("money.settle-fund"),
  MONEY_RATES("money.rates");

  private final String id;

  Capability(String id) {
    this.id = id;
  }

  /** El de la matriz y el contrato. */
  public String id() {
    return id;
  }
}
