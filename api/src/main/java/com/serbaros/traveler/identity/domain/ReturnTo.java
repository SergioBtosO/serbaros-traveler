package com.serbaros.traveler.identity.domain;

import java.util.regex.Pattern;

/**
 * Página de la app a la que se vuelve tras entrar. Es una lista de permitidos: la salida del login no
 * puede llevar a otro sitio. Las rutas son las de {@code app/}, sin consulta ni fragmento.
 */
public final class ReturnTo {

  public static final String MY_TRIPS = "/viajes";

  private static final Pattern KNOWN = Pattern.compile(
      "/(?:|viajes|finanzas|estadisticas|notificaciones|perfil|respaldo|integrantes|grupos|invitacion"
          + "|viajes/[0-9A-Za-z_-]{1,64}(?:/[a-z]{1,20}){0,2})");

  private ReturnTo() {}

  public static String orDefault(String requested) {
    return requested != null && KNOWN.matcher(requested).matches() ? requested : MY_TRIPS;
  }
}
