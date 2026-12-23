package com.serbaros.traveler.identity.presentation;

import com.serbaros.traveler.identity.application.AuthenticateSession;
import com.serbaros.traveler.identity.domain.AuthSession;
import com.serbaros.traveler.shared.domain.ProblemCode;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

/** Convierte la cookie de sesión en un {@code CurrentUser}. No crea ninguna {@code HttpSession}. */
public final class SessionAuthenticationFilter extends OncePerRequestFilter {

  private static final String REVOKED = SessionAuthenticationFilter.class.getName() + ".revoked";

  private final AuthenticateSession sessions;
  private final RequestMatcher ignored;

  /** @param ignored rutas que no exigen sesión: no dependen de poder consultarla */
  public SessionAuthenticationFilter(AuthenticateSession sessions, RequestMatcher ignored) {
    this.sessions = sessions;
    this.ignored = ignored;
  }

  /** Por qué no hay sesión: el cliente bloquea su copia si caducó y la borra si se revocó. */
  public static ProblemCode problem(HttpServletRequest request) {
    return request.getAttribute(REVOKED) != null ? ProblemCode.SESSION_REVOKED : ProblemCode.SESSION_EXPIRED;
  }

  @Override
  protected boolean shouldNotFilter(HttpServletRequest request) {
    return ignored.matches(request);
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    String token = IdentityCookies.session(request);
    if (token != null) {
      AuthenticateSession.Result result = sessions.authenticate(token);
      if (result.status() == AuthSession.Status.ACTIVE) {
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(
            UsernamePasswordAuthenticationToken.authenticated(result.user(), null, List.of()));
        SecurityContextHolder.setContext(context);
      } else if (result.status() == AuthSession.Status.REVOKED) {
        request.setAttribute(REVOKED, true);
      }
    }
    chain.doFilter(request, response);
  }
}
