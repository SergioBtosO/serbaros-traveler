package com.serbaros.traveler.tripimport.application;

import java.util.UUID;

/** Lo que pasa con un viaje subido después de guardarlo. */
public interface ImportNotices {

  /** Un adjunto no llegó en 7 días y ya no se espera. */
  void filesNotReceived(UUID tripId);
}
