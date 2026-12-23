package com.serbaros.traveler.architecture;

import static java.util.Map.entry;
import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.travelerdb.DefaultSchema;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.jooq.Table;

@AnalyzeClasses(packages = "com.serbaros.traveler", importOptions = ImportOption.DoNotIncludeTests.class)
class ArchitectureTest {

  private static final ArchitectureRules RULES =
      new ArchitectureRules("com.serbaros.traveler", "com.serbaros.travelerdb", tableOwners());

  @ArchTest static final ArchRule coreHasNoFrameworks = RULES.coreHasNoFrameworks();
  @ArchTest static final ArchRule coreIsPlainJava = RULES.coreIsPlainJava();
  @ArchTest static final ArchRule coreDoesNotReadEnvironment = RULES.coreDoesNotReadEnvironment();
  @ArchTest static final ArchRule coreDoesNotKnowOuterLayers = RULES.coreDoesNotKnowOuterLayers();
  @ArchTest static final ArchRule domainDoesNotKnowApplication = RULES.domainDoesNotKnowApplication();
  @ArchTest static final ArchRule adaptersDoNotKnowEachOther = RULES.adaptersDoNotKnowEachOther();
  @ArchTest static final ArchRule controllersUseUseCases = RULES.controllersUseUseCases();
  @ArchTest static final ArchRule infraDoesNotKnowPresentation = RULES.infrastructureDoesNotKnowPresentation();
  @ArchTest static final ArchRule jooqOnlyInPersistence = RULES.jooqOnlyInPersistence();
  @ArchTest static final ArchRule sqlOnlyInPersistence = RULES.sqlOnlyInPersistence();
  @ArchTest static final ArchRule tablesOnlyByTheirOwner = RULES.tablesOnlyByTheirOwner();
  @ArchTest static final ArchRule moduleBoundaries = RULES.modulesUseEachOtherThroughApplication();
  @ArchTest static final ArchRule noModuleCycles = RULES.noModuleCycles();
  @ArchTest static final ArchRule noPackageCycles = RULES.noPackageCycles();
  @ArchTest static final ArchRule tripUseCases = RULES.tripUseCasesRequireACapability();
  @ArchTest static final ArchRule noHttpSession = RULES.noHttpSession();

  /** Una tabla nueva sin dueño, o una borrada que sigue en la lista, falla aquí. */
  @ArchTest
  static void everyTableHasAnOwner(JavaClasses classes) {
    assertThat(DefaultSchema.DEFAULT_SCHEMA.getTables()).extracting(Table::getName)
        .containsExactlyInAnyOrderElementsOf(tableOwners().keySet());
  }

  /** {@code 01-modulos-y-ownership.md}, §3. */
  private static Map<String, String> tableOwners() {
    Map<String, String> owners = new HashMap<>();
    Map.ofEntries(
        entry("identity", "user_account user_seen_notification auth_session revoked_session login_attempt "
            + "identity_deletion"),
        entry("access", "trip_membership trip_invitation"),
        entry("trips", "trip trip_member member_personal_data trip_origin trip_group trip_group_member"),
        entry("planning", "trip_plan route route_stop painted_country trip_user_state"),
        entry("bookings", "booking_gate booking_checklist_task booking_item booking_item_participant"),
        entry("agenda", "agenda_entry experience"),
        entry("finance", "payment common_fund fund_contribution trip_exchange_rates trip_exchange_rate"),
        entry("files", "file_object file_deletion"),
        entry("geocoding", "geocode_cache"),
        entry("tripimport", "trip_import"),
        entry("activity", "activity_log"),
        entry("audit", "security_audit_event"),
        entry("platform", "idempotency_key removal_log"))
        .forEach((module, tables) -> List.of(tables.split(" ")).forEach(table -> owners.put(table, module)));
    return owners;
  }
}
