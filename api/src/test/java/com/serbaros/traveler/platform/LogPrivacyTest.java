package com.serbaros.traveler.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.annotation.DirtiesContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Envía PII sintética por todas las vías y mira la salida final, ya en JSON (04, §5).
 *
 * <p>Necesita un Tomcat nuevo: solo registra en INFO la primera URL no válida, y otra clase de pruebas
 * que comparta el contexto podría haberla gastado.
 */
@DirtiesContext(classMode = DirtiesContext.ClassMode.BEFORE_CLASS)
@ExtendWith(OutputCaptureExtension.class)
class LogPrivacyTest extends HttpTestBase {

  private static final String PII = "ZZ-FICTICIO-0042";

  @Test
  void personalDataNeverReachesTheLogs(CapturedOutput output) throws Exception {
    List<HttpRequest.Builder> requests = List.of(
        signedIn("/api/v1/probe/" + PII + "?document=" + PII),
        anonymous("/api/v1/me?document=" + PII),
        signedIn("/api/v1/nope/" + PII),
        signedIn("/api/v1/number?value=" + PII),
        signedIn("/api/v1//" + PII),
        json(signedIn("/api/v1/probe"), "POST", "{\"title\":\"a\",\"" + PII + "\":\"" + PII + "\"}"),
        json(signedIn("/api/v1/probe"), "POST", "{\"title\":\"" + PII + "\"}"),
        json(signedIn("/api/v1/probe"), "POST", "{\"title\":" + PII),
        signedIn("/api/v1/probe/1").header("Authorization", "Bearer " + PII).header("Cookie", "a=\"" + PII)
            .header("X-Correlation-Id", PII),
        signedIn("/api/v1/probe/1").method(PII, BodyPublishers.noBody()),
        signedIn("/api/v1/form").header("Content-Type", "application/x-www-form-urlencoded")
            .POST(BodyPublishers.ofString("value=" + PII + "%ZZ")),
        // Excepción inesperada cuyo mensaje, y el de su causa, llevan el dato.
        signedIn("/api/v1/fail?value=" + PII));
    for (HttpRequest.Builder request : requests) {
      HttpResponse<String> response = send(request);
      assertThat(response.body()).doesNotContain(PII);
      awaitLine(output, response.headers().firstValue("X-Correlation-Id").orElseThrow());
    }
    // URL que Tomcat no sabe interpretar, y respuesta cortada a medias.
    HttpBaselineTest.raw(port, "GET /api/v1/probe/1?document={" + PII + "} HTTP/1.1\r\nHost: localhost\r\n"
        + "Connection: close\r\n\r\n");
    HttpBaselineTest.raw(port, "GET /api/v1/half?value=" + PII + " HTTP/1.1\r\nHost: localhost\r\n"
        + "X-Test-User: a\r\nConnection: close\r\n\r\n");
    await().atMost(Duration.ofSeconds(5)).until(() -> output.getAll().contains("/api/v1/half"));

    assertThat(output.getAll()).doesNotContain(PII).doesNotContain("document=");
  }

  @Test
  void requestLineOnlyHasAllowedFields(CapturedOutput output) throws Exception {
    HttpResponse<String> response = send(signedIn("/api/v1/number?value=doce"));
    JsonNode line = awaitLine(output, response.headers().firstValue("X-Correlation-Id").orElseThrow());

    assertThat(line.propertyNames()).containsExactlyInAnyOrder("@timestamp", "log", "service", "message",
        "correlationId", "method", "route", "status", "durationMs", "problemCode");
    assertThat(line.get("method").asString()).isEqualTo("GET");
    assertThat(line.get("route").asString()).isEqualTo("/api/v1/number");
    assertThat(line.get("status").asInt()).isEqualTo(400);
    assertThat(line.get("problemCode").asString()).isEqualTo("REQUEST_INVALID");
    assertThat(line.get("service").get("environment").asString()).isEqualToIgnoringCase("test");
  }

  @Test
  void unexpectedErrorKeepsTypeAndTraceButNoMessage(CapturedOutput output) throws Exception {
    HttpResponse<String> response = send(signedIn("/api/v1/fail?value=" + PII));
    String id = response.headers().firstValue("X-Correlation-Id").orElseThrow();
    awaitLine(output, id);

    JsonNode error = lines(output, id).stream().filter(line -> line.has("error")).findFirst().orElseThrow()
        .get("error");
    assertThat(error.propertyNames()).containsExactlyInAnyOrder("type", "stack_trace");
    assertThat(error.get("type").asString()).isEqualTo("java.lang.IllegalStateException");
    assertThat(error.get("stack_trace").asString())
        .contains("ProbeController.fail", "Caused by: java.lang.IllegalArgumentException")
        .doesNotContain("fallo con");
  }

  /** La línea se escribe después de enviar la respuesta. */
  private static JsonNode awaitLine(CapturedOutput output, String id) {
    return await().atMost(Duration.ofSeconds(5)).until(
        () -> lines(output, id).stream().filter(line -> line.has("route")).findFirst().orElse(null),
        line -> line != null);
  }

  private static List<JsonNode> lines(CapturedOutput output, String id) {
    return output.getAll().lines().filter(line -> line.startsWith("{") && line.contains(id))
        .map(line -> JsonMapper.shared().readTree(line)).toList();
  }
}
