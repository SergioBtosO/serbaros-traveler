package com.serbaros.traveler.access;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.access.domain.Permissions;
import com.serbaros.traveler.access.domain.Role;
import com.serbaros.traveler.platform.TripTestBase;
import com.serbaros.traveler.shared.domain.Capability;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import org.yaml.snakeyaml.Yaml;
import tools.jackson.databind.json.JsonMapper;

/**
 * Cada operación de un viaje con cada rol (08, §4). Sale del contrato y de la tabla de permisos: una
 * operación nueva entra sola en cuanto tiene controlador.
 */
class TripPermissionsTest extends TripTestBase {

  private record Operation(String id, String method, String path, Capability capability, String body) {}

  private static final List<Operation> TRIP_OPERATIONS = new ArrayList<>();
  private static final TreeSet<String> CONTRACT_ROUTES = new TreeSet<>();

  @Autowired RequestMappingHandlerMapping requestMappingHandlerMapping;

  @BeforeAll
  @SuppressWarnings("unchecked")
  static void readContract() throws Exception {
    Map<String, Object> contract = new Yaml().load(Files.readString(Path.of("openapi/traveler-v1.yaml")));
    var examples = (Map<String, Map<String, Object>>) ((Map<String, Object>) contract.get("components")).get("examples");
    ((Map<String, Map<String, Object>>) contract.get("paths")).forEach((path, item) -> item.forEach((method, value) -> {
      if (value instanceof Map<?, ?> operation && operation.containsKey("operationId")) {
        CONTRACT_ROUTES.add(method.toUpperCase() + " " + path);
        // El estado de la propia subida se consulta con una capacidad de cuenta: no exige ser miembro.
        if (path.contains("{tripId}") && !"trip.create".equals(operation.get("x-traveler-capability"))) {
          String body = example((Map<String, Object>) operation.get("requestBody"), examples);
          Object required = required(operation, body);
          Capability capability = Stream.of(Capability.values())
              .filter(known -> known.id().equals(required)).findFirst().orElseThrow();
          TRIP_OPERATIONS.add(new Operation((String) operation.get("operationId"), method.toUpperCase(), path,
              capability, body));
        }
      }
    }));
  }

  /**
   * La petición lleva ids inventados: la ficha no es la de la cuenta y la ruta no es la de agenda. Al pedir una
   * subida depende de su {@code purpose}.
   */
  @SuppressWarnings("unchecked")
  private static Object required(Map<?, ?> operation, String body) {
    Object usual = operation.get("x-traveler-capability");
    if (body.contains("\"purpose\"")) {
      String when = "purpose es " + JsonMapper.shared().readTree(body).get("purpose").asString();
      return ((List<Map<String, String>>) operation.get("x-traveler-conditional-capabilities")).stream()
          .filter(condition -> condition.get("when").equals(when)).findFirst().orElseThrow().get("capability");
    }
    return "personal-data.own".equals(usual) ? "personal-data.any" : usual;
  }

  @SuppressWarnings("unchecked")
  private static String example(Map<String, Object> requestBody, Map<String, Map<String, Object>> examples) {
    if (requestBody == null) {
      return "";
    }
    var content = (Map<String, Map<String, Object>>) requestBody.get("content");
    var named = (Map<String, Map<String, String>>) content.get("application/json").get("examples");
    String reference = named.values().iterator().next().get("$ref");
    return JsonMapper.shared().writeValueAsString(
        examples.get(reference.substring(reference.lastIndexOf('/') + 1)).get("value"));
  }

  private TreeSet<String> implementedRoutes() {
    var routes = new TreeSet<String>();
    requestMappingHandlerMapping.getHandlerMethods().forEach((mapping, handler) -> {
      if (handler.getBeanType().getName().startsWith("com.serbaros.traveler.")) {
        mapping.getMethodsCondition().getMethods().forEach(method ->
            mapping.getPatternValues().forEach(path -> routes.add(method + " " + path)));
      }
    });
    return routes;
  }

