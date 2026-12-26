package com.serbaros.traveler.files;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.files.application.port.FileStorage;
import com.serbaros.travelertest.TestStorage;
import java.net.URI;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import tools.jackson.databind.JsonNode;

@ExtendWith(OutputCaptureExtension.class)
class FilesHttpTest extends FilesTestBase {

  private static final byte[] PNG = SampleFiles.png(30, 20);
  private static final byte[] PDF = SampleFiles.pdf("Recibo ficticio");

  @Autowired FileStorage storage;

  private Person owner;
  private Person editor;
  private Person viewer;
  private UUID trip;

  @BeforeEach
  void newTrip() throws Exception {
    owner = person("Ana Prueba");
    editor = person("Bruno Prueba");
    viewer = person("Carla Prueba");
    trip = createTrip(owner, UUID.randomUUID());
    join(trip, editor, "editor");
    join(trip, viewer, "viewer");
  }

  private UUID receipt() throws Exception {
    return uploaded(editor, trip, "booking-receipt", "application/pdf", PDF);
  }

  private static String key(UUID file) throws Exception {
    // La única forma de saberla: la API nunca la devuelve.
    return column("SELECT object_key FROM file_object WHERE id = ?", file);
  }

  private HttpResponse<String> cover(int version, Object file) throws Exception {
    return call(owner, "PUT", "/" + trip + "/cover", version, "{'fileId':" + quoted(file) + "}");
  }

  // --- Subir y leer

  @Test
  void aCoverGoesFromTheBrowserToTheTrip(CapturedOutput output) throws Exception {
    UUID file = UUID.randomUUID();
    JsonNode link = ok(request(owner, trip, file, "cover", "image/png", PNG.length));
    String url = link.get("url").asString();
    // El navegador no puede enviar cabeceras x-amz-*: el CORS solo admite Content-Type (05, §5).
    assertThat(url).startsWith(TestStorage.url() + "/traveler/uploads/").doesNotContainIgnoringCase("checksum")
        .contains("X-Amz-SignedHeaders=content-length%3Bcontent-type%3Bhost").contains("X-Amz-Expires=300")
        .doesNotContain(trip.toString()).doesNotContain(file.toString());

    assertProblem(verify(owner, trip, file), 409, "FILE_NOT_READY");
    assertProblem(link(owner, trip, file), 409, "FILE_NOT_READY");
    assertProblem(cover(1, file), 409, "FILE_NOT_READY");

    assertThat(put(link, PNG)).isEqualTo(200);
    JsonNode ready = ok(verify(owner, trip, file));
    assertThat(ready.toString()).isEqualTo("{\"fileId\":\"" + file + "\",\"mimeType\":\"image/png\",\"sizeBytes\":"
        + PNG.length + ",\"status\":\"ready\"}");
    assertThat(ok(verify(owner, trip, file))).isEqualTo(ready);

    JsonNode changed = ok(cover(1, file));
    assertThat(changed.get("cover")).isEqualTo(ready);
    assertThat(changed.get("version").asInt()).isEqualTo(2);

    JsonNode download = ok(link(viewer, trip, file));
    var content = download(download);
    assertThat(content.body()).isEqualTo(PNG);
    assertThat(content.headers().firstValue("Content-Type")).hasValue("image/png");
    assertThat(content.headers().firstValue("Cache-Control")).hasValue("private, no-store");
    assertThat(content.headers().firstValue("Content-Disposition")).hasValue("inline");
    assertThat(output.getAll()).doesNotContain("X-Amz-").doesNotContain("uploads/").doesNotContain("files/" + file);
  }

  @Test
  void aPdfIsDownloadedNotOpened() throws Exception {
    var content = download(ok(link(viewer, trip, receipt())));
    assertThat(content.body()).isEqualTo(PDF);
    assertThat(content.headers().firstValue("Content-Type")).hasValue("application/pdf");
    assertThat(content.headers().firstValue("Content-Disposition")).hasValue("attachment");
  }

