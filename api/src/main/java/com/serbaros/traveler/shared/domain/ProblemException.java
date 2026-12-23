package com.serbaros.traveler.shared.domain;

import java.util.HashMap;
import java.util.Map;

/**
 * Un caso de uso no puede seguir. La presentación la convierte en la respuesta del contrato.
 *
 * <p>{@code details} son los campos que el contrato añade a ese código, como {@code aggregate}. Nunca
 * lleva valores recibidos.
 */
public final class ProblemException extends RuntimeException {

  private final ProblemCode code;
  private final transient Map<String, Object> details;

  public ProblemException(ProblemCode code) {
    this(code, Map.of());
  }

  private ProblemException(ProblemCode code, Map<String, Object> details) {
    super(code.name());
    this.code = code;
    this.details = details;
  }

  /** {@code currentVersion} es {@code null} si el agregado ya no existe. */
  public static ProblemException versionConflict(String type, Object id, Integer currentVersion) {
    Map<String, Object> aggregate = new HashMap<>();
    aggregate.put("type", type);
    aggregate.put("id", id.toString());
    aggregate.put("currentVersion", currentVersion);
    return new ProblemException(ProblemCode.VERSION_CONFLICT, Map.of("aggregate", aggregate));
  }

  public ProblemCode code() {
    return code;
  }

  public Map<String, Object> details() {
    return details;
  }
}
