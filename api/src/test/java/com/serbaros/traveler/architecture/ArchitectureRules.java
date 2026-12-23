package com.serbaros.traveler.architecture;

import static com.tngtech.archunit.core.domain.JavaClass.Predicates.resideInAnyPackage;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;

import com.tngtech.archunit.core.domain.Dependency;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaMethod;
import com.tngtech.archunit.core.domain.JavaModifier;
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Reglas BR-1 a BR-6 de {@code 01-modulos-y-ownership.md}, para un paquete raíz, las clases que genera jOOQ y
 * el módulo dueño de cada tabla.
 *
 * <p>{@code allowEmptyShould}: hay módulos que todavía no tienen clases. Que cada regla detecta lo que
 * debe lo prueba {@link ArchitectureRulesTest}.
 */
record ArchitectureRules(String root, String schema, Map<String, String> tableOwners) {

  private static final String[] CORE = {"..domain..", "..application.."};
  private static final String[] OUTER = {"..infrastructure..", "..presentation..", "..bootstrap.."};

  ArchRule coreHasNoFrameworks() {
    return noClasses().that().resideInAnyPackage(CORE)
        .should().dependOnClassesThat().resideInAnyPackage("org.springframework..", "java.sql..",
            "javax.sql..", "org.jooq..", "software.amazon.awssdk..", "jakarta..")
        .allowEmptyShould(true).as("BR-1: domain y application no usan frameworks");
  }

  /** Más estricta que la lista anterior: tampoco Jackson, SLF4J ni ninguna otra librería. */
  ArchRule coreIsPlainJava() {
    return classes().that().resideInAnyPackage(CORE)
        .should().onlyDependOnClassesThat(resideInAnyPackage("java..", root + ".."))
        .allowEmptyShould(true).as("BR-1: domain y application son Java puro");
  }

  ArchRule coreDoesNotReadEnvironment() {
    return noClasses().that().resideInAnyPackage(CORE)
        .should().callMethod(System.class, "getenv", String.class)
        .orShould().callMethod(System.class, "getenv")
        .orShould().callMethod(System.class, "getProperty", String.class)
        .orShould().callMethod(System.class, "getProperty", String.class, String.class)
        .orShould().callMethod(System.class, "getProperties")
        .allowEmptyShould(true).as("BR-1: domain y application no leen el entorno");
  }

  ArchRule coreDoesNotKnowOuterLayers() {
    return noClasses().that().resideInAnyPackage(CORE)
        .should().dependOnClassesThat().resideInAnyPackage(OUTER)
        .allowEmptyShould(true).as("domain y application no conocen infrastructure ni presentation");
  }

  ArchRule domainDoesNotKnowApplication() {
    return noClasses().that().resideInAPackage("..domain..")
        .should().dependOnClassesThat().resideInAPackage("..application..")
        .allowEmptyShould(true).as("domain no conoce application");
  }

  ArchRule adaptersDoNotKnowEachOther() {
    return noClasses().that().resideInAPackage("..presentation..")
        .should().dependOnClassesThat().resideInAnyPackage("..infrastructure..", "..bootstrap..")
        .allowEmptyShould(true).as("BR-5: presentation no toca infrastructure");
  }

  ArchRule controllersUseUseCases() {
    return noClasses().that().resideInAPackage("..presentation..")
        .should().dependOnClassesThat().resideInAPackage("..application.port..")
        .allowEmptyShould(true).as("BR-5: un controlador invoca casos de uso, no puertos de salida");
  }

  ArchRule infrastructureDoesNotKnowPresentation() {
    return noClasses().that().resideInAPackage("..infrastructure..")
        .should().dependOnClassesThat().resideInAnyPackage("..presentation..", "..bootstrap..")
        .allowEmptyShould(true).as("infrastructure no toca presentation");
  }

  ArchRule jooqOnlyInPersistence() {
    return noClasses().that().resideOutsideOfPackage("..infrastructure.persistence..")
        .should().dependOnClassesThat().resideInAnyPackage("org.jooq..", schema + "..")
        .allowEmptyShould(true).as("BR-2: jOOQ solo en infrastructure/persistence");
  }

  /** Con SQL escrito a mano tampoco se sabría de quién es la tabla. */
  ArchRule sqlOnlyInPersistence() {
    return noClasses().that().resideOutsideOfPackages("..infrastructure.persistence..", "..bootstrap..")
        .should().dependOnClassesThat().resideInAnyPackage("org.springframework.jdbc..", "java.sql..", "javax.sql..")
        .allowEmptyShould(true).as("BR-2: SQL solo en infrastructure/persistence");
  }

  ArchRule tablesOnlyByTheirOwner() {
    return classes().that().resideInAPackage(root + "..").should(useOnlyOwnTables())
        .as("BR-2 y BR-3: cada módulo usa solo sus tablas");
  }

  ArchRule modulesUseEachOtherThroughApplication() {
    return classes().that().resideInAPackage(root + "..").should(respectModuleBoundaries())
        .as("BR-3: un módulo solo usa el application de otro, sin sus puertos, y desde su infrastructure");
  }

  ArchRule noModuleCycles() {
    return slices().matching(root + ".(*)..").should().beFreeOfCycles().as("BR-4: módulos sin ciclos");
  }

