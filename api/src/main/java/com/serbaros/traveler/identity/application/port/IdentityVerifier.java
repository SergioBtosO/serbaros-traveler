package com.serbaros.traveler.identity.application.port;

import java.net.URI;
import java.time.Instant;

/**
 * Puerto hacia el proveedor de identidad (ADR-026). Hace llamadas de red: nunca se usa con una
 * transacción abierta.
 */
public interface IdentityVerifier {

  /** @param freshLogin pide que la persona se identifique aunque el proveedor ya la conozca */
  record Authorization(String state, String nonce, String codeVerifier, boolean freshLogin) {}

  /**
   * @param email {@code null} si el proveedor no lo da por verificado
   * @param sessionId la sesión del proveedor; {@code null} si no la indica
   * @param authTime cuándo se identificó la persona; {@code null} si no lo indica
   */
  record VerifiedIdentity(String issuer, String subject, String email, String sessionId, Instant authTime) {}

  /** Aviso de cierre. Lleva {@code subject}, {@code sessionId} o los dos. */
  record LogoutNotice(String issuer, String subject, String sessionId, Instant issuedAt) {}

  URI authorizationUrl(Authorization authorization);

  /** Canjea el código y valida el ID token. Los tokens no salen del adaptador. */
  VerifiedIdentity verify(String code, String nonce, String codeVerifier);

  LogoutNotice verifyLogout(String logoutToken);

  /** Donde el navegador cierra la sesión del proveedor. Solo depende de la configuración. */
  URI logoutUrl();

  /** El código o el token no valen. */
  final class RejectedException extends RuntimeException {
    public RejectedException(Throwable cause) {
      super("El proveedor o la validación rechazan la identidad", cause);
    }
  }

  /** El proveedor no responde: se puede volver a intentar. */
  final class UnavailableException extends RuntimeException {
    public UnavailableException(Throwable cause) {
      super("El proveedor de identidad no responde", cause);
    }
  }
}
