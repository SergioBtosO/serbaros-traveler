package com.serbaros.traveler.identity.infrastructure.logto;

import com.serbaros.traveler.identity.application.port.IdentityVerifier;
import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.http.converter.FormHttpMessageConverter;
import org.springframework.security.oauth2.client.endpoint.OAuth2AuthorizationCodeGrantRequest;
import org.springframework.security.oauth2.client.endpoint.RestClientAuthorizationCodeTokenResponseClient;
import org.springframework.security.oauth2.client.http.OAuth2ErrorResponseErrorHandler;
import org.springframework.security.oauth2.client.oidc.authentication.OidcIdTokenValidator;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2AuthorizationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationExchange;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationResponse;
import org.springframework.security.oauth2.core.endpoint.PkceParameterNames;
import org.springframework.security.oauth2.core.http.converter.OAuth2AccessTokenResponseHttpMessageConverter;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.JwtTypeValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

/**
 * Cliente OIDC de Logto. El cliente OAuth2 de Spring canjea el código y valida el ID token; el estado
 * del intento es de Traveler (07, §8).
 *
 * <p>Las direcciones salen del emisor y no de su documento de descubrimiento: así la API arranca, y
 * cerrar sesión funciona, aunque Logto no responda.
 */
public class LogtoIdentityVerifier implements IdentityVerifier {

  public static final String CALLBACK_PATH = "/api/auth/callback";

  private static final Logger LOG = LoggerFactory.getLogger(LogtoIdentityVerifier.class);
  private static final String LOGOUT_EVENT = "http://schemas.openid.net/event/backchannel-logout";
  private static final int MAX_EMAIL = 254;
  private static final Duration TIMEOUT = Duration.ofSeconds(5);

  private final ClientRegistration client;
  private final URI logoutUrl;
  private final RestClientAuthorizationCodeTokenResponseClient tokens;
  private final JwtDecoder idTokens;
  private final JwtDecoder logoutTokens;

  /** @param publicUrl la dirección de la app, sin barra final */
  public LogtoIdentityVerifier(String issuer, String clientId, String clientSecret, String publicUrl) {
    client = ClientRegistration.withRegistrationId("logto")
        .clientId(clientId)
        .clientSecret(clientSecret)
        .clientAuthenticationMethod(ClientAuthenticationMethod.CLIENT_SECRET_BASIC)
        .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
        .redirectUri(publicUrl + CALLBACK_PATH)
        .scope("openid", "email")
        .issuerUri(issuer)
        .authorizationUri(issuer + "/auth")
        .tokenUri(issuer + "/token")
        .jwkSetUri(issuer + "/jwks")
        .build();
    logoutUrl = UriComponentsBuilder.fromUriString(issuer + "/session/end")
        .queryParam("client_id", "{client}")
        .queryParam("post_logout_redirect_uri", "{app}")
        .encode().buildAndExpand(clientId, publicUrl + "/").toUri();

    ClientHttpRequestFactory http = httpClient();
    tokens = new RestClientAuthorizationCodeTokenResponseClient();
    tokens.setRestClient(RestClient.builder()
        .requestFactory(http)
        .configureMessageConverters(converters -> converters
            .addCustomConverter(new FormHttpMessageConverter())
            .addCustomConverter(new OAuth2AccessTokenResponseHttpMessageConverter()))
        .defaultStatusHandler(new OAuth2ErrorResponseErrorHandler())
        .build());
    idTokens = decoder(http, new OidcIdTokenValidator(client), JwtTypeValidator.jwt());
    logoutTokens = decoder(http, new JwtTimestampValidator(), logoutType(),
        new JwtClaimValidator<Object>("iss", value -> value != null && issuer.equals(value.toString())),
        new JwtClaimValidator<List<String>>("aud", value -> value != null && value.contains(clientId)),
        new JwtClaimValidator<Instant>("iat", value -> value != null),
        jwt -> jwt.hasClaim("nonce") // Con «nonce» sería un ID token.
            ? OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token")) : OAuth2TokenValidatorResult.success(),
        new JwtClaimValidator<Object>("events",
            value -> value instanceof Map<?, ?> events && events.get(LOGOUT_EVENT) instanceof Map));
  }

  @Override
  public URI authorizationUrl(Authorization authorization) {
    return URI.create(request(authorization.state(), authorization.nonce(), authorization.codeVerifier(),
        authorization.freshLogin()).getAuthorizationRequestUri());
  }

