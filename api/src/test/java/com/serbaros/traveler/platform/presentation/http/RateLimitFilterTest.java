package com.serbaros.traveler.platform.presentation.http;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;

class RateLimitFilterTest {

  private Instant now = Instant.parse("2027-04-10T08:00:00Z");
  private final RateLimitFilter limit =
      new RateLimitFilter(List.of(limit(2), limit(1)), () -> now, null);

  private static RateLimitFilter.Limit limit(int requests) {
    return new RateLimitFilter.Limit(null, null, requests, Duration.ofMinutes(10));
  }

  @Test
  void countsPerLimitAndClientUntilTheWindowEnds() {
    assertThat(limit.secondsToWait(0, "a")).isZero();
    assertThat(limit.secondsToWait(0, "a")).isZero();
    now = now.plusSeconds(100);
    assertThat(limit.secondsToWait(0, "a")).isEqualTo(500);
    assertThat(limit.secondsToWait(1, "a")).isZero();
    assertThat(limit.secondsToWait(1, "a")).isPositive();
    assertThat(limit.secondsToWait(0, "b")).isZero();
    now = now.plusSeconds(500);
    assertThat(limit.secondsToWait(0, "a")).isZero();
  }

  @Test
  void whenFullNewAddressesShareACounter() {
    for (int client = 0; client < 10_000; client++) {
      limit.secondsToWait(0, "c" + client);
    }
    assertThat(limit.secondsToWait(0, "x")).isZero();
    assertThat(limit.secondsToWait(0, "y")).isZero();
    assertThat(limit.secondsToWait(0, "z")).isPositive();
    assertThat(limit.secondsToWait(0, "c1")).isZero();
  }

  @Test
  void ipv6CountsTheNetwork() {
    assertThat(RateLimitFilter.network("2001:db8:1:2::1")).isEqualTo(RateLimitFilter.network("2001:db8:1:2:ffff::9"))
        .isNotEqualTo(RateLimitFilter.network("2001:db8:1:3::1"));
    assertThat(RateLimitFilter.network("192.0.2.1")).isEqualTo("192.0.2.1");
  }
}
