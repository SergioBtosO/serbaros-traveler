package com.serbaros.traveler.trips.application;

import java.util.Optional;
import java.util.UUID;

/** El título de un viaje, para otros módulos. No comprueba permisos: quien lo pide ya ha decidido. */
public interface TripTitles {

  Optional<String> title(UUID tripId);
}
