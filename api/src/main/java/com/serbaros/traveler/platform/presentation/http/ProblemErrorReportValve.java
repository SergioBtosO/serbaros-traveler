package com.serbaros.traveler.platform.presentation.http;

import com.serbaros.traveler.shared.domain.ProblemCode;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.apache.catalina.connector.Request;
import org.apache.catalina.connector.Response;
import org.apache.catalina.valves.ErrorReportValve;
import org.springframework.http.MediaType;

/**
 * Peticiones que Tomcat rechaza antes de llegar a los filtros, como una URL con caracteres no
 * válidos. Sin esto responde HTML. La crea Tomcat, así que no puede recibir el {@code JsonMapper}.
 */
public class ProblemErrorReportValve extends ErrorReportValve {

  @Override
  protected void report(Request request, Response response, Throwable throwable) {
    if (response.getStatus() < 400 || response.getContentWritten() > 0 || !response.setErrorReported()) {
      return;
    }
    ProblemCode code = ProblemCatalog.fromStatus(response.getStatus());
    int status = ProblemCatalog.status(code);
    byte[] body = """
        {"type":"%s","title":"%s","status":%d,"code":"%s","correlationId":"%s"}"""
        .formatted(ProblemCatalog.TYPE_PREFIX + code, ProblemCatalog.title(code), status, code,
            RequestTrace.start(request, response))
        .getBytes(StandardCharsets.UTF_8);
    try {
      response.setStatus(status);
      response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
      response.setContentLength(body.length);
      response.getOutputStream().write(body);
      response.finishResponse();
    } catch (IOException | IllegalStateException ignored) {
      // El cliente ya se ha ido: no hay a quién responder.
    }
  }
}
