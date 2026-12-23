package com.serbaros.traveler.database;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;

final class FullTrip {

  static final String SQL = read();

  private FullTrip() {}

  private static String read() {
    try {
      return Files.readString(Path.of("src/test/resources/sql/full-trip.sql"));
    } catch (IOException failure) {
      throw new UncheckedIOException(failure);
    }
  }
}
