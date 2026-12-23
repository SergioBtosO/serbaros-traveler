package com.serbaros.traveler.agenda.domain;

import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;

/** Clave de un elemento de la agenda: un trayecto, una noche, una partida o una entrada. Los UUID, en minúsculas. */
public record ItemKey(String value) {

  private static final String ID = "[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}";
  private static final Pattern FORMAT = Pattern.compile(
      "leg:" + ID + ":" + ID + "|night:" + ID + ":" + ID + ":[0-9]{1,4}|(booking|entry):" + ID);

  /** @throws IllegalArgumentException si no es una clave */
  public static ItemKey parse(String text) {
    String key = text.toLowerCase(Locale.ROOT);
    // El prefijo sí distingue mayúsculas en el contrato.
    if (!FORMAT.matcher(key).matches() || !text.startsWith(key.substring(0, key.indexOf(':')))) {
      throw new IllegalArgumentException("Clave de agenda no válida");
    }
    return new ItemKey(key);
  }

  public static ItemKey entry(UUID id) {
    return new ItemKey("entry:" + id);
  }
}
