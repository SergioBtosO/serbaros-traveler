package com.serbaros.traveler.agenda.domain;

import java.util.UUID;

/**
 * Lo que el grupo guarda de un elemento de la agenda. Vaciarla no la borra: la versión sigue.
 *
 * @param version 0 si nadie la ha guardado
 * @param rating de 1 a 5, o {@code null}
 */
public record Experience(ItemKey key, int version, boolean done, Integer rating, String review, UUID photoFileId) {

  public static final int MAX_PER_TRIP = 2000;

  public static Experience empty(ItemKey key) {
    return new Experience(key, 0, false, null, "", null);
  }

  /** @param fileId {@code null} la quita */
  public Experience withPhoto(UUID fileId) {
    return new Experience(key, version, done, rating, review, fileId);
  }

  public Experience with(boolean newDone, Integer newRating, String newReview) {
    return new Experience(key, version, newDone, newRating, newReview.strip(), photoFileId);
  }
}
