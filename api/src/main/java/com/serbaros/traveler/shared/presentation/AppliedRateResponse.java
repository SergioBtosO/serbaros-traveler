package com.serbaros.traveler.shared.presentation;

import com.serbaros.traveler.shared.domain.AppliedRate;
import com.serbaros.traveler.shared.domain.Currency;

/** Tasa sellada, como la enseña el contrato. */
public record AppliedRateResponse(String tableVersion, Currency from, Currency to, String rate) {

  /** @param rate {@code null} si no hay */
  public static AppliedRateResponse of(AppliedRate rate) {
    return rate == null ? null
        : new AppliedRateResponse(rate.tableVersion(), rate.from(), rate.to(), rate.rate().toString());
  }
}
