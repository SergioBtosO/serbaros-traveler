package com.serbaros.traveler.shared.application.port;

import java.util.UUID;

/**
 * Serializa, hasta el final de la transacción, las operaciones de un viaje cuya regla depende de varias
 * filas (01, §4). Va antes de leer lo que se comprueba. Con un viaje que no existe no hace nada.
 */
public interface TripLock {

  void lock(UUID tripId);

  /** Para leer varias filas de un viaje sin que nadie las cambie entre una consulta y otra. */
  void share(UUID tripId);
}
