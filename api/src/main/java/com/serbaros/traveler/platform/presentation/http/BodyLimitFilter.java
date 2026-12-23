package com.serbaros.traveler.platform.presentation.http;

import com.serbaros.traveler.shared.domain.ProblemCode;
import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;

/**
 * Límite de tamaño del cuerpo (Tomcat solo limita los formularios).
 *
 * <p>Con {@code Content-Length}, responde {@code 413} sin leer. Sin él, cuenta los bytes conforme los
 * lee el controlador, sin guardarlos: por eso una petición sin sesión recibe antes su {@code 401}.
 */
public final class BodyLimitFilter implements Filter {

  public static final String TRIP_IMPORTS = "/api/v1/trip-imports";

  private final long maxBytes;
  private final long maxImportBytes;
  private final ProblemWriter problems;

  public BodyLimitFilter(long maxBytes, long maxImportBytes, ProblemWriter problems) {
    this.maxBytes = maxBytes;
    this.maxImportBytes = maxImportBytes;
    this.problems = problems;
  }

  @Override
  public void doFilter(ServletRequest servletRequest, ServletResponse response, FilterChain chain)
      throws IOException, ServletException {
    HttpServletRequest request = (HttpServletRequest) servletRequest;
    long limit = limit(request);
    long declared = request.getContentLengthLong();
    if (declared > limit) {
      problems.write(request, (HttpServletResponse) response, ProblemCode.PAYLOAD_TOO_LARGE);
    } else if (declared >= 0) {
      chain.doFilter(request, response); // Tomcat no entrega más bytes de los declarados.
    } else {
      chain.doFilter(new LimitedRequest(request, limit), response);
    }
  }

  /** Ruta exacta: una variante codificada o con barra final se queda con el límite pequeño. */
  private long limit(HttpServletRequest request) {
    boolean tripImport =
        request.getMethod().equals("POST") && request.getRequestURI().equals(TRIP_IMPORTS);
    return tripImport ? maxImportBytes : maxBytes;
  }

  private static final class LimitedRequest extends HttpServletRequestWrapper {

    private final long limit;
    private ServletInputStream stream;
    private BufferedReader reader;

    LimitedRequest(HttpServletRequest request, long limit) {
      super(request);
      this.limit = limit;
    }

    @Override
    public ServletInputStream getInputStream() throws IOException {
      if (stream == null) {
        stream = new LimitedStream(super.getInputStream(), limit);
      }
      return stream;
    }

    @Override
    public BufferedReader getReader() throws IOException {
      if (reader == null) {
        String encoding = getCharacterEncoding();
        Charset charset = encoding != null ? Charset.forName(encoding) : StandardCharsets.UTF_8;
        reader = new BufferedReader(new InputStreamReader(getInputStream(), charset));
      }
      return reader;
    }
  }

  private static final class LimitedStream extends ServletInputStream {

    private final ServletInputStream source;
    private long remaining;

    LimitedStream(ServletInputStream source, long limit) {
      this.source = source;
      this.remaining = limit;
    }

    @Override
    public int read() throws IOException {
      int value = source.read();
      if (value >= 0) {
        count(1);
      }
      return value;
    }

    @Override
    public int read(byte[] buffer, int offset, int length) throws IOException {
      int read = source.read(buffer, offset, length);
      if (read > 0) {
        count(read);
      }
      return read;
    }

    private void count(int read) throws PayloadTooLargeException {
      remaining -= read;
      if (remaining < 0) {
        throw new PayloadTooLargeException();
      }
    }

    @Override
    public boolean isFinished() {
      return source.isFinished();
    }

    @Override
    public boolean isReady() {
      return source.isReady();
    }

    @Override
    public void setReadListener(ReadListener listener) {
      source.setReadListener(listener);
    }
  }
}
