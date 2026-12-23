package com.serbaros.traveler.contract;

import static java.util.stream.Collectors.toCollection;
import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.access.domain.Permissions;
import com.serbaros.traveler.access.domain.Role;
import com.serbaros.traveler.platform.presentation.http.ProblemCatalog;
import com.serbaros.traveler.shared.domain.Capability;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.Scope;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;

/** El contrato, la matriz de permisos (08) y las convenciones (09) dicen lo mismo. */
class ContractDocsTest {

  private static final Path DOCS = Path.of("../docs/architecture/backend");
  private static final Pattern CODE = Pattern.compile("`([^`]+)`");
  private static final Pattern CONDITION = Pattern.compile("`([a-z.-]+)` si ([^;]+)");

  private static String permissions;
  private static String conventions;
  private static List<Operation> operations;

  private record Operation(String route, Map<String, Object> definition) {

    String text(String key) {
      return (String) definition.get(key);
    }

    @SuppressWarnings("unchecked")
    <T> List<T> list(String key) {
      return (List<T>) definition.getOrDefault(key, List.of());
    }

    String capability() {
      return text("x-traveler-capability");
    }

    List<String> conditions() {
      return this.<Map<String, String>>list("x-traveler-conditional-capabilities").stream()
          .map(condition -> condition.get("capability") + " si " + condition.get("when")).toList();
    }
  }

  @BeforeAll
  @SuppressWarnings("unchecked")
  static void read() throws IOException {
    permissions = Files.readString(DOCS.resolve("08-matriz-de-permisos.md"));
    conventions = Files.readString(DOCS.resolve("09-convenciones-api-y-transicion.md"));
    Map<String, Object> contract = new Yaml().load(Files.readString(Path.of("openapi/traveler-v1.yaml")));
    operations = new ArrayList<>();
    ((Map<String, Map<String, Object>>) contract.get("paths")).forEach((path, item) ->
        item.forEach((method, definition) -> {
          if (definition instanceof Map<?, ?> map && map.containsKey("operationId")) {
            operations.add(new Operation(method.toUpperCase() + " " + path, (Map<String, Object>) map));
          }
        }));
  }

  @Test
  void traceabilityTableMatchesTheContract() {
    var contract = new TreeMap<String, String>();
    for (Operation operation : operations) {
      contract.put(operation.text("operationId"), String.join(" | ",
          operation.<String>list("tags").toString(), operation.route(), operation.capability(),
          operation.conditions().toString(),
          operation.list("x-traveler-own-records-only").isEmpty() ? "" : "propio",
          operation.list("x-traveler-use-cases").toString()));
    }

    var documented = new TreeMap<String, String>();
    String module = "";
    for (String line : section(conventions, "3. Trazabilidad").lines().toList()) {
      if (line.startsWith("### ")) {
        // Tras los módulos hay otra tabla, la de correspondencias.
        module = line.startsWith("### `") ? codes(line).getFirst() : null;
      } else if (module != null && line.startsWith("| `") && !line.contains("`operationId`")) {
        String[] cells = cells(line);
        String[] capability = cells[2].split(Pattern.quote("**Además**"));
        documented.put(codes(cells[0]).getFirst(), String.join(" | ",
            List.of(module).toString(), route(codes(cells[1]).getFirst()),
            cells[2].equals("—") ? "none" : codes(cells[2]).getFirst(),
            capability.length == 1 ? "[]" : CONDITION.matcher(capability[1]).results()
                .map(match -> match.group(1) + " si " + match.group(2).replace("`", "").strip()).toList().toString(),
            cells[2].contains("**Propio**") ? "propio" : "",
            codes(cells[3]).toString()));
      }
    }

    assertThat(documented).isEqualTo(contract);
    assertThat(conventions).contains("%d operaciones en %d rutas".formatted(contract.size(),
        operations.stream().map(operation -> operation.route().split(" ")[1]).distinct().count()));
  }

  @Test
  void everyCapabilityIsInThePermissionMatrix() {
    var used = operations.stream()
        .flatMap(operation -> Stream.concat(
            Stream.of(operation.capability()),
            operation.conditions().stream().map(condition -> condition.split(" ")[0])))
        .filter(capability -> !capability.equals("none")).collect(toCollection(TreeSet::new));
    var documented = new TreeSet<>(firstColumn(section(permissions, "2. Matriz")));
    // El informe se genera en la app: no tiene operación (D-108).
    documented.remove("trip.export");

    assertThat(used).isEqualTo(documented);
  }

  /** {@code Sí}, {@code No} o {@code Solo propio}, en las columnas de {@code owner}, {@code editor} y {@code viewer}. */
  @Test
  void theMatrixIsTheOneInTheCode() {
    var documented = new TreeMap<String, List<String>>();
    for (String line : section(permissions, "2. Matriz").lines().toList()) {
      if (line.startsWith("| `") && cells(line).length == 6) {
        documented.put(codes(line).getFirst(), List.of(cells(line)).subList(2, 5));
      }
    }
    var code = new TreeMap<String, List<String>>();
    for (Capability capability : Capability.values()) {
      code.put(capability.id(), Stream.of(Role.values())
          .map(role -> Permissions.scope(role, capability).map(scope -> scope == Scope.OWN ? "Solo propio" : "Sí")
              .orElse("No")).toList());
    }

    assertThat(code).isEqualTo(documented);
  }

  @Test
  void problemCodesMatchTheCatalog() {
    var documented = new TreeMap<String, Integer>();
    for (String line : section(conventions, "2. Errores").lines().toList()) {
      if (line.startsWith("| `") && !line.contains("| `code`")) {
        documented.put(codes(line).getFirst(), Integer.valueOf(cells(line)[1]));
      }
    }
    var used = operations.stream().flatMap(operation -> operation.<String>list("x-traveler-problem-codes").stream())
        .collect(toCollection(TreeSet::new));
    // Pueden darse en cualquier operación, así que el contrato no los repite.
    used.addAll(List.of("INTERNAL_ERROR", "SERVICE_UNAVAILABLE"));

    assertThat(used).isEqualTo(documented.keySet());
    for (ProblemCode code : ProblemCode.values()) {
      assertThat(documented).containsEntry(code.name(), ProblemCatalog.status(code));
    }
  }

  private static String section(String document, String title) {
    int start = document.indexOf("\n## " + title);
    assertThat(start).as("sección «%s»", title).isNotNegative();
    int end = document.indexOf("\n## ", start + 1);
    return document.substring(start, end < 0 ? document.length() : end);
  }

  private static List<String> firstColumn(String section) {
    return section.lines().filter(line -> line.startsWith("| `")).map(line -> codes(line).getFirst()).toList();
  }

  private static String[] cells(String row) {
    return row.substring(1, row.lastIndexOf('|')).strip().split("\\s*\\|\\s*");
  }

  private static List<String> codes(String text) {
    return CODE.matcher(text).results().map(match -> match.group(1)).toList();
  }

  /** «…» es la ruta del viaje. */
  private static String route(String documented) {
    return documented.replace("…", "/api/v1/trips/{tripId}");
  }
}
