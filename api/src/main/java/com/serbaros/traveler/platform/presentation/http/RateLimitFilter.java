package com.serbaros.traveler.platform.presentation.http;

import com.serbaros.traveler.shared.domain.ProblemCode;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.time.Duration;
import java.time.Instant;
import java.time.InstantSource;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import org.springframework.http.HttpHeaders;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Límites de peticiones, de una ruta o de todas, por IP o por cuenta. Vive en memoria: hay un solo proceso, y
 * reiniciarlo solo pone los contadores a cero. La IP no se registra ni se guarda.
 */
public final class RateLimitFilter extends OncePerRequestFilter {

  /** Tope de memoria. Al llenarse, los clientes nuevos comparten un contador. */
  private static final int MAX_CLIENTS = 10_000;

  /** @param client a quién se le cuenta; {@code null} si a esta petición no le toca */
  public record Limit(RequestMatcher route, Function<HttpServletRequest, String> client, int maxRequests,
      Duration window) {}

  private record Client(int limit, String id) {}

  private static final class Window {
    final Instant end;
    int requests;

    Window(Instant end) {
      this.end = end;
    }
  }

  private final List<Limit> limits;
  private final InstantSource clock;
  private final ProblemWriter problems;
  private final Map<Client, Window> clients = new HashMap<>();

  public RateLimitFilter(List<Limit> limits, InstantSource clock, ProblemWriter problems) {
    this.limits = limits;
    this.clock = clock;
    this.problems = problems;
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    for (int limit = 0; limit < limits.size(); limit++) {
      if (limits.get(limit).route().matches(request)) {
        String client = limits.get(limit).client().apply(request);
        long wait = client == null ? 0 : secondsToWait(limit, client);
        if (wait > 0) {
          response.setHeader(HttpHeaders.RETRY_AFTER, Long.toString(wait));
          problems.write(request, response, ProblemCode.RATE_LIMITED);
          return;
        }
      }
    }
    chain.doFilter(request, response);
  }

  /** 0 si la petición puede pasar. */
  synchronized long secondsToWait(int limit, String id) {
    Instant now = clock.instant();
    Client client = new Client(limit, id);
    Window current = clients.get(client);
    if (current == null || !now.isBefore(current.end)) {
      if (clients.size() >= MAX_CLIENTS) {
        clients.values().removeIf(other -> !now.isBefore(other.end));
      }
      if (clients.size() >= MAX_CLIENTS) {
        client = new Client(limit, "");
        current = clients.get(client);
      }
      if (current == null || !now.isBefore(current.end)) {
        current = new Window(now.plus(limits.get(limit).window()));
        clients.put(client, current);
      }
    }
    if (current.requests >= limits.get(limit).maxRequests()) {
      return Math.max(1, Duration.between(now, current.end).plusMillis(999).toSeconds());
    }
    current.requests++;
    return 0;
  }

  /** En IPv6, una conexión doméstica recibe un {@code /64} entero: se cuenta la red, no la dirección. */
  public static String network(HttpServletRequest request) {
    return network(request.getRemoteAddr());
  }

  static String network(String address) {
    if (!address.contains(":")) {
      return address;
    }
    try {
      return InetAddress.getByName(address) instanceof Inet6Address ipv6
          ? HexFormat.of().formatHex(ipv6.getAddress(), 0, 8) : address;
    } catch (UnknownHostException impossible) {
      return address; // Una dirección con «:» nunca consulta el DNS.
    }
  }
}
