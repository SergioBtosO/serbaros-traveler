package com.serbaros.travelertest;

import com.serbaros.traveler.files.application.port.FileStorage;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.OptionalLong;
import java.util.function.BiConsumer;
import java.util.regex.Pattern;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

/** Un Garage real para todas las pruebas, con la imagen y la configuración de {@code docker-compose.yml}. */
public final class TestStorage {

  private static final String ACCESS_KEY = "GK" + "0".repeat(32);
  private static final String SECRET_KEY = "0".repeat(64);
  private static final int PORT = 3900;
  private static final BiConsumer<String, String> NOTHING = (operation, key) -> {};
  private static final GenericContainer<?> GARAGE = start();

  private static volatile BiConsumer<String, String> before = NOTHING;

  private TestStorage() {}

  public static void register(DynamicPropertyRegistry registry) {
    registry.add("TRAVELER_S3_ENDPOINT", TestStorage::url);
    registry.add("TRAVELER_S3_PUBLIC_URL", TestStorage::url);
    registry.add("TRAVELER_S3_ACCESS_KEY", () -> ACCESS_KEY);
    registry.add("TRAVELER_S3_SECRET_KEY", () -> SECRET_KEY);
  }

  public static String url() {
    return "http://" + GARAGE.getHost() + ":" + GARAGE.getMappedPort(PORT);
  }

  /** Se llama antes de hablar con el almacén, con la operación y la clave de origen. */
  public static void beforeEach(BiConsumer<String, String> hook) {
    before = hook;
  }

  public static void reset() {
    before = NOTHING;
  }

  public static ProblemException down() {
    return new ProblemException(ProblemCode.STORAGE_UNAVAILABLE);
  }

  /** Para que una prueba pueda cortar el almacén a mitad de una operación. */
  static final class Interceptor implements BeanPostProcessor {

    @Override
    public Object postProcessAfterInitialization(Object bean, String name) {
      return bean instanceof FileStorage real ? new Intercepted(real) : bean;
    }
  }

  private record Intercepted(FileStorage real) implements FileStorage {

    @Override
    public URI uploadUrl(String key, String mimeType, int sizeBytes, Duration valid) {
      return real.uploadUrl(key, mimeType, sizeBytes, valid);
    }

    @Override
    public URI downloadUrl(String key, String mimeType, boolean attachment, Duration valid) {
      return real.downloadUrl(key, mimeType, attachment, valid);
    }

    @Override
    public OptionalLong size(String key) {
      before.accept("size", key);
      return real.size(key);
    }

    @Override
    public void copy(String from, String to) {
      before.accept("copy", from);
      real.copy(from, to);
    }

    @Override
    public <T> T read(String key, Reader<T> reader) {
      before.accept("read", key);
      return real.read(key, reader);
    }

    @Override
    public void delete(String key) {
      before.accept("delete", key);
      real.delete(key);
    }
  }

  private static GenericContainer<?> start() {
    try {
      var image = Pattern.compile("image: (dxflrs/garage:\\S+)").matcher(Files.readString(Path.of("docker-compose.yml")));
      if (!image.find()) {
        throw new IllegalStateException("docker-compose.yml no tiene la imagen de Garage");
      }
      var garage = new GenericContainer<>(DockerImageName.parse(image.group(1)))
          .withCommand("/garage", "server", "--single-node", "--default-bucket")
          .withEnv("GARAGE_RPC_SECRET", SECRET_KEY)
          .withEnv("GARAGE_DEFAULT_ACCESS_KEY", ACCESS_KEY)
          .withEnv("GARAGE_DEFAULT_SECRET_KEY", SECRET_KEY)
          .withEnv("GARAGE_DEFAULT_BUCKET", "traveler")
          .withCopyFileToContainer(MountableFile.forHostPath("files/garage.toml"), "/etc/garage.toml")
          .withExposedPorts(PORT)
          .waitingFor(Wait.forHttp("/").forPort(PORT).forStatusCode(403));
      garage.start();
      return garage;
    } catch (IOException failure) {
      throw new UncheckedIOException(failure);
    }
  }
}
