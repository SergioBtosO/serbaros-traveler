package com.serbaros.traveler.tripimport.presentation;

import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.tripimport.presentation.ImportRequests.ImportTripRequest;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Type;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.Base64;
import java.util.regex.Pattern;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpInputMessage;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.RequestBodyAdviceAdapter;

/**
 * Comprueba {@code Content-Digest} (RFC 9530) con los bytes recibidos, antes de leer el JSON. Lo que llega al
 * controlador ya tiene esa huella.
 */
@RestControllerAdvice(assignableTypes = TripImportController.class)
class ContentDigest extends RequestBodyAdviceAdapter {

  static final String HEADER = "Content-Digest";

  private static final Pattern FORMAT = Pattern.compile("sha-256=:([A-Za-z0-9+/]{43}=):");

  /** El SHA-256, en base64. */
  static String required(String header) {
    var digest = FORMAT.matcher(header == null ? "" : header);
    if (!digest.matches()) {
      throw new ProblemException(ProblemCode.REQUEST_INVALID);
    }
    return digest.group(1);
  }

  @Override
  public boolean supports(MethodParameter parameter, Type type, Class<? extends HttpMessageConverter<?>> converter) {
    return type == ImportTripRequest.class;
  }

  @Override
  public HttpInputMessage beforeBodyRead(HttpInputMessage message, MethodParameter parameter, Type type,
      Class<? extends HttpMessageConverter<?>> converter) throws IOException {
    byte[] expected = Base64.getDecoder().decode(required(message.getHeaders().getFirst(HEADER)));
    byte[] body = message.getBody().readAllBytes();
    if (!Arrays.equals(sha256(body), expected)) {
      throw new ProblemException(ProblemCode.CONTENT_DIGEST_MISMATCH);
    }
    return new HttpInputMessage() {
      @Override
      public InputStream getBody() {
        return new ByteArrayInputStream(body);
      }

      @Override
      public HttpHeaders getHeaders() {
        return message.getHeaders();
      }
    };
  }

  private static byte[] sha256(byte[] body) {
    try {
      return MessageDigest.getInstance("SHA-256").digest(body);
    } catch (NoSuchAlgorithmException impossible) {
      throw new IllegalStateException(impossible); // Toda JVM lo incluye.
    }
  }
}
