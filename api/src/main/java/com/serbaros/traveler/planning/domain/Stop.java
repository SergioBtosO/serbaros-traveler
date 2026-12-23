package com.serbaros.traveler.planning.domain;

import com.serbaros.traveler.shared.domain.GeoPoint;
import com.serbaros.traveler.shared.domain.TransportMode;
import java.util.UUID;

/**
 * Parada de una ruta. La primera es el destino: su trayecto de llegada no se usa.
 *
 * @param connectedFromPrev {@code false}: el trayecto no cuenta en km ni en coste (RN-29)
 */
public record Stop(UUID id, Place place, int nights, TransportMode transportFromPrev, boolean connectedFromPrev,
    CustomRates customRates, PaintStyle paint) {

  /** «Casa 0 €». */
  public boolean freeStay() {
    return customRates.lodging() != null && customRates.lodging().amountMinor() == 0;
  }

  /** Menos de 90 km, coche; hasta 450, tren; más, avión (RN-27). */
  public static TransportMode suggestedTransport(GeoPoint previous, GeoPoint next) {
    if (previous == null) {
      return TransportMode.PLANE;
    }
    double km = previous.kmTo(next);
    return km < 90 ? TransportMode.CAR : km <= 450 ? TransportMode.TRAIN : TransportMode.PLANE;
  }

  Stop withId(UUID newId) {
    return new Stop(newId, place, nights, transportFromPrev, connectedFromPrev, customRates, paint);
  }

  Stop withNights(int newNights) {
    return new Stop(id, place, newNights, transportFromPrev, connectedFromPrev, customRates, paint);
  }

  /** Quita la tarifa del trayecto, que era de otro transporte, y lo vuelve a unir (RN-37). */
  Stop withTransport(TransportMode mode) {
    return new Stop(id, place, nights, mode, true, customRates.with(CustomRates.Kind.LEG, null), paint);
  }

  Stop connected(boolean connected) {
    return new Stop(id, place, nights, transportFromPrev, connected, customRates, paint);
  }

  Stop withRates(CustomRates rates) {
    return new Stop(id, place, nights, transportFromPrev, connectedFromPrev, rates, paint);
  }
}
