package com.serbaros.traveler.platform;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

/** Sin PostgreSQL, la API arranca y está viva, pero no puede atender (06, §7). */
@TestPropertySource(properties = {
    "spring.datasource.url=jdbc:postgresql://localhost:1/traveler",
    "spring.datasource.hikari.connection-timeout=500",
})
class DatabaseDownTest extends HttpTestBase {

  @Test
  void isAliveButNotReady() throws Exception {
    assertThat(send(request(managementPort, "/actuator/health/liveness")).statusCode()).isEqualTo(200);
    assertThat(send(request(managementPort, "/actuator/health/readiness")).statusCode()).isEqualTo(503);
  }

  @Test
  void answersServiceUnavailable() throws Exception {
    assertProblem(send(signedIn("/api/v1/transaction")), 503, "SERVICE_UNAVAILABLE");
  }
}
