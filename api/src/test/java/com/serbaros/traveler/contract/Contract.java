package com.serbaros.traveler.contract;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.yaml.snakeyaml.Yaml;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Compara una respuesta real con {@code openapi/traveler-v1.yaml}: estado, cabeceras, cuerpo y códigos de error. */
@SuppressWarnings("unchecked")
public final class Contract {

  private static final Map<String, Object> ROOT = read();
  /** Pueden darse en cualquier operación: 09, §2 y §6. */
  private static final Set<String> ANYWHERE = Set.of("RATE_LIMITED", "INTERNAL_ERROR");

  private Contract() {}

  private static Map<String, Object> read() {
    try {
      return new Yaml().load(Files.readString(Path.of("openapi/traveler-v1.yaml")));
    } catch (java.io.IOException failure) {
      throw new java.io.UncheckedIOException(failure);
    }
  }

  public static void check(String method, String path, HttpResponse<String> response) {
    var operation = operation(method, path);
    String name = method + " " + path + " → " + response.statusCode() + " " + response.body();
    if (response.statusCode() >= 400) {
      String code = JsonMapper.shared().readTree(response.body()).get("code").asString();
      assertThat(ANYWHERE.contains(code)
          || ((List<String>) operation.get("x-traveler-problem-codes")).contains(code)).as(name).isTrue();
      return;
    }
    var declared = ((Map<String, Map<String, Object>>) operation.get("responses")).get("" + response.statusCode());
    assertThat(declared).as(name).isNotNull();
    var headers = ((Map<String, Object>) declared.get("headers")).keySet();
    // La de una repetición solo va cuando lo es; la de versión, siempre que haya algo que versionar.
    for (String header : List.of("ETag", "Idempotency-Replayed")) {
      if (!headers.contains(header)) {
        assertThat(response.headers().firstValue(header)).as(name).isEmpty();
      }
    }
    var content = (Map<String, Map<String, Object>>) declared.get("content");
    if (content == null) {
      assertThat(response.body()).as(name).isEmpty();
      return;
    }
    List<String> problems = new ArrayList<>();
    compare((Map<String, Object>) content.get("application/json").get("schema"),
        JsonMapper.shared().readTree(response.body()), "", problems);
    assertThat(problems).as(name).isEmpty();
  }

  private static Map<String, Object> operation(String method, String path) {
    var paths = (Map<String, Map<String, Map<String, Object>>>) ROOT.get("paths");
    return paths.entrySet().stream()
        .filter(entry -> path.split("\\?")[0].matches(entry.getKey().replaceAll("\\{\\w+}", "[^/]+")))
        .filter(entry -> entry.getValue().containsKey(method.toLowerCase()))
        // «/residents» antes que «/{tripId}».
        .min(java.util.Comparator.comparingInt(entry -> entry.getKey().split("\\{").length))
        .orElseThrow().getValue().get(method.toLowerCase());
  }

  /** Lo que usan los esquemas del contrato. Una palabra que no esté aquí no se comprueba. */
  private static void compare(Map<String, Object> schema, JsonNode value, String at, List<String> problems) {
    if (schema.get("$ref") instanceof String reference) {
      var schemas = (Map<String, Map<String, Object>>) ((Map<String, Object>) ROOT.get("components")).get("schemas");
      compare(schemas.get(reference.substring(reference.lastIndexOf('/') + 1)), value, at, problems);
    }
    for (String choice : List.of("anyOf", "oneOf")) {
      if (schema.get(choice) instanceof List<?> options && options.stream().noneMatch(option -> {
        List<String> inOption = new ArrayList<>();
        compare((Map<String, Object>) option, value, at, inOption);
        return inOption.isEmpty();
      })) {
        problems.add(at + ": ninguna opción de " + choice);
      }
    }
    if (schema.get("type") instanceof String type && !switch (type) {
      case "object" -> value.isObject();
      case "array" -> value.isArray();
      case "string" -> value.isString();
      case "integer" -> value.isIntegralNumber();
      case "number" -> value.isNumber();
      case "boolean" -> value.isBoolean();
      case "null" -> value.isNull();
      default -> false;
    }) {
      problems.add(at + ": no es " + type);
      return;
    }
    if (schema.get("enum") instanceof List<?> values && !values.contains(value.asString())) {
      problems.add(at + ": fuera de la lista");
    }
    if (schema.get("const") instanceof String constant && !constant.equals(value.asString())) {
      problems.add(at + ": no es " + constant);
    }
    if (schema.get("pattern") instanceof String pattern && value.isString()
        && !Pattern.compile(pattern).matcher(value.asString()).find()) {
      problems.add(at + ": no cumple " + pattern);
    }
    if (schema.get("properties") instanceof Map<?, ?> properties && value.isObject()) {
      if (schema.get("required") instanceof List<?> required) {
        required.stream().filter(name -> !value.has((String) name)).forEach(name ->
            problems.add(at + "/" + name + ": falta"));
      }
      value.propertyNames().forEach(name -> {
        if (properties.get(name) instanceof Map<?, ?> property) {
          compare((Map<String, Object>) property, value.get(name), at + "/" + name, problems);
        } else {
          problems.add(at + "/" + name + ": sobra");
        }
      });
    }
    if (schema.get("items") instanceof Map<?, ?> items && value.isArray()) {
      for (int index = 0; index < value.size(); index++) {
        compare((Map<String, Object>) items, value.get(index), at + "/" + index, problems);
      }
    }
  }
}