  @Test
  void everyRouteIsInTheContract() {
    assertThat(implementedRoutes()).contains("GET /api/v1/trips/{tripId}/memberships").isSubsetOf(CONTRACT_ROUTES);
  }

  /** Al implementar una de estas, se quita de aquí. */
  @Test
  void onlyTheseRoutesAreMissing() {
    var missing = new TreeSet<>(CONTRACT_ROUTES);
    missing.removeAll(implementedRoutes());
    assertThat(missing).containsExactly(
        "DELETE /api/v1/me", "GET /api/v1/me/deletion-impact", "GET /api/v1/places/search");
  }

  @TestFactory
  Stream<DynamicTest> everyOperationWithEveryRole() {
    var routes = implementedRoutes();
    var implemented = TRIP_OPERATIONS.stream()
        .filter(operation -> routes.contains(operation.method() + " " + operation.path())).toList();
    assertThat(implemented).hasSizeGreaterThanOrEqualTo(12);
    return implemented.stream().map(operation -> DynamicTest.dynamicTest(operation.id(), () -> check(operation)));
  }

  private void check(Operation operation) throws Exception {
    Map<Role, Person> members = new EnumMap<>(Role.class);
    for (Role role : Role.values()) {
      members.put(role, person(role.code()));
    }
    Person target = person("otro miembro");
    Person former = person("antiguo miembro");
    Person stranger = person("de otro viaje");
    trip(stranger);
    UUID trip = trip(members.get(Role.OWNER));
    join(trip, members.get(Role.EDITOR), "editor");
    join(trip, members.get(Role.VIEWER), "viewer");
    join(trip, target, "viewer");
    join(trip, former, "owner");
    execute("DELETE FROM trip_membership WHERE trip_id = ? AND user_id = ?", trip, former.id());

    assertProblem(send(fill(operation, anonymous(path(operation, trip, target)))), 401, "SESSION_EXPIRED");
    var unknown = send(request(operation, former, UUID.randomUUID(), target));
    for (Person outsider : List.of(former, stranger)) {
      var response = send(request(operation, outsider, trip, target));
      assertProblem(response, 404, "TRIP_NOT_FOUND");
      // Igual que un viaje que no existe, salvo el identificador de la petición.
      assertThat(response.body().replaceAll("[0-9a-f-]{36}", "")).isEqualTo(unknown.body().replaceAll("[0-9a-f-]{36}", ""));
    }
    for (Role role : List.of(Role.VIEWER, Role.EDITOR, Role.OWNER)) {
      Person member = members.get(role);
      HttpResponse<String> response = send(request(operation, member, trip, target));
      long denials = audited(operation.capability().id().replaceAll("[.-]", "_"), "denied", member, trip, null);
      if (Permissions.scope(role, operation.capability()).isEmpty()) {
        assertProblem(response, 403, "PERMISSION_DENIED");
        assertThat(denials).isOne();
      } else {
        // Puede fallar por otra regla: los ids del ejemplo no son de este viaje.
        assertThat(response.statusCode()).as(role + ": " + response.body()).isNotIn(400, 401, 403).isLessThan(500);
        assertThat(response.body()).doesNotContain("TRIP_NOT_FOUND");
        assertThat(denials).isZero();
      }
    }
  }

  private HttpRequest.Builder request(Operation operation, Person person, UUID trip, Person target) {
    return fill(operation, as(person, path(operation, trip, target)));
  }

  private static HttpRequest.Builder fill(Operation operation, HttpRequest.Builder request) {
    return json(request.header("If-Match", "\"1\"").header("Idempotency-Key", UUID.randomUUID().toString()),
        operation.method(), operation.body());
  }

  private static String path(Operation operation, UUID trip, Person target) {
    return operation.path().replace("{rateKind}", "leg").replace("{check}", "routeApproved")
        .replace("{itemKey}", "entry:" + UUID.randomUUID()).replace("{tripId}", trip.toString())
        .replace("{userId}", target.id().toString())
        .replaceAll("\\{[a-zA-Z]+}", UUID.randomUUID().toString());
  }
}
