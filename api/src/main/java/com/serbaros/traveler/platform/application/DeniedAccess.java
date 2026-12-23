package com.serbaros.traveler.platform.application;

import com.serbaros.traveler.shared.domain.PermissionDeniedException;

/** Deja constancia de un {@code 403}, cuando la transacción del caso de uso ya se ha deshecho (06, §8). */
public interface DeniedAccess {

  void record(PermissionDeniedException denied);
}
