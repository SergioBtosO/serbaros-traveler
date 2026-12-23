package com.serbaros.traveler.platform.presentation.http;

import java.util.List;
import java.util.Map;
import org.springframework.validation.Errors;
import org.springframework.validation.FieldError;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.exc.MismatchedInputException;
import tools.jackson.databind.exc.UnrecognizedPropertyException;

/**
 * Convierte errores de Jackson y de validación en {@link FieldProblem}.
 *
 * <p>Los nombres de campos desconocidos y las claves de un mapa los escribe el cliente, así que
 * tampoco salen: el puntero se queda en el objeto que los contiene.
 */
final class FieldProblems {

  private static final int MAX_ERRORS = 100;
  private static final int MAX_POINTER = 500;

  private FieldProblems() {}

  static List<FieldProblem> from(JacksonException exception) {
    if (!(exception instanceof MismatchedInputException)) {
      return List.of(); // JSON mal formado: no hay un campo que señalar.
    }
    boolean unknownField = exception instanceof UnrecognizedPropertyException;
    List<JacksonException.Reference> path = exception.getPath();
    int known = unknownField ? path.size() - 1 : path.size();
    StringBuilder pointer = new StringBuilder();
    for (JacksonException.Reference step : path.subList(0, Math.max(known, 0))) {
      if (isMap(step.from())) {
        break;
      }
      append(pointer, step.getPropertyName() != null ? step.getPropertyName() : "" + step.getIndex());
    }
    return List.of(problem(pointer, unknownField ? "UNKNOWN_FIELD" : "INVALID_VALUE"));
  }

  static List<FieldProblem> from(Errors errors) {
    return errors.getFieldErrors().stream().limit(MAX_ERRORS).map(FieldProblems::from).toList();
  }

  private static FieldProblem from(FieldError error) {
    StringBuilder pointer = new StringBuilder();
    for (String step : error.getField().split("[.\\[]")) {
      boolean index = step.endsWith("]");
      String name = index ? step.substring(0, step.length() - 1) : step;
      if (index && !name.matches("\\d+")) {
        break;
      }
      append(pointer, name);
    }
    return problem(pointer, code(error));
  }

  private static String code(FieldError error) {
    return switch (error.getCode()) {
      case "NotNull", "NotBlank", "NotEmpty" -> "REQUIRED";
      case "Size" -> error.getRejectedValue() instanceof CharSequence text && isTooLong(error, text)
          ? "TOO_LONG" : "INVALID_SIZE";
      case "Text" -> error.getDefaultMessage(); // El propio código: véase la anotación.
      case null, default -> "INVALID_VALUE";
    };
  }

  /** Spring entrega los atributos de {@code @Size} por orden alfabético: campo, max, min. */
  private static boolean isTooLong(FieldError error, CharSequence text) {
    Object[] arguments = error.getArguments();
    return arguments != null && arguments.length > 1
        && arguments[1] instanceof Integer max && text.length() > max;
  }

  private static boolean isMap(Object from) {
    return from instanceof Map || from instanceof Class<?> type && Map.class.isAssignableFrom(type);
  }

  private static void append(StringBuilder pointer, String step) {
    pointer.append('/').append(step.replace("~", "~0").replace("/", "~1"));
  }

  private static FieldProblem problem(StringBuilder pointer, String code) {
    return new FieldProblem(pointer.length() > MAX_POINTER ? "" : pointer.toString(), code);
  }
}
