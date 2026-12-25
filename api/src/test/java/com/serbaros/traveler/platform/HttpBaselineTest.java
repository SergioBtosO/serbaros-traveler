package com.serbaros.traveler.platform;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.net.Socket;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class HttpBaselineTest extends HttpTestBase {

  // --- Salud

  @ParameterizedTest
  @ValueSource(strings = {"/actuator/health", "/actuator/health/liveness", "/actuator/health/readiness"})
  void healthIsOnlyOnTheManagementPort(String path) throws Exception {
    HttpResponse<String> internal = send(request(managementPort, path));
    assertThat(internal.statusCode()).isEqualTo(200);
    JsonNode health = JsonMapper.shared().readTree(internal.body());
    assertThat(health.get("status").asString()).isEqualTo("UP");
    assertThat(health.propertyNames()).isSubsetOf("status", "groups");

    assertProblem(send(anonymous(path)), 401, "SESSION_EXPIRED");
    assertProblem(send(signedIn(path)), 404, "RESOURCE_NOT_FOUND");
  }

  @ParameterizedTest
  @ValueSource(strings = {"/actuator/env", "/actuator/metrics", "/actuator/heapdump", "/actuator/loggers"})
  void otherActuatorEndpointsAreClosed(String path) throws Exception {
    assertThat(send(request(managementPort, path)).statusCode()).isIn(401, 404);
  }

  // --- Cabeceras, sesión y autenticación

  @Test
  void successCarriesCommonHeadersAndUtcInstants() throws Exception {
    HttpResponse<String> response = send(signedIn("/api/v1/probe/1"));
    assertThat(response.statusCode()).isEqualTo(200);
    assertCommonHeaders(response);
    assertThat(response.body()).contains("\"at\":\"2027-04-10T08:00:00Z\"").contains("\"virtual\":true");
  }

  @Test
  void correlationIdFromTheClientIsIgnored() throws Exception {
    String sent = "00000000-0000-4000-8000-000000000999";
    HttpResponse<String> response = send(signedIn("/api/v1/probe/1").header("X-Correlation-Id", sent));
    assertThat(response.headers().firstValue("X-Correlation-Id").orElseThrow()).isNotEqualTo(sent);
  }

  @ParameterizedTest
  @ValueSource(strings = {"GET", "POST", "DELETE"})
  void withoutSessionIs401(String method) throws Exception {
    assertProblem(send(anonymous("/api/v1/me").header("Accept", "text/html")
        .method(method, BodyPublishers.noBody())), 401, "SESSION_EXPIRED");
  }

  @Test
  void sessionCookieIsNeverSent() throws Exception {
    HttpResponse<String> response = send(signedIn("/api/v1/session"));
    assertThat(response.statusCode()).isEqualTo(200);
    assertCommonHeaders(response);
  }

  // --- Errores

  @ParameterizedTest
  @CsvSource({
      "/api/v1/forbidden, 403, PERMISSION_DENIED",
      "/api/v1/nope, 404, RESOURCE_NOT_FOUND",
      "/error, 404, RESOURCE_NOT_FOUND",
      "/api/v1/fail?value=x, 500, INTERNAL_ERROR",
      "/api/v1/send-error, 503, SERVICE_UNAVAILABLE",
      "/api/v1/number?value=doce, 400, REQUEST_INVALID",
      "/api/v1/number, 400, REQUEST_INVALID",
      "/api/v1/form, 400, REQUEST_INVALID", // 405: sin código propio en el contrato
      "/api/v1//number, 400, REQUEST_INVALID", // Lo rechaza el cortafuegos de Spring Security
  })
  void errorsAreProblems(String path, int status, String code) throws Exception {
    assertProblem(send(signedIn(path)), status, code);
  }

  @Test
  void unsupportedMediaTypeIsAProblem() throws Exception {
    assertProblem(send(signedIn("/api/v1/probe").header("Content-Type", "text/plain")
        .POST(BodyPublishers.ofString("hola"))), 400, "REQUEST_INVALID");
  }

  @Test
  void undecodableFormIsAProblem() throws Exception {
    assertProblem(send(signedIn("/api/v1/form").header("Content-Type", "application/x-www-form-urlencoded")
        .POST(BodyPublishers.ofString("value=%ZZ"))), 400, "REQUEST_INVALID");
  }

  @Test
  void requestRejectedByTomcatIsAProblem() throws IOException {
    String response = raw(port, "GET /api/v1/probe/1?q={x} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n");
    assertThat(response).startsWith("HTTP/1.1 400")
        .contains("application/problem+json", "\"code\":\"REQUEST_INVALID\"", "Cache-Control: no-store",
            "X-Correlation-Id: ")
        .doesNotContain("<html", "{x}");
  }

  @Test
  void halfSentResponseIsCut() throws IOException {
    String response = raw(port, "GET /api/v1/half?value=x HTTP/1.1\r\nHost: localhost\r\nX-Test-User: a\r\n"
        + "Connection: close\r\n\r\n");
    assertThat(response).startsWith("HTTP/1.1 200").doesNotEndWith("0\r\n\r\n");
  }

  static String raw(int port, String request) throws IOException {
    try (Socket socket = new Socket("localhost", port)) {
      socket.setSoTimeout(10_000);
      socket.getOutputStream().write(request.getBytes(StandardCharsets.ISO_8859_1));
      return new String(socket.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
    }
  }

  // --- JSON

  @ParameterizedTest
  @CsvSource(delimiter = '|', value = {
      "{\"title\":\"a\",\"secreto\":\"valor-9\"}                     | ''               | UNKNOWN_FIELD",
      "{\"title\":\"a\",\"stops\":[{\"city\":\"b\",\"nights\":1,\"x9\":1}]} | /stops/0         | UNKNOWN_FIELD",
      "{\"title\":\"a\",\"stops\":[{\"city\":\"b\",\"nights\":\"valor-9\"}]} | /stops/0/nights | INVALID_VALUE",
      "{\"title\":\"a\",\"stops\":[{\"city\":\"b\",\"nights\":\"3\"}]} | /stops/0/nights | INVALID_VALUE",
      "{\"title\":\"a\",\"stops\":[{\"city\":\"b\",\"nights\":1.5}]} | /stops/0/nights  | INVALID_VALUE",
      "{\"title\":\"a\",\"stops\":[{\"nights\":1}]}                  | /stops/0/city    | INVALID_VALUE",
      "{\"title\":\"a\",\"byKey\":{\"clave-9\":\"valor-9\"}}         | /byKey           | INVALID_VALUE",
      "{\"title\":\"a\",\"at\":\"valor-9\"}                          | /at              | INVALID_VALUE",
      "{\"title\":\"valor-9-demasiado-largo\"}                       | /title           | TOO_LONG",
      "{\"title\":null}                                              | /title           | REQUIRED",
  })
  void invalidFieldsArePointedAtWithoutEcho(String body, String pointer, String code) throws Exception {
    HttpResponse<String> response = send(json(signedIn("/api/v1/probe"), "POST", body));
    JsonNode error = assertProblem(response, 400, "REQUEST_INVALID").get("errors").get(0);
    assertThat(error.get("pointer").asString()).isEqualTo(pointer);
    assertThat(error.get("code").asString()).isEqualTo(code);
    assertThat(response.body()).doesNotContain("valor-9", "secreto", "x9", "clave-9");
  }

  @ParameterizedTest
  @ValueSource(strings = {"{\"title\":", "", "{\"title\":\"a\",\"title\":\"b\"}", "{\"title\":\"a\"} {}"})
  void malformedJsonIs400(String body) throws Exception {
    assertProblem(send(json(signedIn("/api/v1/probe"), "POST", body)), 400, "REQUEST_INVALID");
  }

  @ParameterizedTest
  @CsvSource(delimiter = '|', value = {
      "{}                 | absent",
      "{\"notes\":null}   | present:null",
      "{\"notes\":\"hi\"} | present:hi",
  })
  void patchTellsAbsentFromNull(String body, String expected) throws Exception {
    HttpResponse<String> response = send(json(signedIn("/api/v1/probe"), "PATCH", body));
    assertThat(response.body()).isEqualTo("{\"notes\":\"" + expected + "\"}");
  }

  // --- Tamaño del cuerpo

  @ParameterizedTest
  @CsvSource({
      "/api/v1/raw, 262144", "/api/v1/trip-imports, 5242880",
  })
  void bodyLimitIsExact(String path, int limit) throws Exception {
    byte[] allowed = new byte[limit];
    byte[] tooBig = new byte[limit + 1];
    String accepted = "{\"bytes\":" + limit + "}";
    for (var body : List.of(BodyPublishers.ofByteArray(allowed), chunked(allowed))) {
      assertThat(send(bytes(path, body)).body()).isEqualTo(accepted);
    }
    for (var body : List.of(BodyPublishers.ofByteArray(tooBig), chunked(tooBig))) {
      assertProblem(send(bytes(path, body)), 413, "PAYLOAD_TOO_LARGE");
    }
  }

  private HttpRequest.Builder bytes(String path, HttpRequest.BodyPublisher body) {
    return signedIn(path).header("Content-Type", "application/octet-stream").POST(body);
  }

  @Test
  void largerLimitIsOnlyForTheExactImportOperation() throws Exception {
    byte[] body = new byte[262_145];
    for (String path : new String[] {"/api/v1/trip-imports/", "/api/v1/trip-imports/x", "/api/v1/trip%2Dimports"}) {
      assertProblem(send(signedIn(path).POST(BodyPublishers.ofByteArray(body))), 413, "PAYLOAD_TOO_LARGE");
    }
    assertProblem(send(signedIn("/api/v1/trip-imports").PUT(BodyPublishers.ofByteArray(body))),
        413, "PAYLOAD_TOO_LARGE");
  }

  @Test
  void jsonReadByJacksonIsAlsoLimited() throws Exception {
    byte[] body = ("{\"title\":\"" + "a".repeat(262_144) + "\"}").getBytes(StandardCharsets.UTF_8);
    assertProblem(send(signedIn("/api/v1/probe").header("Content-Type", "application/json")
        .POST(chunked(body))), 413, "PAYLOAD_TOO_LARGE");
  }

  @Test
  void chunkedFormIsAlsoLimited() throws Exception {
    byte[] body = ("value=" + "a".repeat(262_144)).getBytes(StandardCharsets.UTF_8);
    assertProblem(send(signedIn("/api/v1/form").header("Content-Type", "application/x-www-form-urlencoded")
        .POST(chunked(body))), 413, "PAYLOAD_TOO_LARGE");
  }

  /** Orden del contrato (09, §1): el tamaño declarado se mira antes que la sesión. */
  @Test
  void declaredSizeIsCheckedBeforeTheSession() throws Exception {
    byte[] body = new byte[262_145];
    assertProblem(send(anonymous("/api/v1/raw").POST(BodyPublishers.ofByteArray(body))), 413, "PAYLOAD_TOO_LARGE");
    assertProblem(send(anonymous("/api/v1/raw").POST(chunked(body))), 401, "SESSION_EXPIRED");
  }
}
