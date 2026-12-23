package com.serbaros.traveler.finance.application.port;

import com.serbaros.traveler.finance.domain.CommonFund;
import java.time.Instant;
import java.util.UUID;

public interface FundStore {

  /** Vacío y sin versión si aún no existe. */
  CommonFund find(UUID tripId);

  /** Sube la versión, o lo crea. Si ya no es la leída, {@code VERSION_CONFLICT}. */
  CommonFund save(CommonFund fund, UUID changedBy, Instant now);
}
