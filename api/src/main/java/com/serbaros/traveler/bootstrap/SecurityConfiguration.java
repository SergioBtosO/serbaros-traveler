package com.serbaros.traveler.bootstrap;

import static org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher.pathPattern;

import com.serbaros.traveler.identity.application.AuthenticateSession;
import com.serbaros.traveler.identity.presentation.SessionAuthenticationFilter;
import com.serbaros.traveler.platform.presentation.http.CsrfFilter;
import com.serbaros.traveler.platform.presentation.http.ProblemWriter;
import com.serbaros.traveler.platform.presentation.http.RateLimitFilter;
import com.serbaros.traveler.platform.presentation.http.RequestTrace;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.domain.ProblemCode;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletRequest;
import java.time.InstantSource;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;
import org.springframework.boot.health.actuate.endpoint.HealthEndpoint;
import org.springframework.boot.security.autoconfigure.actuate.web.servlet.EndpointRequest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.security.web.firewall.RequestRejectedHandler;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;

/**
 * Todo exige una sesión, salvo entrar, salir y el aviso de Logto (ADR-026). Orden de los filtros propios,
 * el del contrato (09, §1): origen, sesión y límite de peticiones, que necesita saber qué cuenta es.
 */
@Configuration(proxyBeanMethods = false)
class SecurityConfiguration {

  /** Solo coincide en el puerto de gestión: en el principal, Actuator no existe. */
  @Bean
  @Order(1)
  SecurityFilterChain healthSecurity(HttpSecurity http) {
    stateless(http);
    return http.securityMatcher(EndpointRequest.to(HealthEndpoint.class))
        .authorizeHttpRequests(requests -> requests.anyRequest().permitAll())
        .build();
  }

  @Bean
  @Order(2)
  SecurityFilterChain apiSecurity(HttpSecurity http, ProblemWriter problems, TravelerProperties properties,
      AuthenticateSession sessions, InstantSource clock) {
    RequestMatcher login = pathPattern(HttpMethod.GET, "/api/auth/login");
    RequestMatcher callback = pathPattern(HttpMethod.GET, "/api/auth/callback");
    RequestMatcher logout = pathPattern(HttpMethod.POST, "/api/auth/logout");
    RequestMatcher providerNotice = pathPattern(HttpMethod.POST, "/api/auth/backchannel-logout");
    RequestMatcher open = new OrRequestMatcher(login, callback, logout, providerNotice);
    var loginLimit = properties.loginLimit();
    var invitationLimit = properties.invitationLimit();
    List<RateLimitFilter.Limit> limits = new ArrayList<>();
    for (RequestMatcher route : List.of(login, callback)) {
      limits.add(new RateLimitFilter.Limit(
          route, RateLimitFilter::network, loginLimit.requests(), loginLimit.window()));
    }
    for (String path : List.of("/api/v1/invitations/preview", "/api/v1/invitations/accept")) {
      for (Function<HttpServletRequest, String> client : List.<Function<HttpServletRequest, String>>of(
          RateLimitFilter::network, SecurityConfiguration::account)) {
        limits.add(new RateLimitFilter.Limit(pathPattern(HttpMethod.POST, path), client,
            invitationLimit.requests(), invitationLimit.window()));
      }
    }

    limits.add(new RateLimitFilter.Limit(pathPattern(HttpMethod.POST, "/api/v1/trips/*/uploads"),
        SecurityConfiguration::account, properties.uploadLimit().requests(), properties.uploadLimit().window()));
    limits.add(new RateLimitFilter.Limit(pathPattern(HttpMethod.POST, "/api/v1/trip-imports"),
        SecurityConfiguration::account, properties.importLimit().requests(), properties.importLimit().window()));
    RequestMatcher everything = pathPattern("/api/**");
    limits.add(new RateLimitFilter.Limit(everything, SecurityConfiguration::account,
        properties.accountLimit().requests(), properties.accountLimit().window()));
    limits.add(new RateLimitFilter.Limit(everything, RateLimitFilter::network,
        properties.addressLimit().requests(), properties.addressLimit().window()));

    stateless(http);
    return http
        .addFilterBefore(new CsrfFilter(properties.publicUrl(), providerNotice, problems),
            AnonymousAuthenticationFilter.class)
        .addFilterBefore(new SessionAuthenticationFilter(sessions, open), AnonymousAuthenticationFilter.class)
        .addFilterBefore((request, response, chain) -> {
          var current = (HttpServletRequest) request;
          RequestTrace.account(current, account(current));
          chain.doFilter(request, response);
        }, AnonymousAuthenticationFilter.class)
        .addFilterBefore(new RateLimitFilter(limits, clock, problems), AnonymousAuthenticationFilter.class)
        .authorizeHttpRequests(requests -> requests
            .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
            .requestMatchers(open).permitAll()
            .anyRequest().authenticated())
        .exceptionHandling(errors -> errors
            .authenticationEntryPoint((request, response, exception) ->
                problems.write(request, response, SessionAuthenticationFilter.problem(request)))
            .accessDeniedHandler((request, response, exception) ->
                problems.write(request, response, ProblemCode.PERMISSION_DENIED)))
        .build();
  }

  @Bean
  RequestRejectedHandler requestRejectedHandler(ProblemWriter problems) {
    return (request, response, exception) ->
        problems.write(request, response, ProblemCode.REQUEST_INVALID);
  }

  /** {@code null} sin sesión: esa petición solo cuenta para su IP. */
  private static String account(HttpServletRequest request) {
    var authentication = SecurityContextHolder.getContext().getAuthentication();
    return authentication != null && authentication.getPrincipal() instanceof CurrentUser user
        ? user.userId().toString() : null;
  }

  private static void stateless(HttpSecurity http) {
    http.sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        // El de Spring usa un token en HttpSession. El propio es CsrfFilter (07, §3).
        .csrf(AbstractHttpConfigurer::disable)
        .requestCache(AbstractHttpConfigurer::disable)
        .formLogin(AbstractHttpConfigurer::disable)
        .httpBasic(AbstractHttpConfigurer::disable)
        .logout(AbstractHttpConfigurer::disable)
        // El valor por defecto es más largo; el contrato fija «no-store» y lo pone RequestTraceFilter.
        .headers(headers -> headers.cacheControl(HeadersConfigurer.CacheControlConfig::disable));
  }
}
