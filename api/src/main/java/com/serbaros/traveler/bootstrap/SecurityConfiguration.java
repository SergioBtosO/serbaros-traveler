package com.serbaros.traveler.bootstrap;

import com.serbaros.traveler.platform.presentation.http.ProblemWriter;
import com.serbaros.traveler.shared.domain.ProblemCode;
import jakarta.servlet.DispatcherType;
import org.springframework.boot.health.actuate.endpoint.HealthEndpoint;
import org.springframework.boot.security.autoconfigure.actuate.web.servlet.EndpointRequest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.firewall.RequestRejectedHandler;

/**
 * Base de seguridad: todo exige autenticación y todavía no hay forma de autenticarse. S10 añade el
 * filtro que convierte la cookie en un {@code userId} (ADR-026).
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
  SecurityFilterChain apiSecurity(HttpSecurity http, ProblemWriter problems) {
    stateless(http);
    return http
        .authorizeHttpRequests(requests -> requests
            .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
            .anyRequest().authenticated())
        .exceptionHandling(errors -> errors
            .authenticationEntryPoint((request, response, exception) ->
                problems.write(request, response, ProblemCode.SESSION_EXPIRED))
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
        // S10 pone el CSRF propio (07, §3) a la vez que la cookie de sesión. Antes no hay qué proteger.
        .csrf(AbstractHttpConfigurer::disable)
        .requestCache(AbstractHttpConfigurer::disable)
        .formLogin(AbstractHttpConfigurer::disable)
        .httpBasic(AbstractHttpConfigurer::disable)
        .logout(AbstractHttpConfigurer::disable)
        // El valor por defecto es más largo; el contrato fija «no-store» y lo pone RequestTraceFilter.
        .headers(headers -> headers.cacheControl(HeadersConfigurer.CacheControlConfig::disable));
  }
}