  @Test
  void theStoreOnlyTakesWhatWasSigned() throws Exception {
    JsonNode link = ok(request(owner, trip, UUID.randomUUID(), "cover", "image/png", PNG.length));
    assertThat(put(link, "text/html", PNG)).isEqualTo(403);
    assertThat(put(link, new byte[PNG.length + 1])).isEqualTo(403);
    var other = URI.create(link.get("url").asString().replaceAll("uploads/[^?]+", "uploads/otra"));
    assertThat(put(other, "image/png", PNG)).isEqualTo(403);
  }

  /** Dice ser una imagen, pero no lo es: se borra y hay que pedir otra subida. */
  @Test
  void aFileThatIsNotWhatItClaimsIsRejected() throws Exception {
    byte[] page = "<script>alert(1)</script>".getBytes();
    UUID file = UUID.randomUUID();
    JsonNode link = ok(request(owner, trip, file, "cover", "image/png", page.length));
    String key = key(file);
    assertThat(put(link, page)).isEqualTo(200);
    assertProblem(verify(owner, trip, file), 422, "FILE_NOT_ALLOWED");
    assertProblem(verify(owner, trip, file), 404, "RESOURCE_NOT_FOUND");
    assertThat(count("SELECT count(*) FROM file_deletion WHERE object_key = ?", key)).isOne();
    assertThat(put(ok(request(owner, trip, file, "cover", "image/png", PNG.length)), PNG)).isEqualTo(200);
    ok(verify(owner, trip, file));
  }

  @Test
  void theOldAddressCannotChangeAVerifiedFile() throws Exception {
    UUID file = UUID.randomUUID();
    JsonNode link = ok(request(owner, trip, file, "cover", "image/png", PNG.length));
    put(link, PNG);
    ok(verify(owner, trip, file));
    assertThat(put(link, new byte[PNG.length])).isEqualTo(200);
    assertThat(download(ok(link(owner, trip, file))).body()).isEqualTo(PNG);
  }

  @Test
  void askingAgainRenewsTheAddress() throws Exception {
    UUID file = UUID.randomUUID();
    ok(request(owner, trip, file, "cover", "image/png", PNG.length));
    String key = key(file);
    JsonNode renewed = ok(request(owner, trip, file, "cover", "image/png", PNG.length));
    assertThat(renewed.get("url").asString()).contains(key);
    assertProblem(request(owner, trip, file, "cover", "image/png", 11), 409, "ID_ALREADY_EXISTS");
    put(renewed, PNG);
    ok(verify(owner, trip, file));
    assertProblem(request(owner, trip, file, "cover", "image/png", PNG.length), 409, "ID_ALREADY_EXISTS");
  }

  @Test
  void onlySomeTypesAndSizes() throws Exception {
    for (String body : List.of(upload(UUID.randomUUID(), "cover", "application/pdf", 10),
        upload(UUID.randomUUID(), "cover", "image/gif", 10), upload(UUID.randomUUID(), "cover", "image/png", 0),
        upload(UUID.randomUUID(), "cover", "image/png", 15 * 1024 * 1024 + 1),
        upload(UUID.randomUUID(), "booking-receipt", "image/png", 5 * 1024 * 1024 + 1))) {
      assertProblem(call(owner, "POST", "/" + trip + "/uploads", null, body), 400, "REQUEST_INVALID");
    }
  }

  @Test
  void whoCanLinkItCanUploadIt() throws Exception {
    assertProblem(request(editor, trip, UUID.randomUUID(), "cover", "image/png", 10), 403, "PERMISSION_DENIED");
    assertProblem(request(viewer, trip, UUID.randomUUID(), "experience-photo", "image/png", 10), 403,
        "PERMISSION_DENIED");
    UUID file = receipt();
    assertProblem(verify(viewer, trip, file), 403, "PERMISSION_DENIED");
    Person stranger = person("Otra cuenta");
    assertProblem(link(stranger, trip, file), 404, "TRIP_NOT_FOUND");
    // Un archivo no se alcanza desde otro viaje, aunque se tenga acceso a los dos.
    UUID other = createTrip(owner, UUID.randomUUID());
    assertProblem(link(owner, other, file), 404, "RESOURCE_NOT_FOUND");
  }

