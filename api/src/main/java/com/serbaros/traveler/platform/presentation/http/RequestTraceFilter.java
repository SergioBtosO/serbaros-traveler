package com.serbaros.traveler.platform.presentation.http;

import com.serbaros.traveler.platform.application.TrafficWatch;
import com.serbaros.traveler.shared.domain.ProblemCode;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.slf4j.spi.LoggingEventBuilder;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.web.servlet.HandlerMapping;

/**
 * Primer filtro: {@code correlationId}, {@code no-store}, una línea de log por petición y red de
 * seguridad para lo que falle en los demás filtros.
 *
 * <p>La línea solo lleva los datos permitidos en {@code 04}, §5. La ruta es la plantilla del
 * controlador, nunca la URL.
 */
public final class RequestTraceFilter implements Filter {

  private static final Logger LOG = LoggerFactory.getLogger(RequestTraceFilter.class);

  /** El método también lo escribe el cliente: fuera de esta lista no se registra. */
  private static final Set<String> METHODS =
      Set.of("GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS");

  private final ProblemWriter problems;
  private final TrafficWatch traffic;

  public RequestTraceFilter(ProblemWriter problems, TrafficWatch traffic) {
    this.problems = problems;
    this.traffic = traffic;
  }

  @Override
  public void doFilter(ServletRequest servletRequest, ServletResponse servletResponse, FilterChain chain)
      throws IOException, ServletException {
    HttpServletRequest request = (HttpServletRequest) servletRequest;
    HttpServletResponse response = (HttpServletResponse) servletResponse;
    long start = System.nanoTime();
    MDC.put("correlationId", RequestTrace.start(request, response));
    try {
      chain.doFilter(request, response);
    } catch (Exception exception) {
      recover(request, response, exception);
    } finally {
      if (request.getDispatcherType() == DispatcherType.REQUEST) {
        traffic.answered(response.getStatus(), RequestTrace.account(request));
        log(request, response, System.nanoTime() - start);
      }
      MDC.remove("correlationId");
    }
  }

  private void recover(HttpServletRequest request, HttpServletResponse response, Exception exception)
      throws IOException {
    ProblemCode code = PayloadTooLargeException.isCauseOf(exception) ? ProblemCode.PAYLOAD_TOO_LARGE
        : isDatabaseDown(exception) ? ProblemCode.SERVICE_UNAVAILABLE : ProblemCode.INTERNAL_ERROR;
    if (code == ProblemCode.SERVICE_UNAVAILABLE) {
      LOG.warn("Base de datos no disponible", exception);
    } else if (code == ProblemCode.INTERNAL_ERROR) {
      LOG.error("Error inesperado", exception);
    }
    if (response.isCommitted()) {
      // Corta la respuesta a medias. Sin causa: Tomcat escribiría su mensaje en el log.
      throw new IOException("Respuesta interrumpida");
    }
    problems.write(request, response, code);
  }

  /** El filtro que comprueba la sesión también la consulta. */
  private static boolean isDatabaseDown(Exception exception) {
    return exception instanceof DataAccessResourceFailureException
        || exception instanceof CannotCreateTransactionException;
  }

  private static void log(HttpServletRequest request, HttpServletResponse response, long nanos) {
    Object route = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
    LoggingEventBuilder line = LOG.atInfo()
        .addKeyValue("method", METHODS.contains(request.getMethod()) ? request.getMethod() : "OTHER")
        .addKeyValue("route", route != null ? route.toString() : "unmatched")
        .addKeyValue("status", response.getStatus())
        .addKeyValue("durationMs", nanos / 1_000_000);
    ProblemCode code = RequestTrace.problem(request);
    if (code != null) {
      line = line.addKeyValue("problemCode", code.name());
    }
    String account = RequestTrace.account(request);
    if (account != null && TrafficWatch.isRefusal(response.getStatus())) {
      line = line.addKeyValue("userId", account); // Para investigar una alerta. En las demás no hace falta.
    }
    line.log("Petición atendida");
  }
}