  @Override
  public VerifiedIdentity verify(String code, String nonce, String codeVerifier) {
    // El estado ya se comprobó contra la base de datos: aquí solo une las dos mitades que pide Spring.
    var exchange = new OAuth2AuthorizationExchange(request("-", nonce, codeVerifier, false),
        OAuth2AuthorizationResponse.success(code).redirectUri(client.getRedirectUri()).state("-").build());
    try {
      Object idToken = tokens.getTokenResponse(new OAuth2AuthorizationCodeGrantRequest(client, exchange))
          .getAdditionalParameters().get("id_token");
      if (!(idToken instanceof String token)) {
        throw new BadJwtException("Sin ID token");
      }
      Jwt jwt = idTokens.decode(token);
      if (!nonce.equals(jwt.getClaims().get("nonce"))) {
        throw new BadJwtException("Otro nonce");
      }
      return new VerifiedIdentity(client.getProviderDetails().getIssuerUri(), jwt.getSubject(),
          verifiedEmail(jwt), text(jwt, "sid"), jwt.getClaims().get("auth_time") instanceof Number seconds
              ? Instant.ofEpochSecond(seconds.longValue()) : null);
    } catch (OAuth2AuthorizationException | JwtException failure) {
      throw translate(failure);
    }
  }

  @Override
  public LogoutNotice verifyLogout(String logoutToken) {
    try {
      Jwt jwt = logoutTokens.decode(logoutToken);
      String subject = text(jwt, "sub");
      String session = text(jwt, "sid");
      if (subject == null && session == null) {
        throw new BadJwtException("Sin sub ni sid");
      }
      return new LogoutNotice(client.getProviderDetails().getIssuerUri(), subject, session, jwt.getIssuedAt());
    } catch (JwtException failure) {
      throw translate(failure);
    }
  }

  @Override
  public URI logoutUrl() {
    return logoutUrl;
  }

  private OAuth2AuthorizationRequest request(String state, String nonce, String verifier, boolean freshLogin) {
    return OAuth2AuthorizationRequest.authorizationCode()
        .authorizationUri(client.getProviderDetails().getAuthorizationUri())
        .clientId(client.getClientId())
        .redirectUri(client.getRedirectUri())
        .scopes(client.getScopes())
        .state(state)
        .attributes(attributes -> attributes.put(PkceParameterNames.CODE_VERIFIER, verifier))
        .additionalParameters(parameters -> {
          parameters.put("nonce", nonce);
          parameters.put(PkceParameterNames.CODE_CHALLENGE, Pkce.challenge(verifier));
          parameters.put(PkceParameterNames.CODE_CHALLENGE_METHOD, "S256");
          if (freshLogin) {
            parameters.put("prompt", "login");
            parameters.put("max_age", 0);
          }
        })
        .build();
  }

  /** Solo con {@code true}: un texto «true», falso o ausente deja la cuenta sin correo (07, §2). */
  private static String verifiedEmail(Jwt jwt) {
    String email = text(jwt, "email");
    return Boolean.TRUE.equals(jwt.getClaims().get("email_verified"))
        && email != null && email.codePointCount(0, email.length()) <= MAX_EMAIL ? email : null;
  }

  private static String text(Jwt jwt, String claim) {
    return jwt.getClaims().get(claim) instanceof String value && !value.isBlank() ? value : null;
  }

  /** Distingue «no vale» de «no responde». Solo registra el código de error, que es de una lista fija. */
  private static RuntimeException translate(RuntimeException failure) {
    if (isOutage(failure)) {
      LOG.warn("Logto no responde", failure);
      return new UnavailableException(failure);
    }
    String code = failure instanceof OAuth2AuthorizationException oauth ? oauth.getError().getErrorCode() : "token";
    LOG.warn("Logto o la validación rechazan el acceso: {}", code.matches("[a-z_]{1,40}") ? code : "otro");
    return new RejectedException(failure);
  }

  private static boolean isOutage(Throwable failure) {
    // Un token no válido es BadJwtException. JwtException a secas es no haber podido leer las claves.
    if (failure instanceof JwtException && !(failure instanceof BadJwtException)) {
      return true;
    }
    for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
      if (cause instanceof ResourceAccessException || cause instanceof HttpServerErrorException) {
        return true;
      }
    }
    return failure instanceof OAuth2AuthorizationException oauth
        && Set.of("server_error", "temporarily_unavailable").contains(oauth.getError().getErrorCode());
  }

  private static JwtTypeValidator logoutType() {
    var type = new JwtTypeValidator("logout+jwt", "JWT");
    type.setAllowEmpty(true);
    return type;
  }

  @SafeVarargs
  private JwtDecoder decoder(ClientHttpRequestFactory http, OAuth2TokenValidator<Jwt>... validators) {
    // Logto firma con ES384 y se puede cambiar a RSA. Nunca «none» ni una clave compartida.
    NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(client.getProviderDetails().getJwkSetUri())
        .restOperations(new RestTemplate(http))
        .jwsAlgorithms(allowed -> allowed.addAll(
            Set.of(SignatureAlgorithm.ES256, SignatureAlgorithm.ES384, SignatureAlgorithm.RS256)))
        .validateType(false) // Lo comprueba cada validador: un ID token y un aviso no son del mismo tipo.
        .build();
    decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(validators));
    return decoder;
  }

  private static ClientHttpRequestFactory httpClient() {
    var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(TIMEOUT).build());
    factory.setReadTimeout(TIMEOUT);
    return factory;
  }
}
