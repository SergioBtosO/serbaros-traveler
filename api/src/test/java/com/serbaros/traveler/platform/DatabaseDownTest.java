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

  /** Sin poder comprobar la sesión no es un 401: la app borraría o bloquearía su copia sin motivo. */
  @Test
  void sessionThatCannotBeCheckedIsNot401() throws Exception {
    assertProblem(send(anonymous("/api/v1/me").header("Cookie", "__Host-traveler_session=" + "a".repeat(43))),
        503, "SERVICE_UNAVAILABLE");
  }

  @Test
  void loginGoesBackToTheApp() throws Exception {
    var response = send(bare("/api/auth/login?returnTo=/perfil"));
    assertThat(response.statusCode()).isEqualTo(302);
    assertThat(response.headers().firstValue("Location")).hasValue("/perfil?authError=LOGIN_FAILED");
  }
}
