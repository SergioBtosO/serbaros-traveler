package com.serbaros.traveler.access.application.port;

import java.util.Optional;
import java.util.UUID;

/** El título que ve quien recibe una invitación. Es de {@code trips}; los conecta {@code bootstrap}. */
public interface TripTitles {

  Optional<String> title(UUID tripId);
}
