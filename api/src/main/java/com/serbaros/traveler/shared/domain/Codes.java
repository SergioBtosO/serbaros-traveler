package com.serbaros.traveler.shared.domain;

/** Enumerados del contrato: {@code toString()} es su código en el JSON y en la base de datos. */
public final class Codes {

  private Codes() {}

  /** {@code null} da {@code null}. */
  public static <E extends Enum<E>> E of(Class<E> type, String code) {
    if (code == null) {
      return null;
    }
    for (E value : type.getEnumConstants()) {
      if (value.toString().equals(code)) {
        return value;
      }
    }
    throw new IllegalArgumentException(type.getSimpleName());
  }
}
