package com.serbaros.traveler.finance.application.port;

import com.serbaros.traveler.finance.domain.ExchangeRates;
import java.time.Instant;
import java.util.UUID;

public interface RateStore {

  /** Sin versión si el viaje nunca ha tenido tasas propias. */
  ExchangeRates find(UUID tripId);

  /** Sube la versión, o la crea. Si ya no es la leída, {@code VERSION_CONFLICT}. */
  ExchangeRates save(ExchangeRates rates, UUID changedBy, Instant now);
}
