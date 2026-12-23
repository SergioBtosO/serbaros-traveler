package com.serbaros.traveler.platform.presentation.http;

import com.serbaros.traveler.shared.domain.ProblemCode;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import tools.jackson.databind.json.JsonMapper;

/**
 * Único sitio que escribe errores (RFC 9457), para MVC y para los filtros. No envía {@code instance}
 * ni {@code detail}: llevarían la ruta o valores recibidos.
 */
public final class ProblemWriter {

  private final JsonMapper json;

  public ProblemWriter(JsonMapper json) {
    this.json = json;
  }

  public void write(HttpServletRequest request, HttpServletResponse response, ProblemCode code)
      throws IOException {
    write(request, response, code, List.of(), Map.of());
  }

  /** {@code details} son los campos que el contrato añade a ese código, como {@code aggregate}. */
  public void write(HttpServletRequest request, HttpServletResponse response, ProblemCode code,
      List<FieldProblem> errors, Map<String, Object> details) throws IOException {
    if (response.isCommitted()) {
      // La respuesta ya está a medias: hay que cortarla, no darla por buena.
      throw new IllegalStateException("La respuesta ya se había enviado");
    }
    ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.valueOf(ProblemCatalog.status(code)));
    problem.setType(URI.create(ProblemCatalog.TYPE_PREFIX + code));
    problem.setTitle(ProblemCatalog.title(code));
    problem.setProperty("code", code.name());
    problem.setProperty("correlationId", RequestTrace.start(request, response));
    if (!errors.isEmpty()) {
      problem.setProperty("errors", errors);
    }
    details.forEach(problem::setProperty);
    byte[] body = json.writeValueAsBytes(problem);

    RequestTrace.problem(request, code);
    response.resetBuffer();
    response.setStatus(problem.getStatus());
    response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
    response.setContentLength(body.length);
    response.getOutputStream().write(body);
  }
}
