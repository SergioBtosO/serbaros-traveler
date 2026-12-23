package com.serbaros.traveler.shared.domain;

/**
 * Códigos de error estables del contrato ({@code 09-convenciones-api-y-transicion.md}, §2).
 *
 * <p>Solo están los que ya se usan: cada historia añade los suyos. El {@code status} y el título son
 * de HTTP y viven en la presentación.
 */
public enum ProblemCode {
  REQUEST_INVALID,
  PRECONDITION_REQUIRED,
  LOGOUT_TOKEN_INVALID,
  SESSION_EXPIRED,
  SESSION_REVOKED,
  CSRF_REJECTED,
  PERMISSION_DENIED,
  RESOURCE_NOT_FOUND,
  VERSION_CONFLICT,
  PAYLOAD_TOO_LARGE,
  RATE_LIMITED,
  INTERNAL_ERROR,
  SERVICE_UNAVAILABLE
}
