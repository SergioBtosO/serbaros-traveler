package com.serbaros.traveler.files;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.files.application.FileCleanup;
import com.serbaros.travelertest.TestStorage;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

/** 04, §4. El paso del tiempo se simula cambiando las fechas guardadas. */
class FileCleanupTest extends FilesTestBase {

  private static final byte[] PNG = SampleFiles.png(30, 20);

  @Autowired FileCleanup cleanup;

  private Person ana;
  private UUID trip;

  @BeforeEach
  void newTrip() throws Exception {
    execute("DELETE FROM file_deletion"); // Lo que hayan dejado otras pruebas en la misma base de datos.
    ana = person("Ana Prueba");
    trip = createTrip(ana, UUID.randomUUID());
  }

  private static void age(UUID file, String column, String time) throws Exception {
    execute("UPDATE file_object SET " + column + " = now() - interval '" + time + "' WHERE id = ?", file);
  }

  private static boolean exists(UUID file) throws Exception {
    return count("SELECT count(*) FROM file_object WHERE id = ?", file) == 1;
  }

  @Test
  void unusedFilesLastADay() throws Exception {
    UUID unlinked = uploaded(ana, trip, "cover", "image/png", PNG);
    UUID abandoned = UUID.randomUUID();
    ok(request(ana, trip, abandoned, "cover", "image/png", PNG.length));
    age(unlinked, "verified_at", "23 hours");
    age(abandoned, "created_at", "23 hours");
    cleanup.run();
    assertThat(exists(unlinked)).isTrue();
    assertThat(exists(abandoned)).isTrue();

    age(unlinked, "verified_at", "25 hours");
    age(abandoned, "created_at", "25 hours");
    cleanup.run();
    assertThat(exists(unlinked)).isFalse();
    assertThat(exists(abandoned)).isFalse();
    assertProblem(link(ana, trip, unlinked), 404, "RESOURCE_NOT_FOUND");
  }

  @Test
  void aLinkedFileStays() throws Exception {
    UUID cover = uploaded(ana, trip, "cover", "image/png", PNG);
    ok(call(ana, "PUT", "/" + trip + "/cover", 1, "{'fileId':'" + cover + "'}"));
    age(cover, "verified_at", "300 days");
    age(cover, "created_at", "300 days");
    execute("UPDATE file_deletion SET delete_after = now() - interval '1 minute'");
    cleanup.run();
    assertThat(download(ok(link(ana, trip, cover))).body()).isEqualTo(PNG);
    assertThat(deletions()).isZero(); // También la copia temporal de la subida.
  }

  @Test
  void objectsGoWhenTheirTimeComes() throws Exception {
    UUID cover = uploaded(ana, trip, "cover", "image/png", PNG);
    JsonNode address = ok(link(ana, trip, cover));
    age(cover, "verified_at", "25 hours");
    cleanup.run();
    assertThat(download(address).statusCode()).isEqualTo(200);
    execute("UPDATE file_deletion SET delete_after = now() - interval '1 minute'");
    cleanup.run();
    assertThat(download(address).statusCode()).isEqualTo(404);
    assertThat(deletions()).isZero();
  }

  @Test
  void whenTheStoreIsDownItTriesAgainLater() throws Exception {
    execute("INSERT INTO file_deletion (object_key, delete_after) VALUES ('prueba/1', now() - interval '1 minute'),"
        + " ('prueba/2', now() - interval '1 minute')");
    TestStorage.beforeEach((operation, key) -> {
      throw TestStorage.down();
    });
    assertThat(cleanup.run().failed()).isTrue();
    assertThat(count("SELECT count(*) FROM file_deletion WHERE attempts = 1 AND delete_after > now()"
        + " + interval '50 minutes'")).isOne();
    TestStorage.reset();
    assertThat(cleanup.run().objects()).isOne();
    assertThat(deletions()).isOne();
  }
}
