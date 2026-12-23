package com.serbaros.traveler.finance.domain;

import com.serbaros.traveler.shared.domain.AppliedRate;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.RateTable;
import java.time.LocalDate;
import java.util.Locale;
import java.util.UUID;

/**
 * Un aporte al fondo. Cuenta como pago de esa persona ({@code D-04}).
 *
 * @param eurMinor su valor en EUR, convertido una sola vez al registrarlo. Puede ser 0
 * @param recordedBy la cuenta que lo registró, o {@code null} si no consta
 */
public record Contribution(UUID id, UUID memberId, Money amount, long eurMinor, AppliedRate appliedRate,
    LocalDate date, String method, String notes, Status status, Origin origin, UUID recordedBy) {

  public enum Status {
    PAID, PENDING;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  /** Lo registró alguien, es su parte de un déficit o adelantó el déficit ({@code D-51}). */
  public enum Origin {
    MANUAL, DEFICIT_SHARE, DEFICIT_ADVANCE;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT).replace('_', '-');
    }
  }

  public Contribution {
    method = method.strip().replaceAll("\\s+", " ");
    notes = notes.strip().replaceAll("\\s+", " ");
  }

  public static Contribution manual(UUID id, UUID memberId, Money amount, AppliedRate rate, LocalDate date,
      String method, String notes, UUID recordedBy) {
    return new Contribution(id, memberId, amount, rate.toEurMinor(amount), rate, date, method, notes, Status.PAID,
        Origin.MANUAL, recordedBy);
  }

  static Contribution deficit(UUID id, UUID memberId, long eurMinor, LocalDate date, Origin origin, UUID recordedBy) {
    boolean share = origin == Origin.DEFICIT_SHARE;
    return new Contribution(id, memberId, new Money(eurMinor, Currency.EUR), eurMinor,
        RateTable.LEGACY.toEur(Currency.EUR), date, "Otro", share ? "Reintegro del déficit" : "Déficit adelantado",
        share ? Status.PENDING : Status.PAID, origin, recordedBy);
  }

  Contribution paid() {
    return new Contribution(id, memberId, amount, eurMinor, appliedRate, date, method, notes, Status.PAID, origin,
        recordedBy);
  }
}
