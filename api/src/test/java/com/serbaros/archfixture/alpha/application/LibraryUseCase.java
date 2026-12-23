package com.serbaros.archfixture.alpha.application;

/** Incumple BR-1 con una librería que no está en la lista de prohibidas, y lee el entorno. */
public class LibraryUseCase {
  org.slf4j.Logger logger;
  String home = System.getenv("HOME");
  String zone = System.getProperty("user.timezone", "UTC");
}
