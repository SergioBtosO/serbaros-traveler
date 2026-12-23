package com.serbaros.traveler.identity.application.port;

import com.serbaros.traveler.identity.domain.LoginAttempt;
import java.time.Instant;
import java.util.Optional;

public interface LoginAttempts {

  void add(byte[] stateHash, byte[] browserHash, LoginAttempt attempt);

  /** Lo devuelve y lo borra, solo si es de ese navegador. Dos vueltas a la vez: una no lo encuentra. */
  Optional<LoginAttempt> take(byte[] stateHash, byte[] browserHash);

  void purgeExpired(Instant now);
}
