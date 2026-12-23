package com.serbaros.traveler.identity;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.identity.domain.AuthSession;
import com.serbaros.traveler.identity.domain.AuthSession.Status;
import com.serbaros.traveler.identity.domain.LoginAttempt;
import com.serbaros.traveler.identity.domain.ReturnTo;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

class IdentityDomainTest {

  private static final Instant NOW = Instant.parse("2027-04-10T08:00:00Z");

  @ParameterizedTest
  @ValueSource(strings = {"/", "/viajes", "/perfil", "/invitacion", "/viajes/00000000-0000-4000-8000-000000000001",
      "/viajes/00000000-0000-4000-8000-000000000001/planificador/mapa"})
  void knownPagesAreKept(String page) {
    assertThat(ReturnTo.orDefault(page)).isEqualTo(page);
  }

  @ParameterizedTest
  @NullSource
  @ValueSource(strings = {"", "https://malo.example", "//malo.example", "/\\malo.example", "/viajes/..//malo.example",
      "/viajes?x=1", "/invitacion#token", "/viajes\n", "/viajes/a%2f%2fb", "javascript:alert(1)", "/api/auth/login",
      "viajes", "/desconocida"})
  void anythingElseGoesToMyTrips(String page) {
    assertThat(ReturnTo.orDefault(page)).isEqualTo("/viajes");
  }

  private static AuthSession session(Duration idleLeft, Duration ageLeft, Instant revokedAt) {
    return new AuthSession(new UUID(0, 1), new UUID(0, 2), NOW, NOW.plus(idleLeft), NOW.plus(ageLeft), revokedAt, null);
  }

  @Test
  void sessionEndsByIdleByAgeOrByRevocation() {
    Duration day = Duration.ofDays(1);
    assertThat(session(day, day, null).status(NOW)).isEqualTo(Status.ACTIVE);
    assertThat(session(Duration.ZERO, day, null).status(NOW)).isEqualTo(Status.EXPIRED);
    assertThat(session(day, Duration.ZERO, null).status(NOW)).isEqualTo(Status.EXPIRED);
    assertThat(session(day, day, NOW).status(NOW)).isEqualTo(Status.REVOKED);
    assertThat(session(Duration.ZERO, Duration.ZERO, NOW).status(NOW)).isEqualTo(Status.REVOKED);
  }

  @Test
  void useExtendsTheSessionButNeverBeyondNinetyDays() {
    assertThat(session(Duration.ofDays(1), Duration.ofDays(60), null).nextIdleExpiry(NOW))
        .isEqualTo(NOW.plus(Duration.ofDays(30)));
    assertThat(session(Duration.ofDays(1), Duration.ofDays(5), null).nextIdleExpiry(NOW))
        .isEqualTo(NOW.plus(Duration.ofDays(5)));
  }

  @Test
  void lastUseIsSavedOncePerHour() {
    AuthSession session = session(Duration.ofDays(1), Duration.ofDays(1), null);
    assertThat(session.needsTouch(NOW.plus(Duration.ofMinutes(59)))).isFalse();
    assertThat(session.needsTouch(NOW.plus(Duration.ofMinutes(60)))).isTrue();
  }

  @Test
  void reauthenticationLastsTenMinutes() {
    assertThat(AuthSession.reauthenticatedUntil(null, NOW)).isNull();
    assertThat(AuthSession.reauthenticatedUntil(NOW.minusSeconds(599), NOW)).isEqualTo(NOW.plusSeconds(1));
    assertThat(AuthSession.reauthenticatedUntil(NOW.minusSeconds(600), NOW)).isNull();
  }

  @Test
  void reauthenticationNeedsARecentLogin() {
    var attempt = new LoginAttempt(new UUID(0, 1), NOW, NOW.plusSeconds(600), "n", "v", "/viajes");
    assertThat(attempt.provesReauthentication(NOW.minusSeconds(60))).isTrue();
    assertThat(attempt.provesReauthentication(NOW.minusSeconds(61))).isFalse();
    assertThat(attempt.provesReauthentication(null)).isFalse();
  }
}
