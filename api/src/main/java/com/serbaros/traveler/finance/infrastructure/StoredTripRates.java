package com.serbaros.traveler.finance.infrastructure;

import com.serbaros.traveler.finance.application.port.RateStore;
import com.serbaros.traveler.shared.application.port.TripRates;
import com.serbaros.traveler.shared.domain.RateTable;
import java.util.UUID;

public class StoredTripRates implements TripRates {

  private final RateStore rates;

  public StoredTripRates(RateStore rates) {
    this.rates = rates;
  }

  @Override
  public RateTable of(UUID tripId) {
    return rates.find(tripId).table();
  }
}
