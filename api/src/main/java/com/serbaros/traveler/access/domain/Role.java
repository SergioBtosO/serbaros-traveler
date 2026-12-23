package com.serbaros.traveler.access.domain;

import java.util.Locale;

/** De más a menos permisos ({@code D-84}). No es el papel del integrante en el viaje. */
public enum Role {
  OWNER, EDITOR, VIEWER;

  /** El del contrato y la base de datos. */
  public String code() {
    return name().toLowerCase(Locale.ROOT);
  }

  public static Role of(String code) {
    return valueOf(code.toUpperCase(Locale.ROOT));
  }

  public boolean isLowerThan(Role other) {
    return compareTo(other) > 0;
  }
}
