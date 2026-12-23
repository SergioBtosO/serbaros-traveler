package com.serbaros.traveler.finance.presentation;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.serbaros.traveler.finance.application.CommonFunds;
import com.serbaros.traveler.finance.application.Payments;
import com.serbaros.traveler.finance.domain.Payment;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.RateFraction;
import com.serbaros.traveler.shared.presentation.CalendarDate;
import com.serbaros.traveler.shared.presentation.PatchField;
import com.serbaros.traveler.shared.presentation.PositiveMoneyRequest;
import com.serbaros.traveler.shared.presentation.Text;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

final class FinanceRequests {

  private static final String REVISION = "[A-Za-z0-9_-]{16,128}";
  private static final int NOTES_MAX = 2000;
  private static final int CONTRIBUTION_NOTES_MAX = 200;
  private static final int METHOD_MAX = 40;
  private static final int RECEIPT_NAME_MAX = 200;

  private FinanceRequests() {}

  record RegisterPaymentRequest(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Pattern(regexp = REVISION) String balanceRevision,
      @JsonProperty(required = true) @NotNull UUID from, @JsonProperty(required = true) @NotNull UUID to,
      @JsonProperty(required = true) @NotNull @Valid PositiveMoneyRequest amount,
      @JsonProperty(required = true) @NotNull Payment.Type type,
      @JsonProperty(required = true) @NotNull @CalendarDate LocalDate date,
      @JsonProperty(required = true) @NotNull Payment.Method method,
      @JsonProperty(required = true) @NotNull @Text(max = NOTES_MAX, blank = true) String notes, UUID receiptFileId,
      PatchField<@NotNull @Text(max = RECEIPT_NAME_MAX, blank = true) String> receiptName) {

    Payments.NewPayment toPayment() {
      return new Payments.NewPayment(
          id, from, to, amount.toMoney(), type, date, method, notes, receiptFileId, receiptName.orElse(""));
    }
  }

  record ContributeRequest(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull UUID memberId,
      @JsonProperty(required = true) @NotNull @Valid PositiveMoneyRequest amount,
      @JsonProperty(required = true) @NotNull @CalendarDate LocalDate date,
      @JsonProperty(required = true) @NotNull @Text(max = METHOD_MAX) String method,
      @JsonProperty(required = true) @NotNull @Text(max = CONTRIBUTION_NOTES_MAX, blank = true) String notes) {

    CommonFunds.NewContribution toContribution() {
      return new CommonFunds.NewContribution(id, memberId, amount.toMoney(), date, method, notes);
    }
  }

  record SetFundClosedRequest(@JsonProperty(required = true) boolean closed) {}

  enum DeficitMode {
    PENDING_SHARES, ADVANCED_BY;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT).replace('_', '-');
    }
  }

  /** {@code memberId} solo con {@code advanced-by}, y entonces es obligatorio. */
  record DeficitModeRequest(@JsonProperty(required = true) @NotNull DeficitMode kind,
      PatchField<@NotNull UUID> memberId) {

    UUID advancedBy() {
      UUID member = memberId.orElse(null);
      if ((kind == DeficitMode.ADVANCED_BY) != (member != null)) {
        throw new ProblemException(ProblemCode.REQUEST_INVALID);
      }
      return member;
    }
  }

  record SettleDeficitRequest(
      @JsonProperty(required = true) @NotNull @Pattern(regexp = REVISION) String balanceRevision,
      @JsonProperty(required = true) @NotNull @Valid DeficitModeRequest mode,
      @JsonProperty(required = true) @NotNull @CalendarDate LocalDate date) {}

  /** Unidades por 1 EUR, como fracción. El euro no está: vale siempre 1. */
  record SetExchangeRatesRequest(
      @JsonProperty(required = true) @NotNull @Size(min = 1) Map<Currency, @NotNull String> rates) {

    Map<Currency, RateFraction> toDomain() {
      if (rates.containsKey(Currency.EUR)) {
        throw new ProblemException(ProblemCode.REQUEST_INVALID);
      }
      try {
        return rates.entrySet().stream()
            .collect(Collectors.toMap(Map.Entry::getKey, rate -> RateFraction.parse(rate.getValue())));
      } catch (IllegalArgumentException invalid) {
        throw new ProblemException(ProblemCode.REQUEST_INVALID);
      }
    }
  }
}
