package com.serbaros.traveler.finance.application;

import com.serbaros.traveler.finance.domain.Contribution;
import com.serbaros.traveler.finance.domain.ExchangeRates;
import com.serbaros.traveler.finance.domain.Payment;
import com.serbaros.traveler.shared.domain.ActivityNote;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/** Lo que las finanzas anotan en la bitácora, con los textos de la app. */
final class FinanceNotes {

  private FinanceNotes() {}

  static ActivityNote paid(Payment payment) {
    return note("Pago registrado: " + between(payment));
  }

  static ActivityNote unpaid(Payment payment) {
    return note("Pago eliminado: " + between(payment));
  }

  static ActivityNote contributed(Contribution contribution) {
    return note("Aporte al fondo común: " + ActivityNote.member(contribution.memberId()) + " (+"
        + contribution.amount().display() + ")");
  }

  static ActivityNote contributionDeleted(Contribution contribution) {
    return note("Aporte eliminado del fondo común: " + ActivityNote.member(contribution.memberId()) + " ("
        + contribution.amount().display() + ")");
  }

  static ActivityNote confirmed(Contribution contribution) {
    return note("Reintegro al fondo común hecho: " + ActivityNote.member(contribution.memberId()));
  }

  static ActivityNote closed(boolean closed) {
    return note(closed ? "Fondo común cerrado y devolución calculada" : "Fondo común reabierto");
  }

  /** @param advancedBy {@code null} si se reparte */
  static ActivityNote deficitSettled(UUID advancedBy) {
    return note(advancedBy == null ? "Reintegro del déficit del fondo pendiente de los aportantes"
        : "Déficit del fondo adelantado por " + ActivityNote.member(advancedBy));
  }

  static ActivityNote ratesChanged(ExchangeRates rates) {
    return note("Tasas propias del viaje actualizadas (1 EUR = " + rates.overrides().entrySet().stream()
        .sorted(Map.Entry.comparingByKey()).map(rate -> rate.getValue().decimal() + " " + rate.getKey())
        .collect(Collectors.joining(" · ")) + ")");
  }

  static ActivityNote ratesReset() {
    return note("Tasas del viaje restablecidas a la tabla de referencia");
  }

  private static String between(Payment payment) {
    return ActivityNote.member(payment.from()) + " → " + ActivityNote.member(payment.to());
  }

  private static ActivityNote note(String text) {
    return new ActivityNote(ActivityNote.Category.BALANCE, text);
  }
}
