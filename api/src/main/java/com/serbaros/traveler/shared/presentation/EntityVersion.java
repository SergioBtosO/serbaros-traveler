package com.serbaros.traveler.shared.presentation;

import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.util.regex.Pattern;

/** Versión de un agregado en {@code If-Match} y {@code ETag}: un entero entre comillas (09, §1). */
public final class EntityVersion {

  private static final Pattern FORMAT = Pattern.compile("\"([1-9][0-9]{0,8})\"");

  private EntityVersion() {}

  public static int required(String ifMatch) {
    if (ifMatch == null) {
      throw new ProblemException(ProblemCode.PRECONDITION_REQUIRED);
    }
    var match = FORMAT.matcher(ifMatch);
    if (!match.matches()) {
      throw new ProblemException(ProblemCode.REQUEST_INVALID);
    }
    return Integer.parseInt(match.group(1));
  }

  /** Una de las dos cabeceras, nunca ambas. {@code null} con {@code If-None-Match: *}: aún no existe. */
  public static Integer orNew(String ifMatch, String ifNoneMatch) {
    if (ifNoneMatch == null) {
      return required(ifMatch);
    }
    if (ifMatch != null) {
      throw new ProblemException(ProblemCode.PRECONDITION_REQUIRED);
    }
    if (!"*".equals(ifNoneMatch)) {
      throw new ProblemException(ProblemCode.REQUEST_INVALID);
    }
    return null;
  }

  public static String etag(int version) {
    return "\"" + version + "\"";
  }
}
