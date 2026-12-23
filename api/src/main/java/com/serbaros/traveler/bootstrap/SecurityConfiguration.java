package com.serbaros.traveler.bootstrap;

import static org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher.pathPattern;

import com.serbaros.traveler.identity.application.AuthenticateSession;
import com.serbaros.traveler.identity.presentation.SessionAuthenticationFilter;
import com.serbaros.traveler.platform.presentation.http.CsrfFilter;
import com.serbaros.traveler.platform.presentation.http.ProblemWriter;
import com.serbaros.traveler.platform.presentation.http.RateLimitFilter;
import com.serbaros.traveler.shared.domain.ProblemCode;
import jakarta.servlet.DispatcherType;
import java.time.InstantSource;
import java.util.List;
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
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.security.web.firewall.RequestRejectedHandler;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;

/**
 * Todo exige una sesión, salvo entrar, salir y el aviso de Logto (ADR-026). Orden de los filtros propios,
 * el del contrato (09, §1): límite de peticiones, origen y sesión.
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
    var limit = properties.loginLimit();

    stateless(http);
    return http
        .addFilterBefore(new RateLimitFilter(List.of(login, callback), limit.requests(), limit.window(),
            clock, problems), AnonymousAuthenticationFilter.class)
        .addFilterBefore(new CsrfFilter(properties.publicUrl(), providerNotice, problems),
            AnonymousAuthenticationFilter.class)
        .addFilterBefore(new SessionAuthenticationFilter(sessions, open), AnonymousAuthenticationFilter.class)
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