  ArchRule noPackageCycles() {
    return slices().matching(root + ".(**)").should().beFreeOfCycles().as("Paquetes sin ciclos");
  }

  /**
   * Un método público de {@code application} que recibe un {@code tripId}, suelto o dentro de una orden,
   * llama a {@code TripAccess} con una capacidad fija, él mismo o a través de un método de su clase.
   */
  ArchRule tripUseCasesRequireACapability() {
    return classes().that().resideInAPackage(root + ".*.application").and().areNotInterfaces()
        .and().doNotImplement(root + ".shared.application.port.TripAccess")
        .should(requireACapability())
        .allowEmptyShould(true).as("BR-6: todo caso de uso con tripId exige su capacidad");
  }

  ArchRule noHttpSession() {
    return noClasses().should().dependOnClassesThat()
        .haveFullyQualifiedName("jakarta.servlet.http.HttpSession")
        .as("ADR-026: sin HttpSession");
  }

  private ArchCondition<JavaClass> requireACapability() {
    return new ArchCondition<>("exigir una capacidad") {
      @Override
      public void check(JavaClass useCase, ConditionEvents events) {
        for (JavaMethod method : useCase.getMethods()) {
          if (method.getModifiers().contains(JavaModifier.PUBLIC) && receivesTripId(method)) {
            Set<JavaMethod> reached = new HashSet<>();
            reach(method, reached);
            boolean declares = reached.stream().flatMap(code -> code.getFieldAccesses().stream())
                .anyMatch(access -> access.getTargetOwner().getName().equals(root + ".shared.domain.Capability"));
            boolean checks = reached.stream().flatMap(code -> code.getMethodCallsFromSelf().stream())
                .anyMatch(call -> call.getName().equals("require") && call.getTargetOwner().getName()
                    .equals(root + ".shared.application.port.TripAccess"));
            if (!declares || !checks) {
              events.add(SimpleConditionEvent.violated(method, method.getFullName()));
            }
          }
        }
      }
    };
  }

  /** Los nombres existen porque se compila con {@code -parameters}. */
  private boolean receivesTripId(JavaMethod method) {
    return Arrays.stream(method.reflect().getParameters()).anyMatch(parameter ->
        parameter.getName().equals("tripId") || parameter.getType().isRecord()
            && Arrays.stream(parameter.getType().getRecordComponents())
                .anyMatch(component -> component.getName().equals("tripId")));
  }

  private static void reach(JavaMethod method, Set<JavaMethod> reached) {
    if (reached.add(method)) {
      method.getMethodCallsFromSelf().stream()
          .filter(call -> call.getTargetOwner().equals(method.getOwner()))
          .flatMap(call -> call.getTarget().resolveMember().stream())
          .forEach(called -> reach(called, reached));
    }
  }

  private ArchCondition<JavaClass> respectModuleBoundaries() {
    return new ArchCondition<>("respetar los límites entre módulos") {
      @Override
      public void check(JavaClass origin, ConditionEvents events) {
        for (Dependency dependency : origin.getDirectDependenciesFromSelf()) {
          if (!isAllowed(origin, dependency.getTargetClass())) {
            events.add(SimpleConditionEvent.violated(origin, dependency.getDescription()));
          }
        }
      }
    };
  }

  private ArchCondition<JavaClass> useOnlyOwnTables() {
    return new ArchCondition<>("usar solo las tablas de su módulo") {
      @Override
      public void check(JavaClass origin, ConditionEvents events) {
        for (Dependency dependency : origin.getDirectDependenciesFromSelf()) {
          JavaClass target = dependency.getTargetClass().getBaseComponentType();
          if (target.getPackageName().startsWith(schema)
              && !location(origin).getFirst().equals(tableOwners.get(table(target)))) {
            events.add(SimpleConditionEvent.violated(origin, dependency.getDescription()));
          }
        }
      }
    };
  }

  /** {@code TripMember} y {@code TripMemberRecord} son {@code trip_member}. Las clases globales no son de nadie. */
  private String table(JavaClass type) {
    if (!type.getPackageName().startsWith(schema + ".tables")) {
      return "";
    }
    return type.getSimpleName().replaceFirst("Record$", "")
        .replaceAll("(?<=.)([A-Z])", "_$1").toLowerCase(Locale.ROOT);
  }

  private boolean isAllowed(JavaClass origin, JavaClass target) {
    List<String> from = location(origin);
    List<String> to = location(target);
    if (from.isEmpty() || to.isEmpty() || from.getFirst().equals(to.getFirst())) {
      return true; // Fuera del proyecto, en la raíz o en el mismo módulo.
    }
    if (from.getFirst().equals("bootstrap") || to.getFirst().equals("shared")) {
      return true;
    }
    return !from.getFirst().equals("shared") && from.size() > 1 && to.size() == 2
        && from.get(1).equals("infrastructure") && to.get(1).equals("application");
  }

  /** Módulo, capa y subpaquetes; vacío si no está bajo la raíz. */
  private List<String> location(JavaClass type) {
    String name = type.getBaseComponentType().getPackageName();
    return name.startsWith(root + ".") ? List.of(name.substring(root.length() + 1).split("\\.")) : List.of();
  }
}
