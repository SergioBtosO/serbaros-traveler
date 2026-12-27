package com.serbaros.traveler.platform.presentation.http;

import com.serbaros.traveler.shared.domain.ProblemCode;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.UUID;

/** Datos de seguimiento de una petición y cabeceras que lleva toda respuesta. */
public final class RequestTrace {

  public static final String CORRELATION_HEADER = "X-Correlation-Id";

  private static final String ID = RequestTrace.class.getName() + ".id";
  private static final String PROBLEM = RequestTrace.class.getName() + ".problem";
  private static final String ACCOUNT = RequestTrace.class.getName() + ".account";

  private RequestTrace() {}

  /**
   * Devuelve el {@code correlationId} de la petición y pone las cabeceras. Lo genera el servidor la
   * primera vez; el que envíe el cliente se ignora, porque acabaría en los logs.
   */
  public static String start(HttpServletRequest request, HttpServletResponse response) {
    String id = (String) request.getAttribute(ID);
    if (id == null) {
      id = UUID.randomUUID().toString();
      request.setAttribute(ID, id);
    }
    response.setHeader(CORRELATION_HEADER, id);
    response.setHeader("Cache-Control", "no-store");
    return id;
  }

  public static void problem(HttpServletRequest request, ProblemCode code) {
    request.setAttribute(PROBLEM, code);
  }

  /** Se anota mientras se sabe: al escribir la línea de log, Spring Security ya lo ha olvidado. */
  public static void account(HttpServletRequest request, String userId) {
    request.setAttribute(ACCOUNT, userId);
  }

  static String account(HttpServletRequest request) {
    return (String) request.getAttribute(ACCOUNT);
  }

  static ProblemCode problem(HttpServletRequest request) {
    return (ProblemCode) request.getAttribute(PROBLEM);
  }
}
