package com.serbaros.traveler.shared.domain;

import java.text.Normalizer;
import java.util.Locale;

/** Nombres que escribe una persona. */
public final class Names {

  private Names() {}

  /** Sin tildes, mayúsculas ni espacios sobrantes. Solo para comparar: se guarda lo que se escribió. */
  public static String key(String name) {
    return Normalizer.normalize(name, Normalizer.Form.NFD).replaceAll("[\\u0300-\\u036f]", "")
        .toLowerCase(Locale.ROOT).strip().replaceAll("\\s+", " ");
  }
}
