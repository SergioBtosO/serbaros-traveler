package com.serbaros.traveler;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;

// Sin el usuario por defecto de Spring Security, que escribe su contraseña en el log.
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
@ConfigurationPropertiesScan
public class TravelerApplication {

  public static void main(String[] args) {
    SpringApplication.run(TravelerApplication.class, args);
  }
}
