package com.serbaros.traveler.identity;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.platform.HttpTestBase;
import com.serbaros.travelertest.FakeLogto;
import com.serbaros.travelertest.TestDatabase;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.IntStream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.yaml.snakeyaml.Yaml;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** El acceso completo por HTTP, con PostgreSQL y un proveedor que firma de verdad (07, §10). */
@ExtendWith(OutputCaptureExtension.class)
class IdentityHttpTest extends HttpTestBase {

  private static final FakeLogto LOGTO = new FakeLogto();
  private static final String SESSION = "__Host-traveler_session";
  private static final String LOGIN = "__Host-traveler_login";
  private static final String DATABASE = "test"; // El nombre por defecto de Testcontainers.
  private static int lastAddress;

  private final String subject = "sub-" + UUID.randomUUID();
  /** Una IP por prueba: así no comparten el límite de accesos. */
  private String address;

  @DynamicPropertySource
  static void provider(DynamicPropertyRegistry registry) {
    LOGTO.register(registry);
  }

  @BeforeEach
  void newAddress() {
    lastAddress++;
    address = "198.51.100." + lastAddress;
  }

  @AfterEach
  void providerIsUp() {
    LOGTO.setDown(false);
  }

  // --- Utilidades

  private record Started(URI providerUrl, String cookie) {

    String state() {
      return FakeLogto.parameters(providerUrl.getRawQuery()).get("state");
    }
  }

  private HttpRequest.Builder navigation(String path) {
    return bare(path).header("X-Forwarded-For", address).header("Sec-Fetch-Site", "cross-site");
  }

  private Started start(String query, String session) throws Exception {
    HttpRequest.Builder request = navigation("/api/auth/login" + query);
    HttpResponse<String> response = send(session == null ? request : request.header("Cookie", SESSION + "=" + session));
    assertThat(response.statusCode()).isEqualTo(302);
    return new Started(URI.create(location(response)), cookie(response, LOGIN));
  }

  private HttpResponse<String> callback(Started started, String code) throws Exception {
    return send(navigation("/api/auth/callback?state=" + started.state() + (code == null ? "" : "&code=" + code))
        .header("Cookie", LOGIN + "=" + started.cookie()));
  }

  private String signIn(Map<String, Object> claims) throws Exception {
    Started started = start("", null);
    HttpResponse<String> response = callback(started, LOGTO.signIn(started.providerUrl(), subject, claims));
    assertThat(location(response)).isEqualTo("/viajes");
    return cookie(response, SESSION);
  }

  private HttpRequest.Builder as(String session, String path) {
    return anonymous(path).header("Cookie", SESSION + "=" + session);
  }

  private JsonNode me(String session) throws Exception {
    HttpResponse<String> response = send(as(session, "/api/v1/me"));
    assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
    assertCommonHeaders(response);
    return JsonMapper.shared().readTree(response.body());
  }

  private static String location(HttpResponse<?> response) {
    return response.headers().firstValue("Location").orElseThrow();
  }

  /** Valor de la cookie, o {@code null} si la respuesta no la pone. */
  private static String cookie(HttpResponse<?> response, String name) {
    return response.headers().allValues("Set-Cookie").stream().filter(value -> value.startsWith(name + "="))
        .map(value -> value.substring(name.length() + 1, value.indexOf(';'))).findFirst().orElse(null);
  }

