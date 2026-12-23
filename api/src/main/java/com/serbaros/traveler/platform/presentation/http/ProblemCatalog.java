package com.serbaros.traveler.platform.presentation.http;

import com.serbaros.traveler.shared.domain.ProblemCode;

/** {@code status} y título de cada código. Los títulos son texto fijo, sin datos de la petición. */
public final class ProblemCatalog {

  public static final String TYPE_PREFIX = "urn:traveler:problem:";

  private ProblemCatalog() {}

  public static int status(ProblemCode code) {
    return switch (code) {
      case REQUEST_INVALID, PRECONDITION_REQUIRED, LOGOUT_TOKEN_INVALID -> 400;
      case SESSION_EXPIRED, SESSION_REVOKED -> 401;
      case CSRF_REJECTED, PERMISSION_DENIED -> 403;
      case RESOURCE_NOT_FOUND -> 404;
      case VERSION_CONFLICT -> 409;
      case PAYLOAD_TOO_LARGE -> 413;
      case RATE_LIMITED -> 429;
      case INTERNAL_ERROR -> 500;
      case SERVICE_UNAVAILABLE -> 503;
    };
  }

  public static String title(ProblemCode code) {
    return switch (code) {
      case REQUEST_INVALID -> "Petición no válida";
      case PRECONDITION_REQUIRED -> "Falta la versión";
      case LOGOUT_TOKEN_INVALID -> "Aviso de cierre no válido";
      case SESSION_EXPIRED -> "La sesión ha caducado";
      case SESSION_REVOKED -> "La sesión se cerró";
      case CSRF_REJECTED -> "Origen no permitido";
      case PERMISSION_DENIED -> "No tienes permiso";
      case RESOURCE_NOT_FOUND -> "Elemento no encontrado";
      case VERSION_CONFLICT -> "Alguien lo ha cambiado";
      case PAYLOAD_TOO_LARGE -> "Demasiados datos";
      case RATE_LIMITED -> "Demasiadas peticiones";
      case INTERNAL_ERROR -> "Algo ha fallado";
      case SERVICE_UNAVAILABLE -> "Servicio no disponible";
    };
  }

  /**
   * Código para un error del framework, que solo trae un {@code status}. El contrato no tiene códigos
   * para 405, 406 ni 415: son peticiones que no cumplen el esquema.
   */
  public static ProblemCode fromStatus(int status) {
    return switch (status) {
      case 401 -> ProblemCode.SESSION_EXPIRED;
      case 403 -> ProblemCode.PERMISSION_DENIED;
      case 404 -> ProblemCode.RESOURCE_NOT_FOUND;
      case 413 -> ProblemCode.PAYLOAD_TOO_LARGE;
      case 503 -> ProblemCode.SERVICE_UNAVAILABLE;
      default -> status >= 400 && status < 500 ? ProblemCode.REQUEST_INVALID : ProblemCode.INTERNAL_ERROR;
    };
  }
}
