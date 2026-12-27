package com.serbaros.traveler.bootstrap;

import com.serbaros.traveler.platform.application.TrafficWatch;
import com.serbaros.traveler.platform.presentation.http.BodyLimitFilter;
import com.serbaros.traveler.platform.presentation.http.RequestTraceFilter;
import com.serbaros.traveler.platform.presentation.http.ProblemErrorReportValve;
import com.serbaros.traveler.platform.presentation.http.ProblemWriter;
import jakarta.servlet.DispatcherType;
import java.util.EnumSet;
import java.util.Set;
import org.apache.catalina.core.StandardHost;
import org.springframework.boot.actuate.autoconfigure.web.server.ManagementPortType;
import com.fasterxml.jackson.annotation.JsonFormat;
import java.time.LocalDate;
import tools.jackson.databind.cfg.EnumFeature;
import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.boot.tomcat.servlet.TomcatServletWebServerFactory;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.boot.web.servlet.ServletContextInitializer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.env.Environment;
import tools.jackson.databind.cfg.CoercionAction;
import tools.jackson.databind.cfg.CoercionInputShape;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.type.LogicalType;

/** Transversales HTTP. Orden: seguimiento, límite de cuerpo y, después, Spring Security. */
@Configuration(proxyBeanMethods = false)
class HttpConfiguration {

  /** Con el mismo puerto, el proxy publicaría Actuator. */
  HttpConfiguration(Environment environment) {
    if (ManagementPortType.get(environment) == ManagementPortType.SAME) {
      throw new IllegalStateException("management.server.port debe ser distinto de server.port");
    }
  }

  /**
   * {@code allow-coercion-of-scalars} no lo cubre todo: sin esto, un 7 valdría como nombre, un 0 como la
   * primera moneda y un número o una hora como fecha.
   */
  @Bean
  JsonMapperBuilderCustomizer textsAreOnlyTexts() {
    return json -> {
      json.withCoercionConfig(LogicalType.Textual, texts -> texts
          .setCoercion(CoercionInputShape.Integer, CoercionAction.Fail)
          .setCoercion(CoercionInputShape.Float, CoercionAction.Fail)
          .setCoercion(CoercionInputShape.Boolean, CoercionAction.Fail));
      json.enable(EnumFeature.FAIL_ON_NUMBERS_FOR_ENUMS);
      json.withConfigOverride(LocalDate.class, dates -> dates.setFormat(JsonFormat.Value.forLeniency(false)));
    };
  }

  @Bean
  ProblemWriter problemWriter(JsonMapper json) {
    return new ProblemWriter(json);
  }

  @Bean
  FilterRegistrationBean<RequestTraceFilter> requestTraceFilter(ProblemWriter problems, TrafficWatch traffic) {
    var registration = new FilterRegistrationBean<>(new RequestTraceFilter(problems, traffic));
    registration.setOrder(Ordered.HIGHEST_PRECEDENCE);
    registration.setDispatcherTypes(EnumSet.of(DispatcherType.REQUEST, DispatcherType.ERROR));
    return registration;
  }

  @Bean
  FilterRegistrationBean<BodyLimitFilter> bodyLimitFilter(
      TravelerProperties properties, ProblemWriter problems) {
    var registration = new FilterRegistrationBean<>(new BodyLimitFilter(
        properties.http().maxBody().toBytes(), properties.http().maxImportBody().toBytes(), problems));
    registration.setOrder(Ordered.HIGHEST_PRECEDENCE + 1);
    return registration;
  }

  /** Aunque algún código creara una {@code HttpSession}, no saldría {@code JSESSIONID}. */
  @Bean
  ServletContextInitializer noSessionTracking() {
    return context -> context.setSessionTrackingModes(Set.of());
  }

  @Bean
  WebServerFactoryCustomizer<TomcatServletWebServerFactory> problemErrorReportValve() {
    return factory -> factory.addContextCustomizers(context -> ((StandardHost) context.getParent())
        .setErrorReportValveClass(ProblemErrorReportValve.class.getName()));
  }
}
