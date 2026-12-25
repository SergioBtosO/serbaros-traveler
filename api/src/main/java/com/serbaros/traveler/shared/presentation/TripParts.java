package com.serbaros.traveler.shared.presentation;

import com.serbaros.traveler.shared.application.CurrentUser;
import java.util.Map;
import java.util.UUID;

/**
 * Las partes de un viaje que aporta un módulo a {@code getTripSnapshots}, por su nombre en el contrato. Cada una es
 * el mismo cuerpo que da su operación, con los mismos permisos. Así nadie conoce la presentación de otro módulo.
 */
public interface TripParts {

  /** Elementos de una lista: los que caben en su primera página. */
  int PAGE = 200;

  Map<String, Object> read(CurrentUser user, UUID tripId);
}
