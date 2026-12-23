package com.serbaros.travelertest;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.ECDSASigner;
import com.nimbusds.jose.jwk.Curve;
import com.nimbusds.jose.jwk.ECKey;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.gen.ECKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import org.springframework.test.context.DynamicPropertyRegistry;

/**
 * Proveedor OIDC para pruebas. Firma con ES384, como Logto, y exige lo mismo que él en el canje:
 * credenciales del cliente, dirección de vuelta exacta, PKCE y código de un solo uso.
 */
public final class FakeLogto {

  public static final String CLIENT = "traveler-test";
  private static final String SECRET = "only-for-tests";
  private static final ECKey KEY = key();
  private static final ECKey OTHER_KEY = key();

  private record Grant(String idToken, String challenge, String redirectUri) {}

  private final HttpServer server;
  private final Map<String, Grant> grants = new ConcurrentHashMap<>();
  private volatile boolean down;

  public FakeLogto() {
    try {
      server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
    } catch (IOException failure) {
      throw new IllegalStateException(failure);
    }
    server.createContext("/oidc/jwks", exchange -> answer(exchange, 200, new JWKSet(KEY.toPublicJWK()).toString()));
    server.createContext("/oidc/token", this::token);
    server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
    server.start();
  }

  public void register(DynamicPropertyRegistry registry) {
    registry.add("TRAVELER_OIDC_ISSUER", this::issuer);
  }

  public String issuer() {
    return "http://localhost:" + server.getAddress().getPort() + "/oidc";
  }

  public void setDown(boolean down) {
    this.down = down;
  }

  /** La persona se identifica: devuelve el código con el que Logto volvería. {@code null} quita un dato. */
  public String signIn(URI authorizationUrl, String subject, Map<String, Object> changes) {
    Map<String, String> asked = parameters(authorizationUrl.getRawQuery());
    Map<String, Object> claims = new HashMap<>(Map.of("sub", subject, "nonce", asked.get("nonce"),
        "auth_time", Instant.now().getEpochSecond(), "email", subject + "@example.com", "email_verified", true));
    claims.putAll(changes);
    String code = UUID.randomUUID().toString();
    grants.put(code, new Grant(sign(claims, "JWT", false), asked.get("code_challenge"), asked.get("redirect_uri")));
    return code;
  }

  public String logoutToken(Map<String, Object> changes, String type, boolean otherKey) {
    Map<String, Object> claims = new HashMap<>(Map.of(
        "jti", "aviso", "events", Map.of("http://schemas.openid.net/event/backchannel-logout", Map.of())));
    claims.putAll(changes);
    return sign(claims, type, otherKey);
  }

  private String sign(Map<String, Object> claims, String type, boolean otherKey) {
    Instant now = Instant.now();
    var body = new JWTClaimsSet.Builder().issuer(issuer()).audience(CLIENT)
        .issueTime(Date.from(now)).expirationTime(Date.from(now.plusSeconds(600)));
    claims.forEach((name, value) -> body.claim(name, value instanceof Instant at ? Date.from(at) : value));
    try {
      var jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.ES384).keyID(KEY.getKeyID())
          .type(new JOSEObjectType(type)).build(), body.build());
      jwt.sign(new ECDSASigner(otherKey ? OTHER_KEY : KEY));
      return jwt.serialize();
    } catch (JOSEException failure) {
      throw new IllegalStateException(failure);
    }
  }

  private void token(HttpExchange exchange) throws IOException {
    var form = parameters(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
    if (down) {
      answer(exchange, 502, "");
      return;
    }
    String basic = Base64.getEncoder().encodeToString((CLIENT + ":" + SECRET).getBytes(StandardCharsets.UTF_8));
    Grant grant = grants.remove(form.getOrDefault("code", ""));
    if (!("Basic " + basic).equals(exchange.getRequestHeaders().getFirst("Authorization"))) {
      answer(exchange, 401, "{\"error\":\"invalid_client\"}");
    } else if (grant == null || !"authorization_code".equals(form.get("grant_type"))
        || !grant.redirectUri.equals(form.get("redirect_uri"))
        || !grant.challenge.equals(challenge(form.getOrDefault("code_verifier", "")))) {
      answer(exchange, 400, "{\"error\":\"invalid_grant\"}");
    } else {
      answer(exchange, 200, "{\"access_token\":\"a\",\"token_type\":\"Bearer\",\"expires_in\":60,\"id_token\":\""
          + grant.idToken + "\"}");
    }
  }

  private static String challenge(String verifier) {
    try {
      return Base64.getUrlEncoder().withoutPadding().encodeToString(
          MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII)));
    } catch (java.security.NoSuchAlgorithmException impossible) {
      throw new IllegalStateException(impossible);
    }
  }

  private static void answer(HttpExchange exchange, int status, String body) throws IOException {
    byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
    exchange.getResponseHeaders().set("Content-Type", "application/json");
    exchange.sendResponseHeaders(status, bytes.length == 0 ? -1 : bytes.length);
    if (bytes.length > 0) {
      exchange.getResponseBody().write(bytes);
    }
    exchange.close();
  }

  public static Map<String, String> parameters(String query) {
    Map<String, String> values = new HashMap<>();
    for (String pair : query.split("&")) {
      String[] parts = pair.split("=", 2);
      values.put(parts[0], URLDecoder.decode(parts.length > 1 ? parts[1] : "", StandardCharsets.UTF_8));
    }
    return values;
  }

  private static ECKey key() {
    try {
      return new ECKeyGenerator(Curve.P_384).keyID("prueba").generate();
    } catch (JOSEException failure) {
      throw new IllegalStateException(failure);
    }
  }
}
