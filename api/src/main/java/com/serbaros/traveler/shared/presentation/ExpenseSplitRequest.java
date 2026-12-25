package com.serbaros.traveler.shared.presentation;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.serbaros.traveler.shared.domain.ExpenseSplit;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/** Reparto del contrato. {@code entries} solo si no es a partes iguales, y entonces es obligatorio. */
public record ExpenseSplitRequest(@JsonProperty(required = true) @NotNull ExpenseSplit.Kind kind,
    PatchField<@NotNull @Size(min = 1, max = MAX_PEOPLE) List<@NotNull @Valid Entry>> entries) {

  private static final int MAX_PEOPLE = 500;

  /** {@code shares} o {@code amountMinor}, según el reparto. */
  public record Entry(@JsonProperty(required = true) @NotNull UUID memberId,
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

  public ExpenseSplit toDomain() {
    List<Entry> list = entries.orElse(null);
    if ((kind == ExpenseSplit.Kind.EQUAL) != (list == null)) {
      throw new ProblemException(ProblemCode.REQUEST_INVALID);
    }
    return list == null ? ExpenseSplit.EQUAL
        : new ExpenseSplit(kind, list.stream().map(entry -> entry.toDomain(kind)).toList());
  }
}
