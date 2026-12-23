package com.serbaros.traveler.identity.application;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.regex.Pattern;

/** Valores aleatorios de 256 bits. En la base de datos solo se guarda su SHA-256. */
final class Secrets {

  private static final SecureRandom RANDOM = new SecureRandom();
  private static final Pattern FORMAT = Pattern.compile("[0-9A-Za-z_-]{43}");

  private Secrets() {}

  static String create() {
    byte[] bytes = new byte[32];
    RANDOM.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }

  /** Evita consultar la base de datos con algo que no ha creado {@link #create()}. */
  static boolean isWellFormed(String value) {
    return value != null && FORMAT.matcher(value).matches();
  }

  static byte[] hash(String value) {
    try {
      return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.US_ASCII));
    } catch (NoSuchAlgorithmException impossible) {
      throw new IllegalStateException(impossible); // Toda JVM lo incluye.
    }
  }
}
