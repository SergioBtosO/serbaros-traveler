package com.serbaros.traveler.identity.presentation;

import com.serbaros.traveler.identity.application.CloseSessions;
import com.serbaros.traveler.identity.application.CompleteLogin;
import com.serbaros.traveler.identity.application.CompleteLogin.Failure;
import com.serbaros.traveler.identity.application.StartLogin;
import com.serbaros.traveler.identity.domain.ReturnTo;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.net.URI;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Entrar y salir. Las rutas no llevan versión: la de vuelta está registrada en Logto (`D-102`). */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

  private static final Logger LOG = LoggerFactory.getLogger(AuthController.class);
  private static final int MAX_CODE = 2_000;
  private static final int MAX_LOGOUT_TOKEN = 8_192;

  public record LogoutResponse(URI logoutUrl) {}

  private final StartLogin startLogin;
  private final CompleteLogin completeLogin;
  private final CloseSessions closeSessions;

  public AuthController(StartLogin startLogin, CompleteLogin completeLogin, CloseSessions closeSessions) {
    this.startLogin = startLogin;
    this.completeLogin = completeLogin;
    this.closeSessions = closeSessions;
  }

  /** Es una navegación: si algo falla vuelve a la app, nunca enseña un JSON. */
  @GetMapping("/login")
  public ResponseEntity<Void> login(@RequestParam(defaultValue = "login") String purpose,
      @RequestParam(required = false) String returnTo, HttpServletRequest request,
      HttpServletResponse response) {
    String page = ReturnTo.orDefault(returnTo);
    try {
      Optional<StartLogin.Started> started = switch (purpose) {
        case "login" -> Optional.of(startLogin.login(page));
        case "reauth" -> startLogin.reauthenticate(IdentityCookies.session(request), page);
        default -> throw new IllegalArgumentException("purpose");
      };
      if (started.isEmpty()) {
        return failed(page, ProblemCode.SESSION_EXPIRED.name());
      }
      IdentityCookies.setLogin(response, started.get().browserToken());
      return redirect(started.get().providerUrl());
    } catch (IllegalArgumentException unknownPurpose) {
      return failed(page, Failure.LOGIN_FAILED.name());
    } catch (RuntimeException failure) {
      LOG.error("No se pudo iniciar el acceso", failure);
      return failed(page, Failure.LOGIN_FAILED.name());
    }
  }

  @GetMapping("/callback")
  public ResponseEntity<Void> callback(@RequestParam(required = false) String state,
      @RequestParam(required = false) String code, HttpServletRequest request, HttpServletResponse response) {
    IdentityCookies.clearLogin(response);
    boolean usable = code != null && !code.isBlank() && code.length() <= MAX_CODE;
    try {
      return switch (completeLogin.complete(state, IdentityCookies.login(request), usable ? code : null)) {
        case CompleteLogin.Result.SignedIn done -> {
          IdentityCookies.setSession(response, done.sessionToken());
          yield redirect(URI.create(done.returnTo()));
        }
        case CompleteLogin.Result.Failed failed -> failed(failed.returnTo(), failed.failure().name());
      };
    } catch (RuntimeException failure) {
      LOG.error("No se pudo terminar el acceso", failure);
      return failed(ReturnTo.MY_TRIPS, Failure.LOGIN_FAILED.name());
    }
  }

  @PostMapping("/logout")
  public LogoutResponse logout(HttpServletRequest request, HttpServletResponse response) {
    URI logoutUrl = closeSessions.signOut(IdentityCookies.session(request));
    IdentityCookies.clearSession(response);
    return new LogoutResponse(logoutUrl);
  }

  @PostMapping("/logout-all")
  public LogoutResponse logoutAll(@AuthenticationPrincipal CurrentUser user, HttpServletResponse response) {
    URI logoutUrl = closeSessions.signOutEverywhere(user.userId());
    IdentityCookies.clearSession(response);
    return new LogoutResponse(logoutUrl);
  }

  /** Lo llama Logto. Vale por su firma, así que no lleva cookie ni cabecera CSRF. */
  @PostMapping(path = "/backchannel-logout", consumes = MediaType.APPLICATION_FORM_URLENCODED_VALUE)
  public ResponseEntity<Void> backchannelLogout(@RequestParam("logout_token") String logoutToken) {
    if (logoutToken.length() > MAX_LOGOUT_TOKEN) {
      throw new ProblemException(ProblemCode.LOGOUT_TOKEN_INVALID);
    }
    closeSessions.closedByProvider(logoutToken);
    return ResponseEntity.ok().build();
  }

  private static ResponseEntity<Void> failed(String returnTo, String error) {
    return redirect(URI.create(returnTo + "?authError=" + error));
  }

  private static ResponseEntity<Void> redirect(URI location) {
    return ResponseEntity.status(HttpStatus.FOUND).location(location).build();
  }
}
