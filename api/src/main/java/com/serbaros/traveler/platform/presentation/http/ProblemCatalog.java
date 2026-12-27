package com.serbaros.traveler.platform.presentation.http;

import com.serbaros.traveler.shared.domain.ProblemCode;

/** {@code status} y título de cada código. Los títulos son texto fijo, sin datos de la petición. */
public final class ProblemCatalog {

  public static final String TYPE_PREFIX = "urn:traveler:problem:";

  private ProblemCatalog() {}

  public static int status(ProblemCode code) {
    return switch (code) {
      case REQUEST_INVALID, PRECONDITION_REQUIRED, IDEMPOTENCY_KEY_REQUIRED, CONTENT_DIGEST_MISMATCH,
          LOGOUT_TOKEN_INVALID -> 400;
      case SESSION_EXPIRED, SESSION_REVOKED -> 401;
      case CSRF_REJECTED, PERMISSION_DENIED -> 403;
      case TRIP_NOT_FOUND, RESOURCE_NOT_FOUND, INVITATION_NOT_VALID -> 404;
      case VERSION_CONFLICT, ID_ALREADY_EXISTS, IDEMPOTENT_RESULT_GONE, LAST_OWNER_REQUIRED,
          MEMBER_LINK_CHANGED, MEMBER_HAS_REFERENCES, TRIP_MEMBERS_LIMIT, COLLECTION_LIMIT_REACHED,
          ORIGIN_DUPLICATED, ROUTE_LIMIT_REACHED, ROUTE_LAST_CANNOT_BE_DELETED, BALANCE_CHANGED,
          ROUTE_NOT_APPROVED, BOOKING_NO_ROUTE, BOOKING_DATES_REQUIRED, PAYMENT_NEEDS_TWO_MEMBERS,
          CONTRIBUTION_NOT_PENDING, FUND_NO_DEFICIT, FUND_DEFICIT_NO_CONTRIBUTORS,
          FILE_NOT_READY, IMPORT_NOT_AVAILABLE -> 409;
      case PAYLOAD_TOO_LARGE -> 413;
      case IDEMPOTENCY_KEY_REUSED, REFERENCE_INVALID, TRIP_DEFINITION_INVALID, MEMBER_FIELD_REQUIRED,
          STOP_HAS_NO_LEG, STOP_INDEX_OUT_OF_RANGE, BOOKING_PAYER_INACTIVE, BOOKING_PARTICIPANT_INACTIVE,
          BOOKING_SPLIT_INVALID, BOOKING_DATES_INVALID, PAYMENT_SAME_MEMBER, FUND_MEMBER_INACTIVE,
          FILE_NOT_ALLOWED, IMPORT_BUNDLE_INCONSISTENT, IMPORT_BALANCE_MISMATCH -> 422;
      case RATE_LIMITED -> 429;
      case INTERNAL_ERROR -> 500;
      case SERVICE_UNAVAILABLE, STORAGE_UNAVAILABLE -> 503;
    };
  }

  public static String title(ProblemCode code) {
    return switch (code) {
      case REQUEST_INVALID -> "Petición no válida";
      case PRECONDITION_REQUIRED -> "Falta la versión";
      case IDEMPOTENCY_KEY_REQUIRED -> "Falta la clave de idempotencia";
      case CONTENT_DIGEST_MISMATCH -> "Los datos llegaron incompletos";
      case LOGOUT_TOKEN_INVALID -> "Aviso de cierre no válido";
      case SESSION_EXPIRED -> "La sesión ha caducado";
      case SESSION_REVOKED -> "La sesión se cerró";
      case CSRF_REJECTED -> "Origen no permitido";
      case PERMISSION_DENIED -> "No tienes permiso";
      case TRIP_NOT_FOUND -> "Viaje no encontrado";
      case RESOURCE_NOT_FOUND -> "Elemento no encontrado";
      case INVITATION_NOT_VALID -> "La invitación ya no vale";
      case VERSION_CONFLICT -> "Alguien lo ha cambiado";
      case ID_ALREADY_EXISTS -> "Ese identificador ya existe";
      case IDEMPOTENT_RESULT_GONE -> "Se creó, pero ya no existe";
      case LAST_OWNER_REQUIRED -> "El viaje necesita un propietario";
      case MEMBER_LINK_CHANGED -> "El vínculo ha cambiado";
      case MEMBER_HAS_REFERENCES -> "Tiene gastos, pagos o aportes";
      case TRIP_MEMBERS_LIMIT -> "No caben más integrantes";
      case COLLECTION_LIMIT_REACHED -> "Se ha llegado al máximo";
      case ORIGIN_DUPLICATED -> "Ese origen ya existe";
      case ROUTE_LIMIT_REACHED -> "El viaje ya tiene tres rutas";
      case ROUTE_LAST_CANNOT_BE_DELETED -> "El viaje necesita una ruta";
      case BALANCE_CHANGED -> "El balance ha cambiado";
      case ROUTE_NOT_APPROVED -> "Falta aprobar la ruta";
      case BOOKING_NO_ROUTE -> "La ruta de agenda no tiene paradas";
      case BOOKING_DATES_REQUIRED -> "El viaje necesita fechas";
      case PAYMENT_NEEDS_TWO_MEMBERS -> "Hacen falta dos integrantes";
      case CONTRIBUTION_NOT_PENDING -> "El aporte ya está pagado";
      case FUND_NO_DEFICIT -> "El fondo no tiene déficit";
      case FUND_DEFICIT_NO_CONTRIBUTORS -> "Nadie ha aportado al fondo";
      case FILE_NOT_READY -> "El archivo aún no está listo";
      case IMPORT_NOT_AVAILABLE -> "Este viaje no se puede subir";
      case PAYLOAD_TOO_LARGE -> "Demasiados datos";
      case IDEMPOTENCY_KEY_REUSED -> "La clave ya se usó con otra petición";
      case REFERENCE_INVALID -> "Cita algo que no está en el viaje";
      case TRIP_DEFINITION_INVALID -> "Revisa las fechas y el número de personas";
      case MEMBER_FIELD_REQUIRED -> "Falta un dato que pide el viaje";
      case STOP_HAS_NO_LEG -> "La primera parada no tiene trayecto";
      case STOP_INDEX_OUT_OF_RANGE -> "Esa posición no existe en la ruta";
      case BOOKING_PAYER_INACTIVE -> "Quien paga está de baja";
      case BOOKING_PARTICIPANT_INACTIVE -> "Un participante está de baja";
      case BOOKING_SPLIT_INVALID -> "El reparto no cuadra";
      case BOOKING_DATES_INVALID -> "La fecha final es anterior a la inicial";
      case PAYMENT_SAME_MEMBER -> "Quien paga y quien recibe son la misma persona";
      case FUND_MEMBER_INACTIVE -> "Quien aporta está de baja";
      case FILE_NOT_ALLOWED -> "Ese archivo no se puede usar";
      case IMPORT_BUNDLE_INCONSISTENT -> "El viaje tiene datos que no cuadran";
      case IMPORT_BALANCE_MISMATCH -> "Los saldos no coinciden";
      case RATE_LIMITED -> "Demasiadas peticiones";
      case INTERNAL_ERROR -> "Algo ha fallado";
      case SERVICE_UNAVAILABLE -> "Servicio no disponible";
      case STORAGE_UNAVAILABLE -> "Los archivos no están disponibles";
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
