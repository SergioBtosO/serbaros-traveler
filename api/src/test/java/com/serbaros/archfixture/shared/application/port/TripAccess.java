package com.serbaros.archfixture.shared.application.port;

import com.serbaros.archfixture.shared.domain.Capability;
import java.util.UUID;

public interface TripAccess {
  void require(UUID tripId, Capability capability);
}
