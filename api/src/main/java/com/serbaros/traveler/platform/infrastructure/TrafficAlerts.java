package com.serbaros.traveler.platform.infrastructure;

import com.serbaros.traveler.platform.application.TrafficWatch;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * Cada pocos minutos dice al vigilante externo si todo va bien (D-183). Si la API se cae, lo que avisa es que
 * deje de decirlo. Fuera solo sale «bien» o «mal»: el motivo se queda en el log.
 */
public class TrafficAlerts {

  private static final Logger LOG = LoggerFactory.getLogger(TrafficAlerts.class);
  private static final Duration TIMEOUT = Duration.ofSeconds(10);

  private final TrafficWatch traffic;
  private final int maxErrors;
  private final String pingUrl;
  private final HttpClient http = HttpClient.newBuilder().connectTimeout(TIMEOUT).build();

  /** @param pingUrl vacía, solo queda en el log */
  public TrafficAlerts(TrafficWatch traffic, int maxErrors, String pingUrl) {
    this.traffic = traffic;
    this.maxErrors = maxErrors;
    this.pingUrl = pingUrl;
  }

  @Scheduled(fixedRateString = "${traveler.alerts.every}", initialDelayString = "${traveler.alerts.every}")
  public void check() {
    var report = traffic.take();
    boolean failing = report.errors() >= maxErrors;
    if (failing) {
      LOG.warn("ALERTA: {} respuestas 5xx", report.errors());
    }
    report.refusals().forEach((account, count) -> LOG.atWarn().addKeyValue("userId", account)
        .log("ALERTA: {} respuestas 403 o 404 a la misma cuenta", count));
    if (!pingUrl.isEmpty()) {
      ping(failing || !report.refusals().isEmpty() ? pingUrl + "/fail" : pingUrl);
    }
  }

  /** La dirección es secreta, porque quien la tenga puede callar la alarma: no va al log. */
  private void ping(String url) {
    try {
      var response = http.send(HttpRequest.newBuilder(URI.create(url)).timeout(TIMEOUT).build(),
          BodyHandlers.discarding());
      if (response.statusCode() != 200) {
        LOG.warn("El vigilante externo responde {}", response.statusCode());
      }
    } catch (IOException failure) {
      LOG.warn("No se ha podido avisar al vigilante externo");
    } catch (InterruptedException stopping) {
      Thread.currentThread().interrupt();
    }
  }
}
