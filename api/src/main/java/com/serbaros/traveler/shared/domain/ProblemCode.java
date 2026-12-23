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
  IDEMPOTENCY_KEY_REQUIRED,
  LOGOUT_TOKEN_INVALID,
  SESSION_EXPIRED,
  SESSION_REVOKED,
  CSRF_REJECTED,
  PERMISSION_DENIED,
  TRIP_NOT_FOUND,
  RESOURCE_NOT_FOUND,
  INVITATION_NOT_VALID,
  VERSION_CONFLICT,
  ID_ALREADY_EXISTS,
  IDEMPOTENT_RESULT_GONE,
  LAST_OWNER_REQUIRED,
  MEMBER_LINK_CHANGED,
  PAYLOAD_TOO_LARGE,
  IDEMPOTENCY_KEY_REUSED,
  REFERENCE_INVALID,
  RATE_LIMITED,
  INTERNAL_ERROR,
  SERVICE_UNAVAILABLE
}
