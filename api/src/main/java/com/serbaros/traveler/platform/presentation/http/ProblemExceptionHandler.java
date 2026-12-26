package com.serbaros.traveler.platform.presentation.http;

import com.serbaros.traveler.platform.application.DeniedAccess;
import com.serbaros.traveler.shared.domain.PermissionDeniedException;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Map;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.apache.tomcat.util.http.InvalidParameterException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import tools.jackson.core.JacksonException;

/** Errores de los controladores. Descarta el texto de la excepción, que puede traer valores recibidos. */
@RestControllerAdvice
public class ProblemExceptionHandler extends ResponseEntityExceptionHandler {

  private static final Logger LOG = LoggerFactory.getLogger(ProblemExceptionHandler.class);

  private final ProblemWriter problems;
  private final DeniedAccess deniedAccess;

  public ProblemExceptionHandler(ProblemWriter problems, DeniedAccess deniedAccess) {
    this.problems = problems;
    this.deniedAccess = deniedAccess;
  }

  /** Los resuelven los filtros de Spring Security, que distinguen 401 de 403. */
  @ExceptionHandler({AccessDeniedException.class, AuthenticationException.class})
  public void rethrow(RuntimeException exception) {
    throw exception;
  }

  /** Un caso de uso no puede seguir: trae el código del contrato. */
  @ExceptionHandler(ProblemException.class)
  public void problem(ProblemException exception, HttpServletRequest request, HttpServletResponse response)
      throws IOException {
    problems.write(request, response, exception.code(), List.of(), exception.details());
  }

  /** Si no se puede auditar, sigue siendo un {@code 403}: no hay ninguna acción que deshacer. */
  @ExceptionHandler(PermissionDeniedException.class)
  public void denied(PermissionDeniedException exception, HttpServletRequest request,
      HttpServletResponse response) throws IOException {
    try {
      deniedAccess.record(exception);
    } catch (RuntimeException failure) {
      LOG.error("Acceso denegado sin auditar", failure);
    }
    problem(exception, request, response);
  }

  /** Formulario que Tomcat no sabe interpretar: trae su propio {@code status}. */
  @ExceptionHandler(InvalidParameterException.class)
  public ResponseEntity<Object> invalidForm(InvalidParameterException exception, WebRequest request) {
    return handleExceptionInternal(
        exception, null, new HttpHeaders(), HttpStatusCode.valueOf(exception.getErrorCode()), request);
  }

  /**
   * PostgreSQL no responde, o la operación ha esperado demasiado a otra ({@code lock_timeout} y
   * {@code statement_timeout}). No se ha guardado nada y se puede repetir.
   */
  @ExceptionHandler({CannotCreateTransactionException.class, DataAccessResourceFailureException.class,
      PessimisticLockingFailureException.class, QueryTimeoutException.class})
  public ResponseEntity<Object> databaseUnavailable(RuntimeException exception, WebRequest request) {
    LOG.warn("Base de datos no disponible", exception);
    return handleExceptionInternal(
        exception, null, new HttpHeaders(), HttpStatus.SERVICE_UNAVAILABLE, request);
  }

  @ExceptionHandler(Exception.class)
  public ResponseEntity<Object> unexpected(Exception exception, WebRequest request) {
    return handleExceptionInternal(
        exception, null, new HttpHeaders(), HttpStatus.INTERNAL_SERVER_ERROR, request);
  }

  @Override
  protected ResponseEntity<Object> handleExceptionInternal(Exception exception, Object body,
      HttpHeaders headers, HttpStatusCode status, WebRequest request) {
    ProblemCode code = PayloadTooLargeException.isCauseOf(exception)
        ? ProblemCode.PAYLOAD_TOO_LARGE
        : ProblemCatalog.fromStatus(status.value());
    if (code == ProblemCode.INTERNAL_ERROR) {
      LOG.error("Error inesperado", exception);
    }
    ServletWebRequest web = (ServletWebRequest) request;
    try {
      problems.write(web.getRequest(), web.getResponse(), code,
          code == ProblemCode.REQUEST_INVALID ? fields(exception) : List.of(), Map.of());
    } catch (IOException failure) {
      throw new UncheckedIOException(failure);
    }
    return null; // Ya está escrita.
  }

  private static List<FieldProblem> fields(Exception exception) {
    if (exception instanceof MethodArgumentNotValidException invalid) {
      return FieldProblems.from(invalid.getBindingResult());
    }
    return exception.getCause() instanceof JacksonException json ? FieldProblems.from(json) : List.of();
  }
}
