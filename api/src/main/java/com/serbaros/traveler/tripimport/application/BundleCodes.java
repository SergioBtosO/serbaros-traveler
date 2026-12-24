package com.serbaros.traveler.tripimport.application;

import com.serbaros.traveler.shared.domain.Codes;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;

/** Convierte los códigos de {@link TripBundle} en los enumerados de cada módulo. */
public final class BundleCodes {

  private BundleCodes() {}

  /** @throws ProblemException {@code REQUEST_INVALID} si no existe */
  public static <E extends Enum<E>> E of(Class<E> type, String code) {
    try {
      return Codes.of(type, code);
    } catch (IllegalArgumentException unknown) {
      throw new ProblemException(ProblemCode.REQUEST_INVALID);
    }
  }
}
