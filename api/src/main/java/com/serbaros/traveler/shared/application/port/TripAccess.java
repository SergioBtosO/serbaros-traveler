package com.serbaros.traveler.shared.application.port;

import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.Scope;
import java.util.UUID;

/**
 * Permisos de un viaje. Todo caso de uso con {@code tripId} lo llama con su capacidad (BR-6), dentro de la
 * transacción en la que lee o escribe: el rol no se guarda en caché.
 */
public interface TripAccess {

  /**
   * Quien no es miembro recibe {@code TRIP_NOT_FOUND}, exista o no el viaje. Un miembro sin la capacidad,
   * {@code PERMISSION_DENIED}.
   *
   * @return si es {@link Scope#OWN}, el caso de uso comprueba además que el registro es suyo
   */
  Scope require(CurrentUser user, UUID tripId, Capability capability);
}
