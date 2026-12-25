package com.serbaros.traveler.tripimport.application;

import java.time.Instant;
import java.util.UUID;

/**
 * Lo que un módulo guarda de un viaje subido. La implementa él: así {@code tripimport} no conoce a los demás (01, §2).
 *
 * <p>Se llama dentro de la transacción de la subida, con el paquete ya comprobado por {@link BundleCheck}.
 */
public interface BundlePart {

  void store(TripBundle bundle, UUID userId, Instant now);
}
