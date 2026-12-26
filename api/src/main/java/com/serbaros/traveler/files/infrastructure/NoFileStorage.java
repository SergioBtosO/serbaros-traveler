package com.serbaros.traveler.files.infrastructure;

import com.serbaros.traveler.files.application.port.FileStorage;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.net.URI;
import java.time.Duration;
import java.util.OptionalLong;

/** Sin almacén configurado, como en un equipo de desarrollo sin Garage: lo demás funciona igual. */
public class NoFileStorage implements FileStorage {

  @Override
  public URI uploadUrl(String key, String mimeType, int sizeBytes, Duration valid) {
    throw unavailable();
  }

  @Override
  public URI downloadUrl(String key, String mimeType, boolean attachment, Duration valid) {
    throw unavailable();
  }

  @Override
  public OptionalLong size(String key) {
    throw unavailable();
  }

  @Override
  public void copy(String from, String to) {
    throw unavailable();
  }

  @Override
  public <T> T read(String key, Reader<T> reader) {
    throw unavailable();
  }

  @Override
  public void delete(String key) {
    throw unavailable();
  }

  private static ProblemException unavailable() {
    return new ProblemException(ProblemCode.STORAGE_UNAVAILABLE);
  }
}