  @Test
  void verifyingTwiceAtOnceKeepsOneCopy() throws Exception {
    UUID file = UUID.randomUUID();
    put(ok(request(owner, trip, file, "cover", "image/png", PNG.length)), PNG);
    Callable<Integer> verify = () -> verify(owner, trip, file).statusCode();
    try (var threads = Executors.newFixedThreadPool(4)) {
      for (var result : threads.invokeAll(List.of(verify, verify, verify, verify))) {
        assertThat(result.get()).isEqualTo(200);
      }
    }
    assertThat(count("SELECT count(*) FROM file_deletion WHERE object_key = ?", key(file))).isZero();
    assertThat(download(ok(link(owner, trip, file))).body()).isEqualTo(PNG);
  }

  @Test
  void whenTheStoreIsDownNothingChanges(CapturedOutput output) throws Exception {
    UUID file = UUID.randomUUID();
    put(ok(request(owner, trip, file, "cover", "image/png", PNG.length)), PNG);
    for (String broken : List.of("size", "copy", "read")) {
      TestStorage.beforeEach((operation, key) -> {
        if (operation.equals(broken)) {
          throw TestStorage.down();
        }
      });
      assertProblem(verify(owner, trip, file), 503, "STORAGE_UNAVAILABLE");
    }
    TestStorage.reset();
    ok(verify(owner, trip, file));
    assertThat(output.getAll()).doesNotContain("X-Amz-");
  }

  @Test
  void eachAccountHasItsSpace() throws Exception {
    execute("INSERT INTO file_object (trip_id, id, purpose, mime_type, size_bytes, object_key, uploaded_by)"
        + " SELECT ?, gen_random_uuid(), 'booking-receipt', 'application/pdf', 5242880, gen_random_uuid()::text, ?"
        + " FROM generate_series(1, 100)", trip, editor.id());
    assertProblem(request(editor, trip, UUID.randomUUID(), "booking-receipt", "application/pdf", 1), 409,
        "COLLECTION_LIMIT_REACHED");
    ok(request(owner, trip, UUID.randomUUID(), "booking-receipt", "application/pdf", 1));
  }

  // --- Enlazar

  @Test
  void aNewCoverReplacesTheOldOne() throws Exception {
    UUID first = uploaded(owner, trip, "cover", "image/png", PNG);
    UUID second = uploaded(owner, trip, "cover", "image/png", PNG);
    String firstKey = key(first);
    ok(cover(1, first));
    assertThat(ok(cover(2, first)).get("version").asInt()).isEqualTo(2); // Repetirla no cambia nada.
    assertThat(ok(cover(2, second)).at("/cover/fileId").asString()).isEqualTo(second.toString());
    assertProblem(link(owner, trip, first), 404, "RESOURCE_NOT_FOUND");
    assertThat(count("SELECT count(*) FROM file_deletion WHERE object_key = ? AND delete_after > now()"
        + " + interval '6 days'", firstKey)).isOne();
    assertThat(ok(cover(3, null)).get("cover").isNull()).isTrue();
    assertThat(count("SELECT count(*) FROM file_object WHERE trip_id = ?", trip)).isZero();
    assertConflict(cover(1, null), "Trip", trip, 4);
    assertProblem(cover(4, UUID.randomUUID()), 422, "REFERENCE_INVALID");
    assertThat(ok(get(owner, "/" + trip + "/activity")).toString()).contains("Portada actualizada")
        .contains("Portada eliminada");
  }

