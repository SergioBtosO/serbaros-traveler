package com.serbaros.traveler.identity.presentation;

import com.serbaros.traveler.identity.domain.AuthSession;
import com.serbaros.traveler.identity.domain.LoginAttempt;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;

/** Las dos cookies. {@code __Host-} obliga al navegador a exigir {@code Secure} y la ruta raíz. */
final class IdentityCookies {

  private static final String SESSION = "__Host-traveler_session";
  private static final String LOGIN = "__Host-traveler_login";

  private IdentityCookies() {}

  static String session(HttpServletRequest request) {
    return read(request, SESSION);
  }

  static String login(HttpServletRequest request) {
    return read(request, LOGIN);
  }

  static void setSession(HttpServletResponse response, String token) {
    write(response, SESSION, token, "Strict", AuthSession.MAX_AGE);
  }

  static void clearSession(HttpServletResponse response) {
    write(response, SESSION, "", "Strict", Duration.ZERO);
  }

  /** {@code Lax}: la vuelta llega desde otro sitio, y con {@code Strict} no se enviaría. */
  static void setLogin(HttpServletResponse response, String token) {
    write(response, LOGIN, token, "Lax", LoginAttempt.LIFETIME);
  }

  static void clearLogin(HttpServletResponse response) {
    write(response, LOGIN, "", "Lax", Duration.ZERO);
  }

  private static String read(HttpServletRequest request, String name) {
    if (request.getCookies() != null) {
      for (Cookie cookie : request.getCookies()) {
        if (cookie.getName().equals(name)) {
          return cookie.getValue();
        }
      }
    }
    return null;
  }

  private static void write(HttpServletResponse response, String name, String value, String sameSite,
      Duration maxAge) {
    response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(name, value)
        .secure(true).httpOnly(true).sameSite(sameSite).path("/").maxAge(maxAge).build().toString());
  }
}
