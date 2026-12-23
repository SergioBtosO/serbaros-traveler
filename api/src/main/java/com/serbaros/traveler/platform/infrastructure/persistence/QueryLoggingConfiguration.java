package com.serbaros.traveler.platform.infrastructure.persistence;

import org.springframework.boot.jooq.autoconfigure.DefaultConfigurationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Está aquí y no en {@code bootstrap} porque solo este paquete puede usar jOOQ (BR-2). */
@Configuration(proxyBeanMethods = false)
class QueryLoggingConfiguration {

  /** El log de consultas de jOOQ escribe los parámetros, que pueden ser PII (04, §5). */
  @Bean
  DefaultConfigurationCustomizer withoutQueryLogging() {
    return configuration -> configuration.settings().withExecuteLogging(false);
  }
}
