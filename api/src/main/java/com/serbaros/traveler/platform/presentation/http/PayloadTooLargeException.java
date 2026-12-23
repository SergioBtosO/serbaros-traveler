package com.serbaros.traveler.platform.presentation.http;

import java.io.IOException;
import org.apache.tomcat.util.http.InvalidParameterException;

/** El cuerpo pasa del límite. Es {@link IOException} porque salta al leer el flujo. */
public final class PayloadTooLargeException extends IOException {

  PayloadTooLargeException() {
    super("Cuerpo demasiado grande");
  }

  /** Jackson y Spring la envuelven. Los formularios los limita Tomcat, con su propia excepción. */
  public static boolean isCauseOf(Throwable throwable) {
    for (Throwable cause = throwable; cause != null; cause = cause.getCause()) {
      if (cause instanceof PayloadTooLargeException
          || cause instanceof InvalidParameterException form && form.getErrorCode() == 413) {
        return true;
      }
    }
    return false;
  }
}
