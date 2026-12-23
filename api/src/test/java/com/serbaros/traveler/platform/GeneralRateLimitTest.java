package com.serbaros.traveler.platform;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

/** El límite general (09, §6), con cifras pequeñas. */
@TestPropertySource(properties = {"traveler.account-limit.requests=3", "traveler.address-limit.requests=5"})
class GeneralRateLimitTest extends ApiTestBase {

  @Test
  void requestsAreCountedPerAccountAndPerAddress() throws Exception {
    Person ana = person("Ana");
    for (int number = 0; number < 3; number++) {
      ok(get(new Person(ana.id(), ana.session(), "192.0.2." + number), ""));
    }
    var limited = get(new Person(ana.id(), ana.session(), "192.0.2.9"), "/" + UUID.randomUUID());
    assertProblem(limited, 429, "RATE_LIMITED");
    assertThat(Integer.parseInt(limited.headers().firstValue("Retry-After").orElseThrow())).isBetween(1, 60);

    for (int number = 0; number < 5; number++) {
      assertProblem(get(new Person(UUID.randomUUID(), "sin-sesion", "192.0.2.10"), ""), 401, "SESSION_EXPIRED");
    }
    Person bea = person("Bea");
    assertProblem(get(new Person(bea.id(), bea.session(), "192.0.2.10"), ""), 429, "RATE_LIMITED");
    ok(get(bea, ""));
  }
}