  private static byte[] sha256(String value) throws Exception {
    return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.US_ASCII));
  }

  private static int update(String sql, Object... values) throws SQLException {
    try (var connection = TestDatabase.api(DATABASE); var statement = connection.prepareStatement(sql)) {
      for (int index = 0; index < values.length; index++) {
        statement.setObject(index + 1, values[index]);
      }
      return statement.executeUpdate();
    }
  }

  private static long count(String sql, Object... values) throws SQLException {
    try (var connection = TestDatabase.migrator(DATABASE); var statement = connection.prepareStatement(sql)) {
      for (int index = 0; index < values.length; index++) {
        statement.setObject(index + 1, values[index]);
      }
      try (var rows = statement.executeQuery()) {
        rows.next();
        return rows.getLong(1);
      }
    }
  }

  private long audited(String action, String userId) throws SQLException {
    return count("SELECT count(*) FROM security_audit_event WHERE action = ? AND target_id = ?::uuid"
        + " AND outcome = 'success' AND correlation_id IS NOT NULL", action, userId);
  }

  // --- Entrar

  @Test
  void loginAsksLogtoWithPkceStateAndNonce() throws Exception {
    HttpResponse<String> response = send(navigation("/api/auth/login?returnTo=/perfil"));
    assertThat(response.headers().allValues("Cache-Control")).containsExactly("no-store");
    assertThat(response.headers().allValues("Set-Cookie")).singleElement().asString()
        .startsWith(LOGIN + "=").contains("Max-Age=600", "Path=/", "Secure", "HttpOnly", "SameSite=Lax")
        .doesNotContain("Domain");
    URI url = URI.create(location(response));
    assertThat(url.toString()).startsWith(LOGTO.issuer() + "/auth?");
    assertThat(FakeLogto.parameters(url.getRawQuery()))
        .containsEntry("response_type", "code").containsEntry("client_id", FakeLogto.CLIENT)
        .containsEntry("scope", "openid email").containsEntry("code_challenge_method", "S256")
        .containsEntry("redirect_uri", ORIGIN + "/api/auth/callback")
        .containsKeys("state", "nonce", "code_challenge").doesNotContainKeys("prompt", "max_age", "code_verifier");
  }

  @Test
  void firstLoginCreatesTheAccountAndTheSession() throws Exception {
    Started started = start("?returnTo=/perfil", null);
    HttpResponse<String> response = callback(started, LOGTO.signIn(started.providerUrl(), subject, Map.of()));

    assertThat(response.statusCode()).isEqualTo(302);
    assertThat(location(response)).isEqualTo("/perfil");
    assertThat(cookie(response, LOGIN)).isEmpty();
    assertThat(response.headers().allValues("Set-Cookie")).filteredOn(value -> value.startsWith(SESSION))
        .singleElement().asString().contains("Path=/", "Secure", "HttpOnly", "SameSite=Strict", "Max-Age=7776000")
        .doesNotContain("Domain");

    String session = cookie(response, SESSION);
    JsonNode me = me(session);
    assertThat(me.get("version").asInt()).isEqualTo(1);
    assertThat(me.get("displayName").isNull()).isTrue();
    assertThat(me.get("email").asString()).isEqualTo(subject + "@example.com");
    assertThat(me.get("reauthenticatedUntil").isNull()).isTrue();
    assertThat(audited("account_created", me.get("id").asString())).isOne();
    // En la base de datos solo está el hash.
    assertThat(count("SELECT count(*) FROM auth_session WHERE token_hash = ?", (Object) sha256(session))).isOne();
  }

  @Test
  void everyLoginIsANewSessionOfTheSameAccount() throws Exception {
    String first = signIn(Map.of());
    String second = signIn(Map.of());
    assertThat(second).isNotEqualTo(first);
    assertThat(me(second).get("id")).isEqualTo(me(first).get("id"));
    assertThat(audited("account_created", me(first).get("id").asString())).isOne();
  }

  @Test
  void simultaneousFirstLoginsCreateOneAccount() throws Exception {
    List<Callable<String>> logins = new ArrayList<>();
    for (int login = 0; login < 5; login++) {
      logins.add(() -> signIn(Map.of()));
    }
    try (var threads = Executors.newFixedThreadPool(5)) {
      for (Future<String> login : threads.invokeAll(logins)) {
        me(login.get());
      }
    }
    assertThat(count("SELECT count(*) FROM user_account WHERE subject = ?", subject)).isOne();
  }

  /** {@code Boolean} de verdad: ni ausente, ni falso, ni el texto «true». */
  static List<Map<String, Object>> unverifiedEmails() {
    Map<String, Object> missing = new HashMap<>();
    missing.put("email_verified", null);
    return List.of(Map.of("email_verified", false), Map.of("email_verified", "true"), missing,
        Map.of("email", "a".repeat(250) + "@example.com"));
  }

  @ParameterizedTest
  @MethodSource("unverifiedEmails")
  void unverifiedEmailIsNotSaved(Map<String, Object> claims) throws Exception {
    assertThat(me(signIn(claims)).get("email").isNull()).isTrue();
  }

  @Test
  void emailFollowsTheProviderOnEveryLogin() throws Exception {
    signIn(Map.of());
    JsonNode changed = me(signIn(Map.of("email", "nuevo@example.com")));
    assertThat(changed.get("email").asString()).isEqualTo("nuevo@example.com");
    assertThat(changed.get("version").asInt()).isEqualTo(2);
    assertThat(me(signIn(Map.of("email_verified", false))).get("email").isNull()).isTrue();
  }

  static List<Map<String, Object>> badIdTokens() {
    Instant past = Instant.now().minusSeconds(3_600);
    return List.of(Map.of("aud", "otra-app"), Map.of("iss", "https://otro.example/oidc"),
        Map.of("nonce", "otro"), Map.of("exp", past, "iat", past.minusSeconds(60)));
  }

  @ParameterizedTest
  @MethodSource("badIdTokens")
  void invalidIdTokenIsRejected(Map<String, Object> claims) throws Exception {
    Started started = start("?returnTo=/perfil", null);
    HttpResponse<String> response = callback(started, LOGTO.signIn(started.providerUrl(), subject, claims));
    assertFailed(response, "/perfil", "LOGIN_FAILED");
    assertThat(count("SELECT count(*) FROM user_account WHERE subject = ?", subject)).isZero();
  }

  private static void assertFailed(HttpResponse<String> response, String page, String error) {
    assertThat(response.statusCode()).isEqualTo(302);
    assertThat(location(response)).isEqualTo(page + "?authError=" + error);
    assertThat(cookie(response, SESSION)).isNull();
  }

  @Test
  void attemptIsOnlyForItsBrowserAndOnlyOnce() throws Exception {
    Started mine = start("", null);
    Started other = start("", null);
    String code = LOGTO.signIn(mine.providerUrl(), subject, Map.of());

    assertFailed(callback(new Started(mine.providerUrl(), other.cookie()), code), "/viajes", "LOGIN_EXPIRED");
    assertFailed(send(navigation("/api/auth/callback?state=" + mine.state() + "&code=" + code)),
        "/viajes", "LOGIN_EXPIRED");
    assertThat(cookie(callback(mine, code), SESSION)).isNotBlank(); // El intento ajeno no lo gastó.
    assertFailed(callback(mine, code), "/viajes", "LOGIN_EXPIRED");
  }

  @Test
  void expiredAttemptIsRejected() throws Exception {
    Started started = start("", null);
    update("UPDATE login_attempt SET expires_at = now() - interval '1 minute' WHERE state_hash = ?", (Object) sha256(started.state()));
    assertFailed(callback(started, LOGTO.signIn(started.providerUrl(), subject, Map.of())),
        "/viajes", "LOGIN_EXPIRED");
  }

  @Test
  void cancelledUnknownCodeAndOutageGoBackToTheApp() throws Exception {
    assertFailed(callback(start("?returnTo=/perfil", null), null), "/perfil", "LOGIN_FAILED");
    assertFailed(callback(start("", null), "inventado"), "/viajes", "LOGIN_FAILED");
    Started started = start("", null);
    LOGTO.setDown(true);
    assertFailed(callback(started, "x"), "/viajes", "PROVIDER_UNAVAILABLE");
  }

  @Test
  void loginNeverShowsJson() throws Exception {
    assertFailed(send(navigation("/api/auth/login?purpose=otro")), "/viajes", "LOGIN_FAILED");
    assertFailed(send(navigation("/api/auth/login?purpose=reauth&returnTo=/perfil")), "/perfil", "SESSION_EXPIRED");
    assertFailed(send(navigation("/api/auth/callback")), "/viajes", "LOGIN_EXPIRED");
  }

  @Test
  void identityBeingDeletedCannotEnter() throws Exception {
    update("INSERT INTO identity_deletion (issuer, subject) VALUES (?, ?)", LOGTO.issuer(), subject);
    Started started = start("", null);
    assertFailed(callback(started, LOGTO.signIn(started.providerUrl(), subject, Map.of())),
        "/viajes", "LOGIN_FAILED");
    assertThat(count("SELECT count(*) FROM user_account WHERE subject = ?", subject)).isZero();
  }

  @Test
  void loginIsLimitedPerAddress() throws Exception {
    for (int request = 0; request < 30; request++) {
      start("", null);
    }
    HttpResponse<String> response = send(navigation("/api/auth/%6cogin")); // Codificada es la misma ruta.
    assertProblem(response, 429, "RATE_LIMITED");
    assertThat(Integer.parseInt(response.headers().firstValue("Retry-After").orElseThrow())).isBetween(1, 600);
    address = "198.51.100.250";
    start("", null);
  }

  // --- Sesión

  @Test
  void sessionExpiresByIdleAndByAge() throws Exception {
    for (String column : List.of("idle_expires_at", "expires_at")) {
      String session = signIn(Map.of());
      update("UPDATE auth_session SET " + column + " = now() - interval '1 minute' WHERE token_hash = ?", (Object) sha256(session));
      assertProblem(send(as(session, "/api/v1/me")), 401, "SESSION_EXPIRED");
    }
  }

  @Test
  void useExtendsTheSessionAtMostOncePerHour() throws Exception {
    String session = signIn(Map.of());
    String touched = "SELECT count(*) FROM auth_session WHERE token_hash = ? AND last_seen_at > now() - interval '1 minute'"
        + " AND idle_expires_at > now() + interval '29 days'";
    update("UPDATE auth_session SET last_seen_at = now() - interval '59 minutes', idle_expires_at = now()"
        + " + interval '1 day' WHERE token_hash = ?", (Object) sha256(session));
    me(session);
    assertThat(count(touched, (Object) sha256(session))).isZero();
    update("UPDATE auth_session SET last_seen_at = now() - interval '61 minutes' WHERE token_hash = ?",
        (Object) sha256(session));
    me(session);
    assertThat(count(touched, (Object) sha256(session))).isOne();
  }

  @Test
  void unknownSessionIsExpiredAndTheMarkOfADeletedAccountIsRevoked() throws Exception {
    String deleted = "d".repeat(43);
    update("INSERT INTO revoked_session (token_hash, expires_at) VALUES (?, now() + interval '1 day')"
        + " ON CONFLICT DO NOTHING", (Object) sha256(deleted));
    assertProblem(send(as(deleted, "/api/v1/me")), 401, "SESSION_REVOKED");
    assertProblem(send(as("e".repeat(43), "/api/v1/me")), 401, "SESSION_EXPIRED");
    assertProblem(send(as("no-es-un-token", "/api/v1/me")), 401, "SESSION_EXPIRED");
  }

  // --- CSRF

  @ParameterizedTest
  @CsvSource(nullValues = "-", value = {
      "-, same-origin, web/1.0.0",
      "https://otro.test, same-origin, web/1.0.0",
      "https://traveler.test.malo.example, same-origin, web/1.0.0",
      "null, same-origin, web/1.0.0",
      "https://traveler.test, same-site, web/1.0.0",
      "https://traveler.test, cross-site, web/1.0.0",
      "https://traveler.test, same-origin, -",
      "https://traveler.test, same-origin, '<script>'",
  })
  void changesFromAnotherOriginAreRejected(String origin, String site, String client) throws Exception {
    String session = signIn(Map.of());
    HttpRequest.Builder request = bare("/api/auth/logout").header("Cookie", SESSION + "=" + session)
        .POST(BodyPublishers.noBody());
    Map<String, String> headers = new HashMap<>();
    headers.put("Origin", origin);
    headers.put("Sec-Fetch-Site", site);
    headers.put("X-Traveler-Client", client);
    headers.forEach((name, value) -> {
      if (value != null) {
        request.header(name, value);
      }
    });
    assertProblem(send(request), 403, "CSRF_REJECTED");
    me(session); // No cerró nada.
  }

  @Test
  void browserWithoutFetchMetadataIsAccepted() throws Exception {
    assertThat(send(bare("/api/auth/logout").header("Origin", ORIGIN).header("X-Traveler-Client", "web/1.0.0")
        .POST(BodyPublishers.noBody())).statusCode()).isEqualTo(200);
  }

  // --- Salir

  private HttpResponse<String> post(HttpRequest.Builder request) throws IOException, InterruptedException {
    return send(request.POST(BodyPublishers.noBody()));
  }

  private void assertSignedOut(HttpResponse<String> response) {
    assertThat(response.statusCode()).isEqualTo(200);
    assertThat(response.headers().allValues("Set-Cookie")).singleElement().asString()
        .startsWith(SESSION + "=;").contains("Max-Age=0", "Path=/", "Secure", "HttpOnly", "SameSite=Strict");
    JsonNode body = JsonMapper.shared().readTree(response.body());
    assertThat(body.propertyNames()).containsExactly("logoutUrl");
    URI url = URI.create(body.get("logoutUrl").asString());
    assertThat(url.toString()).startsWith(LOGTO.issuer() + "/session/end?");
    assertThat(FakeLogto.parameters(url.getRawQuery())).isEqualTo(
        Map.of("client_id", FakeLogto.CLIENT, "post_logout_redirect_uri", ORIGIN + "/"));
  }

  @Test
  void signOutRevokesOnlyThisSessionAndCanBeRepeated() throws Exception {
    String session = signIn(Map.of());
    String other = signIn(Map.of());
    assertSignedOut(post(as(session, "/api/auth/logout")));
    assertProblem(send(as(session, "/api/v1/me")), 401, "SESSION_REVOKED");
    assertSignedOut(post(as(session, "/api/auth/logout")));
    assertSignedOut(post(anonymous("/api/auth/logout")));
    me(other);
  }

  @Test
  void signOutIsNotAGet() throws Exception {
    String session = signIn(Map.of());
    assertThat(send(as(session, "/api/auth/logout")).statusCode()).isEqualTo(400);
    me(session);
  }

  @Test
  void signOutEverywhereRevokesAllAndNeedsASession() throws Exception {
    String session = signIn(Map.of());
    String other = signIn(Map.of());
    String id = me(session).get("id").asString();
    assertSignedOut(post(as(session, "/api/auth/logout-all")));
    assertProblem(send(as(other, "/api/v1/me")), 401, "SESSION_REVOKED");
    assertThat(audited("all_sessions_closed", id)).isOne();
    assertProblem(post(as(session, "/api/auth/logout-all")), 401, "SESSION_REVOKED");
  }

  // --- Aviso de Logto

  private HttpResponse<String> notice(String token) throws Exception {
    return send(bare("/api/auth/backchannel-logout").header("Content-Type", "application/x-www-form-urlencoded")
        .POST(BodyPublishers.ofString("logout_token=" + token)));
  }

  @Test
  void noticeClosesTheSessionsOfThatProviderSession() throws Exception {
    String session = signIn(Map.of("sid", "sid-1-" + subject));
    String other = signIn(Map.of("sid", "sid-2-" + subject));
    String id = me(session).get("id").asString();
    String token = LOGTO.logoutToken(Map.of("sub", subject, "sid", "sid-1-" + subject), "logout+jwt", false);

    assertThat(notice(token).statusCode()).isEqualTo(200);
    assertThat(notice(token).statusCode()).isEqualTo(200);
    assertProblem(send(as(session, "/api/v1/me")), 401, "SESSION_REVOKED");
    me(other);
    assertThat(audited("sessions_closed_by_provider", id)).isOne();
  }

  @Test
  void noticeWithoutSessionClosesTheAccountButNotLaterLogins() throws Exception {
    String session = signIn(Map.of("sid", "s-" + subject));
    String old = LOGTO.logoutToken(Map.of("sub", subject, "iat", Instant.now().minusSeconds(60)), "JWT", false);
    assertThat(notice(old).statusCode()).isEqualTo(200);
    me(session); // Entró después del aviso: repetir uno antiguo no la cierra.
    assertThat(notice(LOGTO.logoutToken(Map.of("sub", subject), "JWT", false)).statusCode()).isEqualTo(200);
    assertProblem(send(as(session, "/api/v1/me")), 401, "SESSION_REVOKED");
  }

  @Test
  void noticeAlsoClosesASessionSavedWithoutProviderSession() throws Exception {
    String session = signIn(Map.of());
    notice(LOGTO.logoutToken(Map.of("sub", subject, "sid", "desconocida"), "logout+jwt", false));
    assertProblem(send(as(session, "/api/v1/me")), 401, "SESSION_REVOKED");
  }

  @Test
  void invalidNoticeIsRejected() throws Exception {
    String session = signIn(Map.of());
    Map<String, Object> sub = Map.of("sub", subject);
    Instant past = Instant.now().minusSeconds(3_600);
    List<String> tokens = List.of("no-es-un-jwt", "x".repeat(8_193),
        LOGTO.logoutToken(sub, "logout+jwt", true),
        LOGTO.logoutToken(Map.of(), "logout+jwt", false),
        LOGTO.logoutToken(sub, "at+jwt", false),
        LOGTO.logoutToken(Map.of("sub", subject, "nonce", "n"), "logout+jwt", false),
        LOGTO.logoutToken(Map.of("sub", subject, "aud", "otra-app"), "logout+jwt", false),
        LOGTO.logoutToken(Map.of("sub", subject, "iss", "https://otro.example/oidc"), "logout+jwt", false),
        LOGTO.logoutToken(Map.of("sub", subject, "exp", past), "logout+jwt", false),
        LOGTO.logoutToken(Map.of("sub", subject, "events", Map.of("otro", Map.of())), "logout+jwt", false));
    for (int index = 0; index < tokens.size(); index++) {
      assertThat(notice(tokens.get(index)).body()).as("aviso %d", index).contains("LOGOUT_TOKEN_INVALID");
    }
    me(session);
  }

  // --- Identificarse otra vez

  @Test
  void reauthenticationReplacesTheSession() throws Exception {
    String session = signIn(Map.of());
    Started started = start("?purpose=reauth&returnTo=/perfil", session);
    assertThat(FakeLogto.parameters(started.providerUrl().getRawQuery()))
        .containsEntry("prompt", "login").containsEntry("max_age", "0");
    HttpResponse<String> response = callback(started, LOGTO.signIn(started.providerUrl(), subject, Map.of()));

    assertThat(location(response)).isEqualTo("/perfil");
    Instant until = Instant.parse(me(cookie(response, SESSION)).get("reauthenticatedUntil").asString());
    assertThat(until).isBetween(Instant.now().plusSeconds(570), Instant.now().plusSeconds(600));
    assertProblem(send(as(session, "/api/v1/me")), 401, "SESSION_REVOKED");
  }

  @Test
  void reauthenticationNeedsTheSameAccountARecentLoginAndTheSession() throws Exception {
    String session = signIn(Map.of());
    Map<String, Object> withoutTime = new HashMap<>();
    withoutTime.put("auth_time", null);
    for (Map<String, Object> claims : List.of(withoutTime,
        Map.<String, Object>of("auth_time", Instant.now().getEpochSecond() - 120),
        Map.<String, Object>of("sub", "otra-" + subject))) {
      Started started = start("?purpose=reauth", session);
      assertFailed(callback(started, LOGTO.signIn(started.providerUrl(), subject, claims)),
          "/viajes", "REAUTH_FAILED");
      me(session);
    }
    assertThat(count("SELECT count(*) FROM user_account WHERE subject = ?", "otra-" + subject)).isZero();

    Started started = start("?purpose=reauth", session);
    post(as(session, "/api/auth/logout"));
    assertFailed(callback(started, LOGTO.signIn(started.providerUrl(), subject, Map.of())),
        "/viajes", "REAUTH_FAILED");
  }

  // --- Mi cuenta

  private HttpResponse<String> rename(String session, String version, String body) throws Exception {
    HttpRequest.Builder request = as(session, "/api/v1/me");
    return send(json(version == null ? request : request.header("If-Match", version), "PATCH", body));
  }

  @Test
  void renameNeedsTheCurrentVersion() throws Exception {
    String session = signIn(Map.of());
    HttpResponse<String> renamed = rename(session, "\"1\"", "{\"displayName\":\"  Ana Prueba \"}");
    assertThat(renamed.statusCode()).isEqualTo(200);
    assertThat(renamed.headers().firstValue("ETag")).hasValue("\"2\"");
    assertThat(me(session).get("displayName").asString()).isEqualTo("Ana Prueba");

    JsonNode conflict = assertProblem(rename(session, "\"1\"", "{\"displayName\":\"Otra\"}"), 409, "VERSION_CONFLICT");
    assertThat(conflict.get("aggregate").get("type").asString()).isEqualTo("UserAccount");
    assertThat(conflict.get("aggregate").get("id")).isEqualTo(me(session).get("id"));
    assertThat(conflict.get("aggregate").get("currentVersion").asInt()).isEqualTo(2);

    assertProblem(rename(session, null, "{\"displayName\":\"Otra\"}"), 400, "PRECONDITION_REQUIRED");
    for (String invalid : List.of("2", "W/\"2\"", "\"0\"", "*", "\"99999999999\"")) {
      assertProblem(rename(session, invalid, "{\"displayName\":\"Otra\"}"), 400, "REQUEST_INVALID");
    }
  }

  @Test
  void nameCountsUnicodeCharacters() throws Exception {
    String session = signIn(Map.of());
    String emojis = "😀".repeat(60);
    assertThat(rename(session, "\"1\"", "{\"displayName\":\"" + emojis + "\"}").statusCode()).isEqualTo(200);
    assertThat(me(session).get("displayName").asString()).isEqualTo(emojis);
  }

  @ParameterizedTest
  @CsvSource(delimiter = '|', value = {
      "{}                              | INVALID_VALUE",
      "{\"displayName\":null}          | REQUIRED",
      "{\"displayName\":\"   \"}       | REQUIRED",
      "{\"displayName\":\"a\\u0000b\"} | INVALID_VALUE",
      "{\"displayName\":\"a\\ud83d\"}  | INVALID_VALUE",
      "{\"displayName\":\"LARGO\"}     | TOO_LONG",
      "{\"displayName\":7}             | INVALID_VALUE",
  })
  void invalidNameIsRejected(String body, String code) throws Exception {
    JsonNode problem = assertProblem(
        rename(signIn(Map.of()), "\"1\"", body.replace("LARGO", "a".repeat(61))), 400, "REQUEST_INVALID");
    assertThat(problem.get("errors").get(0).get("pointer").asString()).isEqualTo("/displayName");
    assertThat(problem.get("errors").get(0).get("code").asString()).isEqualTo(code);
  }

  @Test
  void meIsNever304() throws Exception {
    assertThat(send(as(signIn(Map.of()), "/api/v1/me").header("If-None-Match", "\"1\"")).statusCode()).isEqualTo(200);
  }

  private HttpResponse<String> seen(String session, List<String> keys) throws Exception {
    return send(json(as(session, "/api/v1/me/seen-notifications"), "POST",
        JsonMapper.shared().writeValueAsString(Map.of("keys", keys))));
  }

  @Test
  void seenNotificationsOnlyGrowUpToTheLimit() throws Exception {
    String session = signIn(Map.of());
    assertThat(seen(session, List.of("b", "a")).statusCode()).isEqualTo(204);
    assertThat(seen(session, List.of("a", "c")).statusCode()).isEqualTo(204);
    JsonNode me = me(session);
    assertThat(me.get("seenNotificationKeys").valueStream().map(JsonNode::asString)).containsExactly("a", "b", "c");
    assertThat(me.get("version").asInt()).isEqualTo(1);

    for (int block = 0; block < 10; block++) {
      int first = block * 200;
      seen(session, IntStream.range(first, first + 200).mapToObj(key -> "k" + key).toList());
    }
    assertThat(me(session).get("seenNotificationKeys").valueStream().map(JsonNode::asString))
        .hasSize(2_000).contains("k0", "k1999").doesNotContain("a", "b", "c");
  }

  @Test
  void invalidSeenNotificationsAreRejected() throws Exception {
    String session = signIn(Map.of());
    for (List<String> keys : List.of(List.<String>of(), List.of("a", "a"), List.of(""), List.of("a".repeat(201)),
        IntStream.range(0, 201).mapToObj(Integer::toString).toList())) {
      assertProblem(seen(session, keys), 400, "REQUEST_INVALID");
    }
  }

  // --- Contrato y privacidad

  /** Los nombres de los campos y las cabeceras son los del YAML, ni uno más ni uno menos. */
  @Test
  @SuppressWarnings("unchecked")
  void responsesHaveTheFieldsOfTheContract() throws Exception {
    Map<String, Object> contract = new Yaml().load(Files.readString(Path.of("openapi/traveler-v1.yaml")));
    var schemas = (Map<String, Map<String, Object>>) ((Map<String, Object>) contract.get("components")).get("schemas");
    String session = signIn(Map.of());
    assertThat(me(session).propertyNames())
        .containsExactlyInAnyOrderElementsOf((List<String>) schemas.get("Me").get("required"));
    assertThat(JsonMapper.shared().readTree(post(as(session, "/api/auth/logout")).body()).propertyNames())
        .containsExactlyInAnyOrderElementsOf((List<String>) schemas.get("LogoutResponse").get("required"));
  }

  @ParameterizedTest
  @ValueSource(booleans = {true, false})
  void secretsNeverReachTheLogs(boolean valid, CapturedOutput output) throws Exception {
    Started started = start("?returnTo=/perfil", null);
    String code = LOGTO.signIn(started.providerUrl(), subject, valid ? Map.of() : Map.of("nonce", "otro"));
    HttpResponse<String> response = callback(started, code);
    String notice = LOGTO.logoutToken(Map.of("sub", subject), "logout+jwt", !valid);
    notice(notice);
    var asked = FakeLogto.parameters(started.providerUrl().getRawQuery());
    List<String> secrets = new ArrayList<>(List.of(subject, code, started.cookie(), started.state(),
        asked.get("nonce"), notice, address, "only-for-tests"));
    if (valid) {
      secrets.add(cookie(response, SESSION));
    }
    assertThat(output.getAll()).contains("/api/auth/callback").doesNotContain(secrets);
  }
}
