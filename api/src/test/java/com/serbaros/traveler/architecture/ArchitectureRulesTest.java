package com.serbaros.traveler.architecture;

import static org.assertj.core.api.Assertions.assertThat;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.lang.ArchRule;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

/** Cada regla se prueba contra clases que la incumplen a propósito: una regla vacía no protege nada. */
class ArchitectureRulesTest {

  private static final String ROOT = "com.serbaros.archfixture";
  private static final JavaClasses FIXTURE = new ClassFileImporter().importPackages(ROOT);

  static Stream<Arguments> violations() {
    ArchitectureRules rules = new ArchitectureRules(ROOT);
    return Stream.of(
        Arguments.of(rules.coreHasNoFrameworks(), "java.sql.Connection"),
        Arguments.of(rules.coreHasNoFrameworks(), "org.springframework.stereotype.Service"),
        Arguments.of(rules.coreHasNoFrameworks(), "jakarta.validation.constraints.NotNull"),
        Arguments.of(rules.coreIsPlainJava(), "org.slf4j.Logger"),
        Arguments.of(rules.coreDoesNotReadEnvironment(), "getenv"),
        Arguments.of(rules.coreDoesNotKnowOuterLayers(), "UseCaseWithAdapter"),
        Arguments.of(rules.domainDoesNotKnowApplication(), "DomainUsingApplication"),
        Arguments.of(rules.adaptersDoNotKnowEachOther(), "Controller"),
        Arguments.of(rules.infrastructureDoesNotKnowPresentation(), "Adapter"),
        Arguments.of(rules.modulesUseEachOtherThroughApplication(), "beta.domain.Entity"),
        Arguments.of(rules.noModuleCycles(), "Cycle detected"),
        Arguments.of(rules.noPackageCycles(), "Cycle detected"),
        Arguments.of(rules.noHttpSession(), "HttpSession"));
  }

  @ParameterizedTest(name = "{0} · {1}")
  @MethodSource("violations")
  void detectsViolation(ArchRule rule, String expected) {
    assertThat(String.join("\n", rule.evaluate(FIXTURE).getFailureReport().getDetails())).contains(expected);
  }

  @Test
  void allowsInfrastructureToUseAnotherModulesApplication() {
    var report = new ArchitectureRules(ROOT).modulesUseEachOtherThroughApplication().evaluate(FIXTURE);
    assertThat(report.getFailureReport().getDetails()).noneMatch(detail -> detail.contains("BackToAlpha"));
  }
}
