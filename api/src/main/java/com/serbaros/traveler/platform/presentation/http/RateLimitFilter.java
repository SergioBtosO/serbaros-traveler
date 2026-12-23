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
import org.springframework.http.HttpHeaders;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Límite por IP para rutas que no exigen sesión. Vive en memoria: hay un solo proceso, y reiniciarlo
 * solo pone los contadores a cero. La IP no se registra ni se guarda.
 */
public final class RateLimitFilter extends OncePerRequestFilter {

  /** Tope de memoria. Al llenarse, las IP nuevas comparten un contador. */
  private static final int MAX_CLIENTS = 10_000;

  private record Client(int route, String address) {}

  private static final class Window {
    final Instant end;
    int requests;

    Window(Instant end) {
      this.end = end;
    }
  }

  private final List<RequestMatcher> routes;
  private final int maxRequests;
  private final Duration window;
  private final InstantSource clock;
  private final ProblemWriter problems;
  private final Map<Client, Window> clients = new HashMap<>();

  public RateLimitFilter(List<RequestMatcher> routes, int maxRequests, Duration window, InstantSource clock,
      ProblemWriter problems) {
    this.routes = routes;
    this.maxRequests = maxRequests;
    this.window = window;
    this.clock = clock;
    this.problems = problems;
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    for (int route = 0; route < routes.size(); route++) {
      if (routes.get(route).matches(request)) {
        long wait = secondsToWait(route, network(request.getRemoteAddr()));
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
  synchronized long secondsToWait(int route, String address) {
    Instant now = clock.instant();
    Client client = new Client(route, address);
    Window current = clients.get(client);
    if (current == null || !now.isBefore(current.end)) {
      if (clients.size() >= MAX_CLIENTS) {
        clients.values().removeIf(other -> !now.isBefore(other.end));
      }
      if (clients.size() >= MAX_CLIENTS) {
        client = new Client(route, "");
        current = clients.get(client);
      }
      if (current == null || !now.isBefore(current.end)) {
        current = new Window(now.plus(window));
        clients.put(client, current);
      }
    }
    if (current.requests >= maxRequests) {
      return Math.max(1, Duration.between(now, current.end).plusMillis(999).toSeconds());
    }
    current.requests++;
    return 0;
  }

  /** En IPv6, una conexión doméstica recibe un {@code /64} entero: se cuenta la red, no la dirección. */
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
