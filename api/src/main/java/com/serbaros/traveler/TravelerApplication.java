package com.serbaros.traveler;

import com.serbaros.traveler.bootstrap.MigrationApplication;
import java.util.Arrays;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;

// Sin el usuario por defecto de Spring Security, que escribe su contraseña en el log.
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
@ConfigurationPropertiesScan
public class TravelerApplication {

  public static void main(String[] args) {
    if (args.length > 0 && args[0].equals(MigrationApplication.COMMAND)) {
      MigrationApplication.run(Arrays.copyOfRange(args, 1, args.length));
      return;
    }
    SpringApplication.run(TravelerApplication.class, args);
  }
}
