package com.serbaros.traveler.shared.presentation;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.Money;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** Importe del contrato que no puede ser negativo. */
public record MoneyRequest(
    @JsonProperty(required = true) @Min(0) @Max(Money.MAX) long amountMinor,
    @JsonProperty(required = true) @NotNull Currency currency) {

  public Money toMoney() {
    return new Money(amountMinor, currency);
  }
}
