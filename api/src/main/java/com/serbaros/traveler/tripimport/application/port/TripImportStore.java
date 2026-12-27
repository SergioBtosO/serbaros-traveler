package com.serbaros.traveler.tripimport.application.port;

import com.serbaros.traveler.tripimport.domain.TripImport;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public interface TripImportStore {

  /** Los adjuntos por llegar no se guardan aquí. @param digest SHA-256 de los bytes recibidos, en base64 */
  record Stored(TripImport tripImport, UUID key, String digest) {}

  Optional<Stored> find(UUID tripId, UUID userId);

  /** @param counts cuántos elementos subió de cada clase */
  void add(UUID userId, Stored stored, Map<String, Integer> counts);
}
