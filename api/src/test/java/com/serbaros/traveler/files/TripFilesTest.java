package com.serbaros.traveler.files;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.contract.Contract;
import com.serbaros.traveler.files.application.FileCleanup;
import com.serbaros.traveler.files.application.port.FileStorage;
import com.serbaros.travelertest.TestStorage;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.yaml.snakeyaml.Yaml;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/** Los adjuntos de un viaje entero: al subirlo desde el dispositivo (03, §5) y al duplicarlo (01, §4). */
class TripFilesTest extends FilesTestBase {

  private static final int MANY = 300;
  private static final Pattern ID = Pattern.compile("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}");
  private static final byte[] PNG = SampleFiles.png(30, 20);
  private static final byte[] PDF = SampleFiles.pdf("Recibo ficticio");
  private static final String ANA = "00000000-0000-4000-8000-000000000011";
  private static final String BRUNO = "00000000-0000-4000-8000-000000000012";

  @Autowired FileCleanup cleanup;
  @Autowired FileStorage storage;

  private final UUID trip = UUID.randomUUID();
  private final UUID cover = UUID.randomUUID();
  private final UUID receipt = UUID.randomUUID();
  private final UUID paymentReceipt = UUID.randomUUID();
  private final UUID photo = UUID.randomUUID();
  private Person ana;

  @BeforeEach
  void newAccount() throws Exception {
    ana = person("Ana Prueba");
  }

  // --- Subir desde el dispositivo

  /** El viaje del contrato con un adjunto de cada clase. */
  @SuppressWarnings("unchecked")
  private ObjectNode sample() throws Exception {
    Map<String, Object> contract = new Yaml().load(Files.readString(Path.of("openapi/traveler-v1.yaml")));
    var examples = (Map<String, Map<String, Object>>) ((Map<String, Object>) contract.get("components")).get("examples");
    ObjectNode request = JsonMapper.shared().valueToTree(examples.get("ImportTripRequest").get("value"));
    var bundle = (ObjectNode) request.get("bundle");
    ((ObjectNode) bundle.get("trip")).put("id", trip.toString()).put("coverFileId", cover.toString());
    ((ObjectNode) bundle.at("/bookingItems/0")).put("receiptFileId", receipt.toString()).put("receiptName", "hotel.pdf");
    ((ObjectNode) bundle.at("/experiences/0")).put("photoFileId", photo.toString());
    ObjectNode payment = ((ArrayNode) bundle.get("payments")).addObject().put("id", UUID.randomUUID().toString())
        .put("createdAt", "2027-04-20T10:00:00Z").put("from", BRUNO).put("to", ANA).put("type", "partial")
        .put("date", "2027-04-20").put("method", "Efectivo").put("notes", "")
        .put("receiptFileId", paymentReceipt.toString()).put("receiptName", "pago.pdf");
    payment.putObject("amount").put("amountMinor", 1000).put("currency", "EUR");
    payment.putObject("appliedRate").put("tableVersion", "legacy-2026-11").put("from", "EUR").put("to", "EUR")
        .put("rate", "1/1");
    ((ObjectNode) request.at("/netBalances/0")).put("netMinor", 16000);
    ((ObjectNode) request.at("/netBalances/1")).put("netMinor", -3000);
    ArrayNode files = ((ArrayNode) bundle.get("files")).removeAll();
    file(files, cover, "cover", "image/png", PNG.length);
    file(files, receipt, "booking-receipt", "application/pdf", PDF.length);
    file(files, paymentReceipt, "payment-receipt", "application/pdf", PDF.length);
    file(files, photo, "experience-photo", "image/png", PNG.length);
    return request;
  }

  private static void file(ArrayNode files, UUID id, String purpose, String mimeType, int size) {
    files.addObject().put("fileId", id.toString()).put("purpose", purpose).put("mimeType", mimeType)
        .put("sizeBytes", size);
  }

