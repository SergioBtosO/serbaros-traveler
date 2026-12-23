package com.serbaros.traveler.architecture;

import static org.assertj.core.api.Assertions.assertThat;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.lang.ArchRule;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

/** Cada regla se prueba contra clases que la incumplen a propósito: una regla vacía no protege nada. */
class ArchitectureRulesTest {

  private static final String ROOT = "com.serbaros.archfixture";
  private static final JavaClasses FIXTURE = new ClassFileImporter().importPackages(ROOT);
  private static final ArchitectureRules RULES =
      new ArchitectureRules(ROOT, "com.serbaros.archfixturedb", Map.of("big_thing", "beta"));

  static Stream<Arguments> violations() {
    return Stream.of(
        Arguments.of(RULES.coreHasNoFrameworks(), "java.sql.Connection"),
        Arguments.of(RULES.coreHasNoFrameworks(), "org.springframework.stereotype.Service"),
        Arguments.of(RULES.coreHasNoFrameworks(), "jakarta.validation.constraints.NotNull"),
        Arguments.of(RULES.coreIsPlainJava(), "org.slf4j.Logger"),
        Arguments.of(RULES.coreDoesNotReadEnvironment(), "getenv"),
        Arguments.of(RULES.coreDoesNotReadEnvironment(), "getProperty"),
        Arguments.of(RULES.coreDoesNotKnowOuterLayers(), "UseCaseWithAdapter"),
        Arguments.of(RULES.domainDoesNotKnowApplication(), "DomainUsingApplication"),
        Arguments.of(RULES.adaptersDoNotKnowEachOther(), "Controller"),
        Arguments.of(RULES.controllersUseUseCases(), "alpha.application.port.Store"),
        Arguments.of(RULES.infrastructureDoesNotKnowPresentation(), "Adapter"),
        Arguments.of(RULES.jooqOnlyInPersistence(), "org.jooq.DSLContext"),
        Arguments.of(RULES.jooqOnlyInPersistence(), "archfixturedb.tables.BigThing"),
        Arguments.of(RULES.sqlOnlyInPersistence(), "JdbcClient"),
        Arguments.of(RULES.tablesOnlyByTheirOwner(), "archfixturedb.tables.BigThing"),
        Arguments.of(RULES.tablesOnlyByTheirOwner(), "archfixturedb.tables.records.BigThingRecord"),
        Arguments.of(RULES.tablesOnlyByTheirOwner(), "archfixturedb.Keys"),
        Arguments.of(RULES.modulesUseEachOtherThroughApplication(), "beta.domain.Entity"),
        Arguments.of(RULES.modulesUseEachOtherThroughApplication(), "alpha.application.port.Store"),
        Arguments.of(RULES.noModuleCycles(), "Cycle detected"),
        Arguments.of(RULES.noPackageCycles(), "Cycle detected"),
        Arguments.of(RULES.tripUseCasesRequireACapability(), "TripUseCases.unchecked("),
        Arguments.of(RULES.tripUseCasesRequireACapability(), "TripUseCases.uncheckedOrder("),
        Arguments.of(RULES.tripUseCasesRequireACapability(), "TripUseCases.onlyNamesIt("),
        Arguments.of(RULES.noHttpSession(), "HttpSession"));
  }

  @ParameterizedTest(name = "{0} · {1}")
  @MethodSource("violations")
  void detectsViolation(ArchRule rule, String expected) {
    assertThat(String.join("\n", rule.evaluate(FIXTURE).getFailureReport().getDetails())).contains(expected);
  }

  @Test
  void allowsInfrastructureToUseAnotherModulesApplication() {
    var report = RULES.modulesUseEachOtherThroughApplication().evaluate(FIXTURE);
    assertThat(report.getFailureReport().getDetails()).noneMatch(detail -> detail.contains("BackToAlpha"));
  }

  @Test
  void acceptsUseCasesThatRequireACapability() {
    assertThat(RULES.tripUseCasesRequireACapability().evaluate(FIXTURE).getFailureReport().getDetails())
        .hasSize(3).noneMatch(detail -> detail.contains("TripUseCases.checked"));
  }

  @Test
  void allowsAModuleToUseItsOwnTables() {
    for (ArchRule rule : List.of(RULES.jooqOnlyInPersistence(), RULES.tablesOnlyByTheirOwner())) {
      assertThat(rule.evaluate(FIXTURE).getFailureReport().getDetails())
          .noneMatch(detail -> detail.contains("OwnTable"));
    }
  }
}
