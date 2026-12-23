package com.serbaros.traveler.platform.presentation.http;

import com.serbaros.traveler.shared.domain.ProblemCode;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.http.HttpHeaders;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Toda petición que cambia algo cumple tres condiciones (07, §3). No basta con {@code SameSite}: los
 * demás subdominios de {@code serbaros.com} son el mismo sitio.
 */
public final class CsrfFilter extends OncePerRequestFilter {

  private static final Set<String> SAFE = Set.of("GET", "HEAD", "OPTIONS", "TRACE");
  private static final Pattern CLIENT = Pattern.compile("[a-z]+/[0-9A-Za-z.+-]+");
  private static final int MAX_CLIENT = 40;

  private final String origin;
  private final RequestMatcher signedByProvider;
  private final ProblemWriter problems;

  /** @param signedByProvider el aviso de Logto: vale por su firma y no viene de un navegador */
  public CsrfFilter(String origin, RequestMatcher signedByProvider, ProblemWriter problems) {
    this.origin = origin;
    this.signedByProvider = signedByProvider;
    this.problems = problems;
  }

  @Override
  protected boolean shouldNotFilter(HttpServletRequest request) {
    return SAFE.contains(request.getMethod()) || signedByProvider.matches(request);
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    String site = request.getHeader("Sec-Fetch-Site");
    String client = request.getHeader("X-Traveler-Client");
    if (origin.equals(request.getHeader(HttpHeaders.ORIGIN))
        && (site == null || site.equals("same-origin"))
        && client != null && client.length() <= MAX_CLIENT && CLIENT.matcher(client).matches()) {
      chain.doFilter(request, response);
    } else {
      problems.write(request, response, ProblemCode.CSRF_REJECTED);
    }
  }
}
