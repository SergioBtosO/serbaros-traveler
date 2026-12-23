package com.serbaros.traveler.database;

import static com.serbaros.travelerdb.tables.Trip.TRIP;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import com.serbaros.traveler.TravelerApplication;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.travelerdb.tables.records.TripRecord;
import com.serbaros.travelertest.TestDatabase;
import java.sql.Connection;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import org.jooq.DSLContext;
import org.jooq.JSONB;
import org.jooq.SQLDialect;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** jOOQ, las clases generadas y {@code TransactionRunner}, montados como en la API. */
@SpringBootTest(classes = TravelerApplication.class, webEnvironment = WebEnvironment.RANDOM_PORT,
    properties = "logging.level.org.jooq=debug") // Ni así deben salir los parámetros.
@ActiveProfiles("test")
@ExtendWith(OutputCaptureExtension.class)
class PersistenceTest {

  private static final JSONB FIELDS = JSONB.valueOf("""
      {"birthDate":"optional","document":"optional","city":"optional",
       "country":"optional","phone":"optional","email":"required"}""");

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry registry) {
    TestDatabase.register(registry);
  }

  @Autowired DSLContext database;
  @Autowired TransactionRunner transactions;

  @Test
  void readsWhatItWrites() {
    TripRecord trip = insert("Viaje ficticio");
    TripRecord read = database.fetchSingle(TRIP, TRIP.ID.eq(trip.getId()));
    assertThat(read.getBaseCurrency()).isEqualTo("COP");
    assertThat(read.getGoalMinor()).isEqualTo(9007199254740991L);
    assertThat(read.getVersion()).isEqualTo(1);
    assertThat(database.dialect()).isEqualTo(SQLDialect.POSTGRES);
  }

  @Test
  void aFailureUndoesTheWholeTransaction() {
    UUID[] id = new UUID[1];
    assertThatThrownBy(() -> transactions.inTransaction(() -> {
      id[0] = insert("Se deshace").getId();
      return transactions.inTransaction(() -> { // Se une a la exterior.
        throw new IllegalStateException("fallo");
      });
    })).isInstanceOf(IllegalStateException.class);
    assertThat(database.fetchExists(TRIP, TRIP.ID.eq(id[0]))).isFalse();
  }

  /** Dos personas parten de la versión 1: solo una guarda. */
  @Test
  void onlyOneWriteWinsWithTheSameBaseVersion() throws Exception {
    UUID id = insert("Dos a la vez").getId();
    CyclicBarrier together = new CyclicBarrier(2);
    Callable<Integer> write = () -> transactions.inTransaction(() -> {
      try {
        together.await();
      } catch (Exception failure) {
        throw new IllegalStateException(failure);
      }
      return database.update(TRIP).set(TRIP.VERSION, TRIP.VERSION.plus(1))
          .where(TRIP.ID.eq(id), TRIP.VERSION.eq(1)).execute();
    });
    try (var threads = Executors.newVirtualThreadPerTaskExecutor()) {
      var first = threads.submit(write);
      var second = threads.submit(write);
      assertThat(first.get() + second.get()).isEqualTo(1);
    }
    assertThat(database.fetchSingle(TRIP, TRIP.ID.eq(id)).getVersion()).isEqualTo(2);
  }

  /** PostgreSQL adjunta la fila entera al error, y jOOQ sabe escribir los parámetros. */
  @Test
  void databaseErrorsAndLogsCarryNoValues(CapturedOutput output) {
    String personal = "ZZ-FICTICIO-0042";
    TripRecord trip = insert(personal);
    assertThatThrownBy(() -> {
      trip.setMembersMax((short) 100);
      trip.update();
    }).isInstanceOf(DataIntegrityViolationException.class)
        .satisfies(failure -> assertThat(stackTrace(failure)).contains("trip_check").doesNotContain(personal));
    assertThat(output.getAll()).doesNotContain(personal);
  }

  /** El servidor también tiene su log: por defecto escribe la fila rechazada y la sentencia (04, §5). */
  @Test
  void theDatabaseServerLogCarriesNoValues() throws Exception {
    String personal = "ZZ-FICTICIO-0099";
    String sql = "INSERT INTO trip_group (trip_id, id, position, name, types)"
        + " VALUES (gen_random_uuid(), gen_random_uuid(), 0, '" + personal + "', '{}')";
    for (var user : List.<Callable<Connection>>of(
        () -> TestDatabase.api("test"), () -> TestDatabase.migrator("test"))) {
      long before = rejections();
      try (var connection = user.call(); var statement = connection.createStatement()) {
        assertThatThrownBy(() -> statement.execute(sql)).hasMessageContaining("trip_group");
      }
      await().atMost(Duration.ofSeconds(5)).until(() -> rejections() > before);
    }
    assertThat(TestDatabase.serverLog()).doesNotContain(personal);
  }

  private static long rejections() {
    return TestDatabase.serverLog().lines().filter(line -> line.contains("relation \"trip_group\"")).count();
  }

  private TripRecord insert(String title) {
    TripRecord trip = database.newRecord(TRIP);
    trip.setId(UUID.randomUUID());
    trip.setTitle(title);
    trip.setMembersMin((short) 1);
    trip.setMembersMax((short) 2);
    trip.setBaseCurrency("COP");
    trip.setGoalScope("group");
    trip.setGoalMinor(9007199254740991L);
    trip.setGoalCurrency("COP");
    trip.setFieldsConfig(FIELDS);
    trip.insert();
    return trip;
  }

  private static String stackTrace(Throwable failure) {
    var text = new java.io.StringWriter();
    failure.printStackTrace(new java.io.PrintWriter(text));
    return text.toString();
  }
}
