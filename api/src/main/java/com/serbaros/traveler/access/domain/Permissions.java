package com.serbaros.traveler.access.domain;

import static com.serbaros.traveler.shared.domain.Capability.*;

import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.Scope;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/** La matriz de {@code 08-matriz-de-permisos.md}, §2. Una prueba compara las dos. */
public final class Permissions {

  private static final Set<Capability> VIEWER = Set.of(TRIP_READ, TRIP_EXPORT, TRIP_DUPLICATE,
      PERSONAL_DATA_OWN, MEMBERSHIP_READ, MEMBERSHIP_LEAVE, PLAN_MY_VIEW);

  /** Además de lo que puede un {@code viewer}. */
  private static final Map<Capability, Scope> EDITOR = Map.of(
      TRIP_BUDGET_GOAL, Scope.ALL,
      PLAN_EDIT, Scope.ALL,
      BOOKINGS_EDIT, Scope.ALL,
      BOOKINGS_CHECKLIST, Scope.ALL,
      AGENDA_EDIT, Scope.ALL,
      MONEY_RECORD, Scope.ALL,
      MONEY_DELETE, Scope.OWN);

  private Permissions() {}

  /** Vacío si ese rol no puede. Un {@code owner} puede todo. */
  public static Optional<Scope> scope(Role role, Capability capability) {
    if (role == Role.OWNER || VIEWER.contains(capability)) {
      return Optional.of(Scope.ALL);
    }
    return role == Role.EDITOR ? Optional.ofNullable(EDITOR.get(capability)) : Optional.empty();
  }
}
