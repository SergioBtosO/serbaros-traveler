package com.serbaros.traveler.platform;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.travelertest.TestDatabase;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Una transacción atascada no puede dejar esperando sin fin a las demás ni agotar las conexiones. */
class DatabaseTimeoutTest extends ApiTestBase {

  /** Menos de los 20 s que espera la app: así recibe la respuesta en vez de cortar. */
  private static final Duration CLIENT_PATIENCE = Duration.ofSeconds(18);

  @Test
  void aLockedTripAnswersServiceUnavailable() throws Exception {
    Person owner = person("Ana");
    UUID trip = createTrip(owner, UUID.randomUUID());
    try (var stuck = TestDatabase.api("test")) {
      stuck.setAutoCommit(false);
      try (var lock = stuck.prepareStatement("SELECT id FROM trip WHERE id = ? FOR UPDATE")) {
        lock.setObject(1, trip);
        lock.execute();
      }
      Instant start = Instant.now();
      // Sin cotejar con el contrato: un 503 puede darse en cualquier operación y no se declara en cada una (09, §2).
      var delete = json(as(owner, "/api/v1/trips/" + trip).header("If-Match", "\"1\""), "DELETE", "");
      assertProblem(send(delete), 503, "SERVICE_UNAVAILABLE");
      assertThat(Duration.between(start, Instant.now())).isLessThan(CLIENT_PATIENCE);
      stuck.rollback();
    }
    assertThat(call(owner, "DELETE", "/" + trip, 1, "").statusCode()).isEqualTo(204);
  }

  @Test
  void aSlowQueryAnswersServiceUnavailable() throws Exception {
    Instant start = Instant.now();
    assertProblem(send(signedIn("/api/v1/slow-query")), 503, "SERVICE_UNAVAILABLE");
    assertThat(Duration.between(start, Instant.now())).isLessThan(CLIENT_PATIENCE);
  }
}
