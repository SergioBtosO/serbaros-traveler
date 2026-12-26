package com.serbaros.traveler.files.application.port;

import java.util.UUID;

/** Un adjunto de una subida única no llegó a tiempo: quien la hizo lo verá en su resultado (03, §5). */
public interface MissingFiles {
  void notReceived(UUID tripId);
}
