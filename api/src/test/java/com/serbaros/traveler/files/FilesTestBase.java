package com.serbaros.traveler.files;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.platform.ApiTestBase;
import com.serbaros.travelertest.TestStorage;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import tools.jackson.databind.JsonNode;

/** Subir archivos como lo hace el navegador: pedir, enviar al almacén y verificar. */
public abstract class FilesTestBase extends ApiTestBase {

  private static final HttpClient BROWSER = 
      HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build();

  @AfterEach
  void storageWorksAgain() {
    TestStorage.reset();
  }

  protected static String upload(UUID file, String purpose, String mimeType, int size) {
    return "{'fileId':'" + file + "','purpose':'" + purpose + "','mimeType':'" + mimeType + "','sizeBytes':" + size
        + "}";
  }

  protected HttpResponse<String> request(Person person, UUID trip, UUID file, String purpose, String mimeType,
      int size) throws Exception {
    return call(person, "POST", "/" + trip + "/uploads", null, upload(file, purpose, mimeType, size));
  }

  protected static int put(JsonNode link, byte[] content) throws Exception {
    return put(link, link.at("/headers/Content-Type").asString(), content);
  }

  protected static int put(JsonNode link, String mimeType, byte[] content) throws Exception {
    return put(URI.create(link.get("url").asString()), mimeType, content);
  }

  protected static int put(URI address, String mimeType, byte[] content) throws Exception {
    return BROWSER.send(HttpRequest.newBuilder(address).header("Content-Type", mimeType)
        .PUT(BodyPublishers.ofByteArray(content)).build(), BodyHandlers.discarding()).statusCode();
  }

  protected static HttpResponse<byte[]> download(JsonNode link) throws Exception {
    return BROWSER.send(HttpRequest.newBuilder(URI.create(link.get("url").asString())).build(),
        BodyHandlers.ofByteArray());
  }

  protected HttpResponse<String> verify(Person person, UUID trip, UUID file) throws Exception {
    return call(person, "POST", "/" + trip + "/files/" + file + "/verify", null, null);
  }

  protected HttpResponse<String> link(Person person, UUID trip, UUID file) throws Exception {
    return get(person, "/" + trip + "/files/" + file + "/download-url");
  }

  /** Un archivo ya verificado, sin enlazar. */
  protected UUID uploaded(Person person, UUID trip, String purpose, String mimeType, byte[] content)
      throws Exception {
    UUID file = UUID.randomUUID();
    assertThat(put(ok(request(person, trip, file, purpose, mimeType, content.length)), content)).isEqualTo(200);
    assertThat(ok(verify(person, trip, file)).get("status").asString()).isEqualTo("ready");
    return file;
  }

  protected static long deletions() throws Exception {
    return count("SELECT count(*) FROM file_deletion");
  }
}
