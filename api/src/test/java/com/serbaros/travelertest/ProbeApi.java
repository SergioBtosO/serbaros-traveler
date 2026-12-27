package com.serbaros.travelertest;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.presentation.PatchField;
import jakarta.servlet.Filter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.jooq.DSLContext;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.core.Ordered;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.web.context.RequestAttributeSecurityContextRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Solo para pruebas: controladores de sonda y una autenticación simulada, porque la real llega en S10.
 * Está fuera de {@code com.serbaros.traveler} para que el escaneo de componentes no la encuentre.
 */
@TestConfiguration(proxyBeanMethods = false)
public class ProbeApi {

  public static final String USER_HEADER = "X-Test-User";

  @Bean
  FilterRegistrationBean<Filter> testAuthentication() {
    var repository = new RequestAttributeSecurityContextRepository();
    Filter filter = (request, response, chain) -> {
      if (((HttpServletRequest) request).getHeader(USER_HEADER) != null) {
        var user = UsernamePasswordAuthenticationToken.authenticated("probe", null, List.of());
        repository.saveContext(new SecurityContextImpl(user),
            (HttpServletRequest) request, (HttpServletResponse) response);
      }
      chain.doFilter(request, response);
    };
    var registration = new FilterRegistrationBean<>(filter);
    registration.setOrder(Ordered.HIGHEST_PRECEDENCE + 2);
    return registration;
  }

  @Bean
  static BeanPostProcessor storageInterceptor() {
    return new TestStorage.Interceptor();
  }

  public record Stop(@JsonProperty(required = true) String city, int nights) {}

  public record Body(@Valid @NotBlank @Size(max = 10) String title, Instant at, List<Stop> stops,
      Map<String, Integer> byKey) {}

  public record Patch(PatchField<String> notes) {}

  /** Al estar anidado en una configuración, Spring lo registra solo. */
  @RestController
  @RequestMapping("/api/v1")
  public static class ProbeController {

    private final TransactionRunner transactions;
    private final DSLContext database;

    ProbeController(TransactionRunner transactions, DSLContext database) {
      this.transactions = transactions;
      this.database = database;
    }

    /** Una consulta que tarda más de lo que se admite. */
    @GetMapping("/slow-query")
    void slowQuery() {
      transactions.inTransaction(() -> database.execute("SELECT pg_sleep(30)"));
    }

    @GetMapping("/transaction")
    String transaction() {
      return transactions.inTransaction(() -> "ok");
    }

    @GetMapping("/probe/{id}")
    Map<String, Object> get(@PathVariable String id) {
      return Map.of("at", Instant.parse("2027-04-10T08:00:00Z"),
          "virtual", Thread.currentThread().isVirtual());
    }

    @PostMapping("/probe")
    Body post(@Valid @RequestBody Body body) {
      return body;
    }

    @PatchMapping("/probe")
    Map<String, String> patch(@RequestBody Patch patch) {
      return Map.of("notes", switch (patch.notes()) {
        case PatchField.Absent<String>() -> "absent";
        case PatchField.Present<String>(var value) -> "present:" + value;
      });
    }

    @PostMapping("/raw")
    Map<String, Long> raw(HttpServletRequest request) throws IOException {
      return Map.of("bytes", request.getInputStream().transferTo(java.io.OutputStream.nullOutputStream()));
    }

    /** Con otro tipo de contenido: el JSON es de la operación real. */
    @PostMapping(path = "/trip-imports", consumes = "application/octet-stream")
    Map<String, Long> tripImport(HttpServletRequest request) throws IOException {
      return raw(request);
    }

    @PostMapping("/form")
    Map<String, Integer> form(@RequestParam String value) {
      return Map.of("length", value.length());
    }

    @GetMapping("/number")
    int number(@RequestParam int value) {
      return value;
    }

    @GetMapping("/fail")
    void fail(@RequestParam String value) {
      throw new IllegalStateException("fallo con " + value, new IllegalArgumentException(value));
    }

    @GetMapping("/half")
    void half(@RequestParam String value, HttpServletResponse response) throws IOException {
      response.getOutputStream().write('x');
      response.flushBuffer();
      throw new IllegalStateException("fallo con " + value);
    }

    @GetMapping("/forbidden")
    void forbidden() {
      throw new AccessDeniedException("no");
    }

    @GetMapping("/send-error")
    void sendError(HttpServletResponse response) throws IOException {
      response.sendError(503, "texto interno");
    }

    @GetMapping("/session")
    String session(HttpServletRequest request) {
      return request.getSession(true).isNew() ? "new" : "old";
    }
  }
}
