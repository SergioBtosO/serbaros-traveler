package com.serbaros.traveler.bootstrap;

import com.serbaros.traveler.platform.infrastructure.persistence.JooqIdempotencyKeys;
import com.serbaros.traveler.platform.infrastructure.persistence.JooqRemovalLog;
import com.serbaros.traveler.platform.infrastructure.persistence.SpringTransactionRunner;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import java.util.List;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.Environment;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.util.Assert;
import org.springframework.util.StringUtils;

/** Los repositorios van en {@code @Import}: véase {@link IdentityConfiguration}. */
@Configuration(proxyBeanMethods = false)
@Import({JooqIdempotencyKeys.class, JooqRemovalLog.class})
class PersistenceConfiguration {

  /**
   * Se comprueba antes de crear nada: si falta la variable, Spring Boot no falla, sino que usa como
   * contraseña el texto «${TRAVELER_DB_PASSWORD}».
   */
  @Bean
  static BeanFactoryPostProcessor requiredSettings(Environment environment) {
    return factory -> {
      for (String name : List.of("TRAVELER_DB_URL", "TRAVELER_DB_PASSWORD", "TRAVELER_PUBLIC_URL",
          "TRAVELER_OIDC_ISSUER", "TRAVELER_OIDC_CLIENT_ID", "TRAVELER_OIDC_CLIENT_SECRET")) {
        Assert.state(StringUtils.hasText(environment.getProperty(name)), () -> "Falta " + name);
      }
    };
  }

  @Bean
  TransactionRunner transactionRunner(PlatformTransactionManager transactions) {
    return new SpringTransactionRunner(transactions);
  }
}
