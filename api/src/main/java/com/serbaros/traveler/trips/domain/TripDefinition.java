package com.serbaros.traveler.trips.domain;

import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.time.LocalDate;

/** Qué viaje es (RN-01 a RN-03). La meta de presupuesto va aparte: la cambia también un {@code editor}. */
public record TripDefinition(String title, LocalDate startDate, LocalDate endDate, int membersMin,
    int membersMax, Currency baseCurrency) {

  public TripDefinition {
    title = title.strip();
  }

  /** Aparte del constructor: los permisos y la versión se comprueban antes (09, §1). */
  void requireValid() {
    if (startDate != null && endDate != null && endDate.isBefore(startDate) || membersMin > membersMax) {
      throw new ProblemException(ProblemCode.TRIP_DEFINITION_INVALID);
    }
  }

  /** RN-03: el máximo sube solo cuando se añade gente. */
  TripDefinition admitting(int activeMembers) {
    return activeMembers <= membersMax ? this
        : new TripDefinition(title, startDate, endDate, membersMin, activeMembers, baseCurrency);
  }
}
