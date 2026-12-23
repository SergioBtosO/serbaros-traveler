package com.serbaros.traveler.planning.application;

import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.TransportMode;
import java.util.List;
import java.util.UUID;

/** La ruta de agenda (C2) con lo que se estima por persona, para otros módulos. No comprueba permisos. */
public interface AgendaRoutes {

  record AgendaRoute(UUID routeId, List<Leg> stops) {}

  /**
   * Una parada y el trayecto que llega a ella.
   *
   * @param lodging lo que cuesta dormir todas sus noches
   * @param leg {@code null} en la primera o si el trayecto está cortado (RN-29)
   */
  record Leg(UUID stopId, String name, int nights, TransportMode transport, Money lodging, Money leg) {}

  /** Los importes, en la moneda del presupuesto. */
  AgendaRoute agendaRoute(UUID tripId);

  Currency displayCurrency(UUID tripId);
}
