package com.serbaros.traveler.files.application.port;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.time.Duration;
import java.util.OptionalLong;

/**
 * El almacén de objetos. Nunca se llama con una transacción abierta, salvo para firmar, que no sale a la red.
 *
 * <p>Si no responde o no está configurado, todo lanza {@code STORAGE_UNAVAILABLE}.
 */
public interface FileStorage {

  interface Reader<T> {
    T read(InputStream content) throws IOException;
  }

  /** Para enviar un archivo exactamente de ese tipo y tamaño. */
  URI uploadUrl(String key, String mimeType, int sizeBytes, Duration valid);

  /** @param attachment el navegador lo descarga en vez de abrirlo */
  URI downloadUrl(String key, String mimeType, boolean attachment, Duration valid);

  /** Vacío si no existe. */
  OptionalLong size(String key);

  void copy(String from, String to);

  <T> T read(String key, Reader<T> reader);

  /** Si ya no existe, no pasa nada. */
  void delete(String key);
}
