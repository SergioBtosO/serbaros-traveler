package com.serbaros.traveler.access.infrastructure.persistence;

import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.sql.SQLException;
import java.util.function.Supplier;
import org.springframework.dao.DataIntegrityViolationException;

/** {@code access} no lee {@code trip_member}: que el integrante sea del viaje lo dice la clave foránea. */
final class References {

  private static final String FOREIGN_KEY_VIOLATION = "23503";

  private References() {}

  static <T> T checked(Supplier<T> write) {
    try {
      return write.get();
    } catch (DataIntegrityViolationException violation) {
      if (violation.getMostSpecificCause() instanceof SQLException cause
          && FOREIGN_KEY_VIOLATION.equals(cause.getSQLState())) {
        throw new ProblemException(ProblemCode.REFERENCE_INVALID);
      }
      throw violation;
    }
  }
}
