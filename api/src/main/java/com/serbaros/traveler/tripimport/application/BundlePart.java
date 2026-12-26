package com.serbaros.traveler.tripimport.application;

import java.time.Instant;
import java.util.UUID;

/**
 * Lo que un módulo guarda de un viaje entero, subido o duplicado. La implementa él: así {@code tripimport} no conoce
 * a los demás (01, §2).
 *
 * <p>Se llama dentro de la transacción. Al guardar, el paquete ya está comprobado: por {@link BundleCheck} si se
 * sube, y porque salió de {@link #read} si se duplica.
 */
public interface BundlePart {

  void store(TripBundle bundle, UUID userId, Instant now);

  /** Lee su parte de un viaje guardado, como la ve esa cuenta. */
  void read(UUID tripId, UUID userId, BundleDraft into);
}
