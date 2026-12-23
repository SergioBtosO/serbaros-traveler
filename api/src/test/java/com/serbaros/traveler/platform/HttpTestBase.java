package com.serbaros.traveler.platform;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.TravelerApplication;
import com.serbaros.travelertest.ProbeApi;
import com.serbaros.travelertest.TestDatabase;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublisher;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.Duration;
import java.util.UUID;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalManagementPort;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Servidor real en puertos al azar: MockMvc no ejercita Tomcat, chunked ni el puerto de gestión. */
@SpringBootTest(classes = TravelerApplication.class, webEnvironment = WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Import(ProbeApi.class)
abstract class HttpTestBase {

  private static final HttpClient CLIENT =
      HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build();

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry registry) {
    TestDatabase.register(registry);
  }

  @LocalServerPort int port;
  @LocalManagementPort int managementPort;

  HttpRequest.Builder anonymous(String path) {
    return request(port, path);
  }

  HttpRequest.Builder signedIn(String path) {
    return anonymous(path).header(ProbeApi.USER_HEADER, "probe");
  }

  static HttpRequest.Builder request(int port, String path) {
    return HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).timeout(Duration.ofSeconds(20));
  }

  static HttpResponse<String> send(HttpRequest.Builder request) throws IOException, InterruptedException {
    return CLIENT.send(request.build(), BodyHandlers.ofString());
  }

  static HttpRequest.Builder json(HttpRequest.Builder request, String method, String body) {
    return request.header("Content-Type", "application/json").method(method, BodyPublishers.ofString(body));
  }

  static BodyPublisher chunked(byte[] body) {
    return BodyPublishers.ofInputStream(() -> new ByteArrayInputStream(body));
  }

  /** Comprueba todo lo que el contrato exige a un error y devuelve su cuerpo. */
  static JsonNode assertProblem(HttpResponse<String> response, int status, String code) {
    assertThat(response.statusCode()).as(response.body()).isEqualTo(status);
    assertThat(response.headers().firstValue("Content-Type")).hasValue("application/problem+json");
    assertCommonHeaders(response);
    JsonNode problem = JsonMapper.shared().readTree(response.body());
    assertThat(problem.get("type").asString()).isEqualTo("urn:traveler:problem:" + code);
    assertThat(problem.get("status").asInt()).isEqualTo(status);
    assertThat(problem.get("code").asString()).isEqualTo(code);
    assertThat(problem.get("title").asString()).isNotBlank();
    assertThat(problem.get("correlationId").asString())
        .isEqualTo(response.headers().firstValue("X-Correlation-Id").orElseThrow());
    assertThat(problem.propertyNames())
        .isSubsetOf("type", "title", "status", "code", "correlationId", "errors");
    return problem;
  }

  static void assertCommonHeaders(HttpResponse<?> response) {
    assertThat(response.headers().allValues("Cache-Control")).containsExactly("no-store");
    assertThat(response.headers().allValues("X-Correlation-Id")).singleElement()
        .satisfies(id -> assertThat(UUID.fromString(id)).hasToString(id));
    assertThat(response.headers().map()).doesNotContainKeys("set-cookie", "pragma", "expires");
  }
}
