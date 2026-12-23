package com.serbaros.traveler.planning.domain;

import java.util.Locale;

/** El pincel con el que se pinta un país o se añade una parada. */
public record PaintStyle(String color, Category category) {

  public enum Category {
    VISITED, WISHLIST, FAVORITE, LIVED, CUSTOM;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }
}