  private UUID item() throws Exception {
    UUID item = UUID.randomUUID();
    ok(call(editor, "POST", "/" + trip + "/booking-items", null, "{'id':'" + item + "','item':{'category':'other',"
        + "'direction':'expense','title':'Seguro','status':'pending','cost':{'amountMinor':1000,'currency':'EUR'},"
        + "'payer':{'kind':'none'},'participants':{'mode':'auto','memberIds':[]},"
        + "'split':{'kind':'equal'},'startDate':null,'endDate':null,'location':'','code':'','url':null,'notes':''}}"));
    return item;
  }

  private HttpResponse<String> bookingReceipt(UUID item, int version, Object file, String name) throws Exception {
    return call(editor, "PUT", "/" + trip + "/booking-items/" + item + "/receipt", version,
        "{'fileId':" + quoted(file) + ",'receiptName':'" + name + "'}");
  }

  @Test
  void aReceiptHasAName() throws Exception {
    UUID item = item();
    UUID file = receipt();
    JsonNode linked = ok(bookingReceipt(item, 1, file, "factura.pdf"));
    assertThat(linked.at("/receipt/fileId").asString()).isEqualTo(file.toString());
    assertThat(linked.get("receiptName").asString()).isEqualTo("factura.pdf");
    assertThat(linked.get("version").asInt()).isEqualTo(2);
    assertThat(ok(bookingReceipt(item, 2, file, "otro.pdf")).get("receiptName").asString()).isEqualTo("otro.pdf");
    assertThat(count("SELECT count(*) FROM file_object WHERE id = ? AND linked", file)).isOne();
    JsonNode removed = ok(bookingReceipt(item, 3, null, "da igual"));
    assertThat(removed.get("receipt").isNull()).isTrue();
    assertThat(removed.get("receiptName").asString()).isEmpty();
    assertThat(count("SELECT count(*) FROM file_object WHERE id = ?", file)).isZero();
    assertProblem(bookingReceipt(UUID.randomUUID(), 1, null, ""), 404, "RESOURCE_NOT_FOUND");
  }

  /** Quitarlo de un sitio borraría también el del otro. */
  @Test
  void aFileBelongsToOnePlace() throws Exception {
    UUID one = item();
    UUID other = item();
    UUID file = receipt();
    ok(bookingReceipt(one, 1, file, ""));
    assertProblem(bookingReceipt(other, 1, file, ""), 422, "FILE_NOT_ALLOWED");
    assertProblem(cover(1, receipt()), 422, "FILE_NOT_ALLOWED");

    UUID contested = receipt();
    UUID third = item();
    try (var threads = Executors.newFixedThreadPool(2)) {
      var results = threads.invokeAll(List.<Callable<Integer>>of(
          () -> bookingReceipt(other, 1, contested, "").statusCode(),
          () -> bookingReceipt(third, 1, contested, "").statusCode()));
      assertThat(List.of(results.get(0).get(), results.get(1).get())).containsExactlyInAnyOrder(200, 422);
    }
  }

  @Test
  void anExperienceStartsWithItsPhoto() throws Exception {
    String path = "/" + trip + "/experiences/booking:" + UUID.randomUUID() + "/photo";
    UUID photo = uploaded(editor, trip, "experience-photo", "image/jpeg", SampleFiles.jpeg(30, 20));
    var request = as(editor, "/api/v1/trips" + path).header("If-None-Match", "*");
    JsonNode saved = ok(checked("PUT", path, json(request, "PUT", "{\"fileId\":\"" + photo + "\"}")));
    assertThat(saved.at("/photo/fileId").asString()).isEqualTo(photo.toString());
    assertThat(saved.get("version").asInt()).isOne();
    assertProblem(call(editor, "PUT", path, 1, "{'fileId':null}"), 400, "REQUEST_INVALID");
    JsonNode removed = ok(call(editor, "DELETE", path, 1, null));
    assertThat(removed.get("photo").isNull()).isTrue();
    assertThat(removed.get("version").asInt()).isEqualTo(2);
    assertProblem(call(editor, "DELETE", path, 2, null), 404, "RESOURCE_NOT_FOUND");
    assertThat(count("SELECT count(*) FROM file_object WHERE id = ?", photo)).isZero();
  }
}
