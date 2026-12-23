package com.serbaros.traveler.bookings.domain;

import com.serbaros.traveler.shared.domain.ExpenseSplit;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Lo que se escribe en el formulario de una partida. */
public record BookingDetails(BookingCategory category, BookingDirection direction, String title, BookingStatus status,
    Money cost, Payer payer, Participants participants, ExpenseSplit split, LocalDate startDate, LocalDate endDate,
    String location, String code, String url, String notes) {

  /** Un reparto desigual siempre es con participantes elegidos a mano. */
  public BookingDetails {
    title = clean(title);
    location = clean(location);
    code = clean(code);
    notes = notes.strip();
    if (split.kind() != ExpenseSplit.Kind.EQUAL) {
      participants = new Participants(Participants.Mode.MANUAL, participants.memberIds());
    }
  }

  /** Alta rápida desde el balance: ya reservada y con sus participantes elegidos. */
  public static BookingDetails expense(BookingCategory category, BookingDirection direction, String title,
      Money amount, Payer payer, List<UUID> participants, ExpenseSplit split, LocalDate date, String notes) {
    return new BookingDetails(category, direction, title, BookingStatus.RESERVED, amount, payer,
        new Participants(Participants.Mode.MANUAL, participants), split, date, null, "", "", null, notes);
  }

  /** Gasto real ({@code D-03}, {@code D-14}): reservado o pagado, y con pagador. Entra en los saldos. */
  public boolean isActual() {
    return status != BookingStatus.PENDING && payer.kind() != Payer.Kind.NONE;
  }

  void check() {
    if (startDate != null && endDate != null && endDate.isBefore(startDate)) {
      throw new ProblemException(ProblemCode.BOOKING_DATES_INVALID);
    }
    split.check(cost.amountMinor(), participants.memberIds());
  }

  BookingDetails with(BookingStatus newStatus) {
    return new BookingDetails(category, direction, title, newStatus, cost, payer, participants, split, startDate,
        endDate, location, code, url, notes);
  }

  BookingDetails with(Participants people) {
    return new BookingDetails(category, direction, title, status, cost, payer, people, split, startDate, endDate,
        location, code, url, notes);
  }

  BookingDetails generated(String newTitle, String newLocation, String newNotes, Money newCost, List<UUID> people) {
    return new BookingDetails(category, direction, newTitle, status, newCost, payer,
        new Participants(Participants.Mode.AUTO, people), split, startDate, endDate, newLocation, code, url, newNotes);
  }

  private static String clean(String text) {
    return text.strip().replaceAll("\\s+", " ");
  }
}