  private HttpResponse<String> upload(JsonNode request) throws Exception {
    byte[] body = request.toString().getBytes(StandardCharsets.UTF_8);
    var response = send(as(ana, "/api/v1/trip-imports").header("Content-Type", "application/json")
        .header("Idempotency-Key", UUID.randomUUID().toString()).header("Content-Digest", "sha-256=:"
            + Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-256").digest(body)) + ":")
        .timeout(Duration.ofSeconds(60)).POST(BodyPublishers.ofByteArray(body)));
    Contract.check("POST", "/api/v1/trip-imports", response);
    return response;
  }

  private JsonNode status() throws Exception {
    var response = send(as(ana, "/api/v1/trip-imports/" + trip));
    Contract.check("GET", "/api/v1/trip-imports/" + trip, response);
    return ok(response);
  }

  private void send(UUID file, String purpose, String mimeType, byte[] content) throws Exception {
    assertThat(put(ok(request(ana, trip, file, purpose, mimeType, content.length)), content)).isEqualTo(200);
    ok(verify(ana, trip, file));
  }

  private void importWithFiles() throws Exception {
    ok(upload(sample()));
    send(cover, "cover", "image/png", PNG);
    send(receipt, "booking-receipt", "application/pdf", PDF);
    send(paymentReceipt, "payment-receipt", "application/pdf", PDF);
    send(photo, "experience-photo", "image/png", PNG);
  }

  @Test
  void attachmentsArriveOneByOne() throws Exception {
    JsonNode done = ok(upload(sample()));
    assertThat(done.get("status").asString()).isEqualTo("awaiting_files");
    assertThat(done.get("pendingFiles")).hasSize(4);
    assertThat(ok(get(ana, "/" + trip)).at("/cover/status").asString()).isEqualTo("pending");
    assertThat(status().get("pendingFiles")).hasSize(4);

    send(cover, "cover", "image/png", PNG);
    assertThat(status().get("pendingFiles")).hasSize(3);
    // Subirlo otra vez, incluso con otra clave, dice cuáles faltan.
    JsonNode again = ok(upload(sample()));
    assertThat(again.get("alreadyInAccount").asBoolean()).isTrue();
    assertThat(again.get("status").asString()).isEqualTo("awaiting_files");
    assertThat(again.get("pendingFiles")).hasSize(3);

    send(receipt, "booking-receipt", "application/pdf", PDF);
    send(paymentReceipt, "payment-receipt", "application/pdf", PDF);
    send(photo, "experience-photo", "image/png", PNG);
    assertThat(status().get("status").asString()).isEqualTo("completed");
    assertThat(status().get("pendingFiles")).isEmpty();
    assertThat(download(ok(link(ana, trip, cover))).body()).isEqualTo(PNG);
    assertThat(ok(get(ana, "/" + trip)).get("version").asInt()).isOne();
    assertThat(ok(get(ana, "/" + trip + "/booking-items")).toString()).contains(receipt.toString()).contains("hotel.pdf");
  }

  @ParameterizedTest
  @ValueSource(strings = {"notCited", "citedTwice", "wrongPlace", "twice", "missing"})
  void everyFileIsCitedOnce(String broken) throws Exception {
    ObjectNode request = sample();
    var bundle = request.get("bundle");
    var files = (ArrayNode) bundle.get("files");
    switch (broken) {
      case "notCited" -> file(files, UUID.randomUUID(), "booking-receipt", "application/pdf", 10);
      case "citedTwice" -> ((ObjectNode) bundle.at("/bookingItems/1")).put("receiptFileId", receipt.toString());
      case "wrongPlace" -> ((ObjectNode) files.get(0)).put("purpose", "experience-photo");
      case "twice" -> files.add(files.get(0).deepCopy());
      case "missing" -> files.remove(0);
      default -> throw new IllegalArgumentException(broken);
    }
    assertProblem(upload(request), 422, "IMPORT_BUNDLE_INCONSISTENT");
    assertThat(count("SELECT count(*) FROM trip WHERE id = ?", trip)).isZero();
  }

  @Test
  void attachmentsCountInTheSpaceOfTheAccount() throws Exception {
    UUID other = createTrip(ana, UUID.randomUUID());
    execute("INSERT INTO file_object (trip_id, id, purpose, mime_type, size_bytes, object_key, uploaded_by)"
        + " SELECT ?, gen_random_uuid(), 'booking-receipt', 'application/pdf', 5242880, gen_random_uuid()::text, ?"
        + " FROM generate_series(1, 100)", other, ana.id());
    assertProblem(upload(sample()), 409, "COLLECTION_LIMIT_REACHED");
    assertThat(count("SELECT count(*) FROM trip WHERE id = ?", trip)).isZero();
  }

  /** Una foto que el dispositivo guardó mal: el viaje sigue, sin ella. */
  @Test
  void aRejectedAttachmentLeavesTheTripWithoutIt() throws Exception {
    ok(upload(sample()));
    byte[] page = new byte[PNG.length];
    assertThat(put(ok(request(ana, trip, cover, "cover", "image/png", page.length)), page)).isEqualTo(200);
    assertProblem(verify(ana, trip, cover), 422, "FILE_NOT_ALLOWED");
    JsonNode stored = ok(get(ana, "/" + trip));
    assertThat(stored.get("cover").isNull()).isTrue();
    assertThat(stored.get("version").asInt()).isEqualTo(2);
    assertThat(status().get("pendingFiles")).hasSize(3);
  }

  @Test
  void whatDoesNotArriveInAWeekIsGivenUp() throws Exception {
    ok(upload(sample()));
    send(photo, "experience-photo", "image/png", PNG);
    execute("UPDATE file_object SET created_at = now() - interval '6 days' WHERE trip_id = ?", trip);
    cleanup.run();
    assertThat(status().get("pendingFiles")).hasSize(3);
    execute("UPDATE file_object SET created_at = now() - interval '8 days' WHERE trip_id = ?", trip);
    cleanup.run();
    cleanup.run();
    JsonNode done = status();
    assertThat(done.get("status").asString()).isEqualTo("completed");
    assertThat(done.get("notices").toString())
        .isEqualTo("[{\"code\":\"FILES_NOT_RECEIVED\",\"count\":3,\"amountEurMinor\":null}]");
    assertThat(ok(get(ana, "/" + trip)).get("cover").isNull()).isTrue();
    String items = ok(get(ana, "/" + trip + "/booking-items")).toString();
    assertThat(items).doesNotContain("hotel.pdf").doesNotContain(receipt.toString());
    assertThat(ok(get(ana, "/" + trip + "/payments")).toString()).doesNotContain("pago.pdf");
    assertThat(ok(get(ana, "/" + trip + "/experiences")).toString()).contains(photo.toString());
  }

  // --- Duplicar

  private HttpResponse<String> duplicate(Person person, UUID key, UUID copy, String more) throws Exception {
    return call(person, "POST", "/" + trip + "/duplicate", null, key, "{'newTripId':'" + copy + "'" + more + "}");
  }

  /** Todo lo que se ve de un viaje, con los ids cambiados por su orden de aparición. */
  private String everything(UUID id) throws Exception {
    var all = new StringBuilder();
    for (String part : List.of("", "/plan", "/booking-items", "/booking-gate", "/agenda-entries", "/experiences",
        "/payments", "/common-fund", "/exchange-rates", "/balance")) {
      String body = ok(get(ana, "/" + id + part)).toString();
      all.append(body.replaceAll("\"(createdAt|updatedAt|balanceRevision)\":\"[^\"]*\"", "")
          .replaceAll("\"version\":[0-9]+", "").replaceAll("\"memberId\":null\\}", "}")).append('\n');
    }
    var order = new HashMap<String, Integer>();
    return ID.matcher(all).replaceAll(found -> "id" + order.computeIfAbsent(found.group(), any -> order.size()));
  }

  private Set<String> ids(UUID id) throws Exception {
    var ids = new HashSet<String>();
    for (String part : List.of("", "/plan", "/booking-items", "/agenda-entries", "/experiences", "/payments",
        "/common-fund")) {
      ID.matcher(ok(get(ana, "/" + id + part)).toString()).results().forEach(found -> ids.add(found.group()));
    }
    return ids;
  }

  @Test
  void theCopyIsTheSameTripWithOtherIds() throws Exception {
    importWithFiles();
    UUID copy = UUID.randomUUID();
    JsonNode created = ok(duplicate(ana, UUID.randomUUID(), copy, ""));
    assertThat(created.get("id").asString()).isEqualTo(copy.toString());
    assertThat(created.at("/myAccess/role").asString()).isEqualTo("owner");
    assertThat(created.get("version").asInt()).isOne();

    assertThat(everything(copy)).isEqualTo(everything(trip));
    Set<String> shared = ids(copy);
    shared.retainAll(ids(trip));
    assertThat(shared).isEmpty();

    var keys = count("SELECT count(DISTINCT object_key) FROM file_object WHERE trip_id IN (?, ?)", trip, copy);
    assertThat(keys).isEqualTo(8);
    assertThat(count("SELECT count(*) FROM file_deletion WHERE object_key IN (SELECT object_key FROM file_object"
        + " WHERE trip_id = ?)", copy)).isZero();
    assertThat(ok(get(ana, "/" + copy + "/activity")).get("items")).hasSizeLessThanOrEqualTo(1);

    // Son independientes: borrar el original no se lleva los archivos de la copia.
    assertThat(call(ana, "DELETE", "/" + trip, 1, null).statusCode()).isEqualTo(204);
    execute("UPDATE file_deletion SET delete_after = now() - interval '1 minute'");
    cleanup.run();
    String copied = ok(get(ana, "/" + copy)).at("/cover/fileId").asString();
    assertThat(download(ok(link(ana, copy, UUID.fromString(copied)))).body()).isEqualTo(PNG);
  }

  /** Sin partidas, fondo, tasas ni archivos. */
  @Test
  void aNewTripCanBeCopiedToo() throws Exception {
    ok(call(ana, "POST", "", null, newTrip(trip, UUID.randomUUID(), UUID.randomUUID())));
    UUID copy = UUID.randomUUID();
    JsonNode created = ok(duplicate(ana, UUID.randomUUID(), copy, ""));
    assertThat(everything(copy)).isEqualTo(everything(trip));
    assertThat(created.at("/myAccess/memberId")).isEqualTo(created.at("/members/0/id"));
  }

  @Test
  void aRepeatedRequestGivesTheSameCopy() throws Exception {
    importWithFiles();
    UUID copy = UUID.randomUUID();
    UUID key = UUID.randomUUID();
    JsonNode first = ok(duplicate(ana, key, copy, ",'title':'  Otra vez  '"));
    assertThat(first.at("/definition/title").asString()).isEqualTo("Otra vez");
    long queued = deletions();
    var again = duplicate(ana, key, copy, ",'title':'  Otra vez  '");
    assertThat(ok(again)).isEqualTo(first);
    assertThat(again.headers().firstValue("Idempotency-Replayed")).hasValue("true");
    assertThat(deletions()).isEqualTo(queued); // Ni siquiera vuelve a copiar.
    assertProblem(duplicate(ana, key, copy, ""), 422, "IDEMPOTENCY_KEY_REUSED");
    assertProblem(duplicate(ana, UUID.randomUUID(), copy, ""), 409, "ID_ALREADY_EXISTS");
    assertThat(call(ana, "DELETE", "/" + copy, 1, null).statusCode()).isEqualTo(204);
    assertProblem(duplicate(ana, key, copy, ",'title':'  Otra vez  '"), 409, "IDEMPOTENT_RESULT_GONE");
  }

  @Test
  void ifAFileCannotBeCopiedThereIsNoCopy() throws Exception {
    importWithFiles();
    UUID copy = UUID.randomUUID();
    UUID key = UUID.randomUUID();
    var copies = new AtomicInteger();
    TestStorage.beforeEach((operation, object) -> {
      if (operation.equals("copy") && copies.incrementAndGet() == 3) {
        throw TestStorage.down();
      }
    });
    assertProblem(duplicate(ana, key, copy, ""), 503, "STORAGE_UNAVAILABLE");
    assertProblem(get(ana, "/" + copy), 404, "TRIP_NOT_FOUND");
    assertThat(count("SELECT count(*) FROM file_object WHERE trip_id = ?", copy)).isZero();
    // Lo que llegó a copiarse está apuntado para borrarse, y la clave sigue valiendo.
    assertThat(count("SELECT count(*) FROM file_deletion WHERE object_key LIKE 'files/%'"
        + " AND delete_after BETWEEN now() + interval '23 hours' AND now() + interval '24 hours'"))
        .isGreaterThanOrEqualTo(4);
    TestStorage.reset();
    ok(duplicate(ana, key, copy, ""));
  }

  @Test
  void ifAFileChangesMeanwhileItStartsAgain() throws Exception {
    importWithFiles();
    UUID other = uploaded(ana, trip, "cover", "image/png", SampleFiles.png(5, 5));
    var changes = new AtomicInteger();
    TestStorage.beforeEach((operation, object) -> {
      if (operation.equals("copy") && changes.getAndIncrement() == 0) {
        try {
          ok(call(ana, "PUT", "/" + trip + "/cover", 1, "{'fileId':'" + other + "'}"));
        } catch (Exception failure) {
          throw new IllegalStateException(failure);
        }
      }
    });
    UUID copy = UUID.randomUUID();
    String copied = ok(duplicate(ana, UUID.randomUUID(), copy, "")).at("/cover/fileId").asString();
    assertThat(download(ok(link(ana, copy, UUID.fromString(copied)))).body()).isEqualTo(SampleFiles.png(5, 5));
    assertThat(changes.get()).isGreaterThan(4);
  }

  @Test
  void attachmentsStillOnTheirWayAreNotCopied() throws Exception {
    ok(upload(sample()));
    send(photo, "experience-photo", "image/png", PNG);
    UUID copy = UUID.randomUUID();
    assertThat(ok(duplicate(ana, UUID.randomUUID(), copy, "")).get("cover").isNull()).isTrue();
    assertThat(ok(get(ana, "/" + copy + "/booking-items")).toString()).doesNotContain("hotel.pdf");
    assertThat(count("SELECT count(*) FROM file_object WHERE trip_id = ?", copy)).isOne();
  }

  /** Los datos personales: un {@code owner}, todos; los demás, los suyos ({@code D-89}). */
  @Test
  void personalDataDependsOnWhoDuplicates() throws Exception {
    ObjectNode request = sample();
    for (String member : List.of(ANA, BRUNO)) {
      ((ArrayNode) request.at("/bundle/personalData")).addObject().put("memberId", member).putObject("data")
          .putNull("birthDate").put("document", "DOC-" + member).putNull("city").putNull("country").putNull("phone")
          .putNull("email");
    }
    ok(upload(request));
    Person bruno = person("Bruno Prueba");
    Person carla = person("Carla Prueba");
    join(trip, bruno, "editor");
    join(trip, carla, "viewer");
    execute("UPDATE trip_membership SET member_id = ? WHERE trip_id = ? AND user_id = ?", UUID.fromString(BRUNO),
        trip, bruno.id());

    assertThat(documents(ana, "")).containsExactlyInAnyOrder("DOC-" + ANA, "DOC-" + BRUNO);
    assertThat(documents(ana, ",'includePersonalData':false")).isEmpty();
    assertThat(documents(bruno, "")).containsExactly("DOC-" + BRUNO);
    assertThat(documents(carla, "")).isEmpty();
    assertProblem(duplicate(person("Otra cuenta"), UUID.randomUUID(), UUID.randomUUID(), ""), 404, "TRIP_NOT_FOUND");
  }

  /** En la copia, quien duplica sigue siendo el mismo integrante. */
  private List<String> documents(Person person, String more) throws Exception {
    UUID copy = UUID.randomUUID();
    JsonNode created = ok(duplicate(person, UUID.randomUUID(), copy, more));
    assertThat(created.at("/myAccess/role").asString()).isEqualTo("owner");
    String mine = ok(get(person, "/" + trip)).at("/myAccess/memberId").asString("");
    String copied = created.at("/myAccess/memberId").asString("");
    assertThat(copied.isEmpty()).isEqualTo(mine.isEmpty());
    if (!copied.isEmpty()) {
      assertThat(copied).isNotEqualTo(mine).isEqualTo(created.at("/members/1/id").asString());
    }
    var documents = new ArrayList<String>();
    for (JsonNode member : created.get("members")) {
      var sheet = get(person, "/" + copy + "/members/" + member.get("id").asString() + "/personal-data");
      Pattern.compile("DOC-[0-9a-f-]{36}").matcher(sheet.body()).results()
          .forEach(found -> documents.add(found.group()));
    }
    return documents;
  }

  /** Quien duplica está delante de la pantalla: la app espera 20 segundos. */
  @Test
  void manyAttachmentsAreCopiedInTime() throws Exception {
    ok(upload(sample()));
    // 300 fotos del tamaño de una real, con un solo objeto de origen.
    byte[] large = new byte[1_000_000];
    System.arraycopy(PNG, 0, large, 0, PNG.length);
    send(photo, "experience-photo", "image/png", PNG);
    UUID big = uploaded(ana, trip, "experience-photo", "image/png", large);
    execute("INSERT INTO file_object (trip_id, id, purpose, mime_type, size_bytes, object_key, status, sha256, linked,"
        + " verified_at) SELECT trip_id, gen_random_uuid(), purpose, mime_type, size_bytes, object_key || '-' || n,"
        + " status, sha256, true, now() FROM file_object, generate_series(1, " + MANY + ") n WHERE id = ?", big);
    String key = column("SELECT object_key FROM file_object WHERE id = ?", big);
    try (var threads = Executors.newFixedThreadPool(8)) {
      var copies = new ArrayList<Callable<Void>>();
      for (int n = 1; n <= MANY; n++) {
        String to = key + "-" + n;
        copies.add(() -> {
          storage.copy(key, to);
          return null;
        });
      }
      for (var done : threads.invokeAll(copies)) {
        done.get();
      }
    }
    long start = System.nanoTime();
    ok(duplicate(ana, UUID.randomUUID(), UUID.randomUUID(), ""));
    Duration elapsed = Duration.ofNanos(System.nanoTime() - start);
    System.out.println("Duplicar con 301 adjuntos (300 MB): " + elapsed.toMillis() + " ms");
    assertThat(elapsed).isLessThan(Duration.ofSeconds(20));
  }
}
