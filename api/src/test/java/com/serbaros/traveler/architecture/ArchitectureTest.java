package com.serbaros.traveler.architecture;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;

@AnalyzeClasses(packages = "com.serbaros.traveler", importOptions = ImportOption.DoNotIncludeTests.class)
class ArchitectureTest {

  private static final ArchitectureRules RULES = new ArchitectureRules("com.serbaros.traveler");

  @ArchTest static final ArchRule coreHasNoFrameworks = RULES.coreHasNoFrameworks();
  @ArchTest static final ArchRule coreIsPlainJava = RULES.coreIsPlainJava();
  @ArchTest static final ArchRule coreDoesNotReadEnvironment = RULES.coreDoesNotReadEnvironment();
  @ArchTest static final ArchRule coreDoesNotKnowOuterLayers = RULES.coreDoesNotKnowOuterLayers();
  @ArchTest static final ArchRule domainDoesNotKnowApplication = RULES.domainDoesNotKnowApplication();
  @ArchTest static final ArchRule adaptersDoNotKnowEachOther = RULES.adaptersDoNotKnowEachOther();
  @ArchTest static final ArchRule infraDoesNotKnowPresentation = RULES.infrastructureDoesNotKnowPresentation();
  @ArchTest static final ArchRule jooqOnlyInPersistence = RULES.jooqOnlyInPersistence();
  @ArchTest static final ArchRule moduleBoundaries = RULES.modulesUseEachOtherThroughApplication();
  @ArchTest static final ArchRule noModuleCycles = RULES.noModuleCycles();
  @ArchTest static final ArchRule noPackageCycles = RULES.noPackageCycles();
  @ArchTest static final ArchRule noHttpSession = RULES.noHttpSession();
}
