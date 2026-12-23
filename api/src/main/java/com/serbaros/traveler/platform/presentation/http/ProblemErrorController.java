package com.serbaros.traveler.platform.presentation.http;

import com.serbaros.traveler.shared.domain.ProblemCode;
import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.boot.webmvc.error.ErrorController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Errores que el contenedor manda a {@code /error}. Sustituye a la página por defecto de Boot. */
@RestController
public class ProblemErrorController implements ErrorController {

  private final ProblemWriter problems;

  public ProblemErrorController(ProblemWriter problems) {
    this.problems = problems;
  }

  @RequestMapping("/error")
  public void error(HttpServletRequest request, HttpServletResponse response) throws IOException {
    if (response.isCommitted()) {
      return; // Respuesta cortada a medias: ya no se puede contestar otra cosa.
    }
    boolean dispatched = request.getAttribute(RequestDispatcher.ERROR_STATUS_CODE) instanceof Integer;
    problems.write(request, response, dispatched
        ? ProblemCatalog.fromStatus((Integer) request.getAttribute(RequestDispatcher.ERROR_STATUS_CODE))
        : ProblemCode.RESOURCE_NOT_FOUND);
  }
}
