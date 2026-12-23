package com.serbaros.traveler.bookings.presentation;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.serbaros.traveler.bookings.domain.BookingCategory;
import com.serbaros.traveler.bookings.domain.BookingDetails;
import com.serbaros.traveler.bookings.domain.BookingDirection;
import com.serbaros.traveler.bookings.domain.BookingStatus;
import com.serbaros.traveler.bookings.domain.Participants;
import com.serbaros.traveler.bookings.domain.Payer;
import com.serbaros.traveler.shared.domain.ExpenseSplit;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.presentation.CalendarDate;
import com.serbaros.traveler.shared.presentation.MoneyRequest;
import com.serbaros.traveler.shared.presentation.PatchField;
import com.serbaros.traveler.shared.presentation.PositiveMoneyRequest;
import com.serbaros.traveler.shared.presentation.Text;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.hibernate.validator.constraints.UniqueElements;

/** Cuerpos de las peticiones de reservas. Lo obligatorio puede ser {@code null} si no lleva {@code @NotNull}. */
final class BookingRequests {

  private static final int TITLE_MAX = 120;
  private static final int TEXT_MAX = 2000;
  private static final int SOURCE_KEY_MAX = 300;
  private static final int MAX_PEOPLE = 500;

  private BookingRequests() {}

  /** {@code memberId} solo con {@code member}, y entonces es obligatorio. */
  record PayerRequest(@JsonProperty(required = true) @NotNull Payer.Kind kind,
      PatchField<@NotNull UUID> memberId) {

    Payer toDomain() {
      UUID member = memberId.orElse(null);
      if ((kind == Payer.Kind.MEMBER) != (member != null)) {
        throw new ProblemException(ProblemCode.REQUEST_INVALID);
      }
      return new Payer(kind, member);
    }
  }

  record ParticipantsRequest(@JsonProperty(required = true) @NotNull Participants.Mode mode,
      @JsonProperty(required = true) @NotNull @Size(max = MAX_PEOPLE) @UniqueElements
      List<@NotNull UUID> memberIds) {}

  /** {@code shares} o {@code amountMinor}, según el reparto. */
  record SplitEntryRequest(@JsonProperty(required = true) @NotNull UUID memberId,
      PatchField<@NotNull @DecimalMin("0.01") @DecimalMax("1000") BigDecimal> shares,
      PatchField<@NotNull @Min(1) @Max(Money.MAX) Long> amountMinor) {

    private ExpenseSplit.Entry toDomain(ExpenseSplit.Kind kind) {
      BigDecimal part = shares.orElse(null);
      Long amount = amountMinor.orElse(null);
      if ((kind == ExpenseSplit.Kind.SHARES) != (part != null) || (kind == ExpenseSplit.Kind.EXACT) != (amount != null)
          || part != null && part.stripTrailingZeros().scale() > 2) {
        throw new ProblemException(ProblemCode.REQUEST_INVALID);
      }
      return new ExpenseSplit.Entry(memberId, part != null ? part.movePointRight(2).longValueExact() : amount);
    }
  }

  record SplitRequest(@JsonProperty(required = true) @NotNull ExpenseSplit.Kind kind,
      PatchField<@NotNull @Size(min = 1, max = MAX_PEOPLE) List<@NotNull @Valid SplitEntryRequest>> entries) {

    ExpenseSplit toDomain() {
      List<SplitEntryRequest> list = entries.orElse(null);
      if ((kind == ExpenseSplit.Kind.EQUAL) != (list == null)) {
        throw new ProblemException(ProblemCode.REQUEST_INVALID);
      }
      return list == null ? ExpenseSplit.EQUAL
          : new ExpenseSplit(kind, list.stream().map(entry -> entry.toDomain(kind)).toList());
    }
  }

  record BookingItemInput(@JsonProperty(required = true) @NotNull BookingCategory category,
      @JsonProperty(required = true) @NotNull BookingDirection direction,
      @JsonProperty(required = true) @NotNull @Text(max = TITLE_MAX) String title,
      @JsonProperty(required = true) @NotNull BookingStatus status,
      @JsonProperty(required = true) @NotNull @Valid MoneyRequest cost,
      @JsonProperty(required = true) @NotNull @Valid PayerRequest payer,
      @JsonProperty(required = true) @NotNull @Valid ParticipantsRequest participants,
      @JsonProperty(required = true) @NotNull @Valid SplitRequest split,
      @JsonProperty(required = true) @CalendarDate LocalDate startDate,
      @JsonProperty(required = true) @CalendarDate LocalDate endDate,
      @JsonProperty(required = true) @NotNull @Text(max = TEXT_MAX, blank = true) String location,
      @JsonProperty(required = true) @NotNull @Text(max = TEXT_MAX, blank = true) String code,
      @JsonProperty(required = true) @WebAddress String url,
      @JsonProperty(required = true) @NotNull @Text(max = TEXT_MAX, blank = true) String notes) {

    BookingDetails toDomain() {
      return new BookingDetails(category, direction, title, status, cost.toMoney(), payer.toDomain(),
          new Participants(participants.mode(), participants.memberIds()), split.toDomain(), startDate, endDate,
          location, code, url, notes);
    }

    /** El localizador es un dato sensible. */
    @Override
    public String toString() {
      return "BookingItemInput[…]";
    }
  }

  record CreateBookingItemRequest(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Valid BookingItemInput item, UUID routeStopRef,
      @Text(max = SOURCE_KEY_MAX, blank = true) String sourceKey) {}

  record CreateExpenseRequest(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull BookingCategory category,
      @JsonProperty(required = true) @NotNull BookingDirection direction,
      @JsonProperty(required = true) @NotNull @Text(max = TITLE_MAX) String title,
      @JsonProperty(required = true) @NotNull @Valid PositiveMoneyRequest amount,
      @JsonProperty(required = true) @NotNull @Valid PayerRequest payer,
      @JsonProperty(required = true) @NotNull @Size(min = 1, max = MAX_PEOPLE) @UniqueElements
      List<@NotNull UUID> participantIds,
      @JsonProperty(required = true) @NotNull @Valid SplitRequest split,
      @JsonProperty(required = true) @CalendarDate LocalDate date,
      @JsonProperty(required = true) @NotNull @Text(max = TEXT_MAX, blank = true) String notes) {

    BookingDetails toDomain() {
      if (payer.kind() == Payer.Kind.NONE) {
        throw new ProblemException(ProblemCode.REQUEST_INVALID);
      }
      return BookingDetails.expense(category, direction, title, amount.toMoney(), payer.toDomain(), participantIds,
          split.toDomain(), date, notes);
    }
  }

  record BookingStatusRequest(@JsonProperty(required = true) @NotNull BookingStatus status) {}

  record SyncFromRouteRequest(@JsonProperty(required = true) boolean addMissing) {}

  record GateCheckRequest(@JsonProperty(required = true) boolean value) {}

  record AddChecklistTaskRequest(
      @JsonProperty(required = true) @NotNull @Pattern(regexp = TASK_ID) String id,
      @JsonProperty(required = true) @NotNull @Text(max = TITLE_MAX) String text) {}

  /** No es un UUID: {@code chk_1} se repite entre viajes. */
  static final String TASK_ID = "[A-Za-z0-9_-]{1,60}";

  record ChecklistTaskDoneRequest(@JsonProperty(required = true) boolean done) {}
}
