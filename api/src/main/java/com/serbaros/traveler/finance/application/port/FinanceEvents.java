package com.serbaros.traveler.finance.application.port;

import java.util.UUID;

/** Lo que {@code finance} deja en la auditoría (06, §8). Nunca importes. Se escribe en la misma transacción. */
public interface FinanceEvents {

  enum Event {
    TRIP_RATES_CHANGED, TRIP_RATES_RESET, FUND_CLOSED, FUND_REOPENED, PAYMENT_CREATED, PAYMENT_DELETED,
    CONTRIBUTION_CREATED, CONTRIBUTION_DELETED
  }

  /** @param targetId el pago o el aporte, o {@code null} */
  void record(Event event, UUID actor, UUID tripId, UUID targetId);
}
