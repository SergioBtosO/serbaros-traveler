package com.serbaros.traveler.finance.application.port;

import com.serbaros.traveler.finance.domain.Payment;
import com.serbaros.traveler.shared.domain.Page;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PaymentStore {

  Optional<Payment> find(UUID tripId, UUID id);

  List<Payment> list(UUID tripId);

  /** Del más reciente al más antiguo. */
  List<Payment> list(UUID tripId, Page.Position before, int max);

  /** Quien lo registra es {@code recordedBy}. */
  Payment add(UUID tripId, Payment payment);

  void addAll(UUID tripId, List<Payment> payments, Instant now);

  void delete(UUID tripId, UUID id);
}
