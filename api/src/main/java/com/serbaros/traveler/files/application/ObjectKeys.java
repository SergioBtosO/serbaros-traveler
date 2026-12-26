package com.serbaros.traveler.files.application;

import com.serbaros.traveler.shared.application.Secrets;

/** Nombres de los objetos: al azar, para que ninguno se pueda adivinar ni diga de qué viaje es. */
public final class ObjectKeys {

  private ObjectKeys() {}

  /** La única que se firma para escribir. */
  public static String forUpload() {
    return "uploads/" + Secrets.create();
  }

  /** La de una copia que solo escribe la API. */
  public static String forCopy() {
    return "files/" + Secrets.create();
  }
}
