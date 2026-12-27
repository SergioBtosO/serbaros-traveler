package com.serbaros.traveler.files.infrastructure.s3;

import com.serbaros.traveler.files.application.port.FileStorage;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.io.IOException;
import java.net.URI;
import java.time.Duration;
import java.util.OptionalLong;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.checksums.RequestChecksumCalculation;
import software.amazon.awssdk.core.checksums.ResponseChecksumValidation;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

/**
 * Garage, o cualquier almacén compatible con S3. Usa solo la API común y firma sin cabeceras {@code x-amz-*}: el
 * navegador tendría que enviarlas y la regla de CORS no las admite (05, §5).
 */
public class S3FileStorage implements FileStorage, AutoCloseable {

  /**
   * @param endpoint por donde llega la API, normalmente la red interna
   * @param publicUrl por donde llega el navegador: el servidor forma parte de la firma
   */
  public record Settings(URI endpoint, URI publicUrl, String region, String bucket, String accessKey,
      String secretKey) {

    @Override
    public String toString() {
      return "Settings[" + endpoint + "]";
    }
  }

  private static final Logger LOG = LoggerFactory.getLogger(S3FileStorage.class);
  private static final Duration CONNECT = Duration.ofSeconds(3);
  private static final Duration ATTEMPT = Duration.ofSeconds(10);
  private static final Duration CALL = Duration.ofSeconds(15);

  private final String bucket;
  private final S3Client client;
  private final S3Presigner presigner;

  public S3FileStorage(Settings settings) {
    bucket = settings.bucket();
    var credentials = StaticCredentialsProvider.create(
        AwsBasicCredentials.create(settings.accessKey(), settings.secretKey()));
    var region = Region.of(settings.region());
    var pathStyle = S3Configuration.builder().pathStyleAccessEnabled(true).build();
    client = S3Client.builder()
        .endpointOverride(settings.endpoint())
        .region(region)
        .credentialsProvider(credentials)
        .serviceConfiguration(pathStyle)
        .requestChecksumCalculation(RequestChecksumCalculation.WHEN_REQUIRED)
        .responseChecksumValidation(ResponseChecksumValidation.WHEN_REQUIRED)
        .httpClientBuilder(UrlConnectionHttpClient.builder().connectionTimeout(CONNECT).socketTimeout(ATTEMPT))
        .overrideConfiguration(calls -> calls.apiCallAttemptTimeout(ATTEMPT).apiCallTimeout(CALL))
        .build();
    presigner = S3Presigner.builder()
        .endpointOverride(settings.publicUrl())
        .region(region)
        .credentialsProvider(credentials)
        .serviceConfiguration(pathStyle)
        .build();
  }

  @Override
  public URI uploadUrl(String key, String mimeType, int sizeBytes, Duration valid) {
    return URI.create(presigner.presignPutObject(request -> request.signatureDuration(valid)
        .putObjectRequest(object -> object.bucket(bucket).key(key).contentType(mimeType)
            .contentLength((long) sizeBytes)))
        .url().toString());
  }

  @Override
  public URI downloadUrl(String key, String mimeType, boolean attachment, Duration valid) {
    return URI.create(presigner.presignGetObject(request -> request.signatureDuration(valid)
        .getObjectRequest(object -> object.bucket(bucket).key(key).responseContentType(mimeType)
            .responseCacheControl("private, no-store")
            .responseContentDisposition(attachment ? "attachment" : "inline")))
        .url().toString());
  }

  @Override
  public OptionalLong size(String key) {
    return call(() -> {
      try {
        return OptionalLong.of(client.headObject(object -> object.bucket(bucket).key(key)).contentLength());
      } catch (S3Exception failure) {
        if (failure.statusCode() == 404) {
          return OptionalLong.empty();
        }
        throw failure;
      }
    });
  }

  @Override
  public void copy(String from, String to) {
    call(() -> client.copyObject(object ->
        object.sourceBucket(bucket).sourceKey(from).destinationBucket(bucket).destinationKey(to)));
  }

  @Override
  public <T> T read(String key, Reader<T> reader) {
    return call(() -> {
      try (var content = client.getObject(object -> object.bucket(bucket).key(key))) {
        return reader.read(content);
      } catch (IOException interrupted) {
        throw unavailable(interrupted);
      }
    });
  }

  @Override
  public void delete(String key) {
    call(() -> client.deleteObject(object -> object.bucket(bucket).key(key)));
  }

  @Override
  public void close() {
    client.close();
    presigner.close();
  }

  private static <T> T call(Supplier<T> work) {
    try {
      return work.get();
    } catch (SdkException failure) {
      throw unavailable(failure);
    }
  }

  /** Los registros no llevan el mensaje, que puede traer la dirección (04, §5). */
  private static ProblemException unavailable(Exception failure) {
    LOG.warn("El almacén de archivos no responde", failure);
    return new ProblemException(ProblemCode.STORAGE_UNAVAILABLE);
  }
}
