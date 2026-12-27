package com.serbaros.traveler.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import com.serbaros.traveler.platform.application.TrafficWatch;
import com.serbaros.traveler.platform.infrastructure.TrafficAlerts;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

/** 06, §7. El vigilante externo es un servidor local que apunta lo que recibe. */
@ExtendWith(OutputCaptureExtension.class)
class TrafficAlertsTest extends ApiTestBase {

  @Autowired TrafficWatch traffic;

  private final List<String> pings = new CopyOnWriteArrayList<>();
  private HttpServer watcher;

  @BeforeEach
  void start() throws Exception {
    watcher = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    watcher.createContext("/", exchange -> {
      pings.add(exchange.getRequestURI().toString());
      exchange.sendResponseHeaders(200, -1);
      exchange.close();
    });
    watcher.start();
    traffic.take(); // Lo que hayan dejado otras pruebas en el mismo contexto.
  }

  @AfterEach
  void stop() {
    watcher.stop(0);
  }

  private TrafficAlerts alerts(TrafficWatch watched) {
    return new TrafficAlerts(watched, 3, "http://127.0.0.1:" + watcher.getAddress().getPort() + "/id-secreto");
  }

  @Test
  void warnsOnlyFromTheLimitAndForgetsAfterwards() {
    var watched = new TrafficWatch(3);
    var alerts = alerts(watched);
    for (int time = 0; time < 2; time++) {
      watched.answered(500, null);
      watched.answered(404, "ana");
      watched.answered(403, "luis"); // Dos cuentas no se suman.
      watched.answered(404, null);
      watched.answered(409, "ana");
    }
    alerts.check();
    for (int time = 0; time < 3; time++) {
      watched.answered(503, "ana");
    }
    alerts.check();
    watched.answered(404, "ana");
    watched.answered(404, "ana");
    watched.answered(403, "ana");
    alerts.check();
    alerts.check();
    assertThat(pings).containsExactly("/id-secreto", "/id-secreto/fail", "/id-secreto/fail", "/id-secreto");
  }

  @Test
  void aWatcherThatIsDownBreaksNothing(CapturedOutput output) {
    var alerts = alerts(new TrafficWatch(3));
    watcher.stop(0);
    alerts.check();
    assertThat(output.getAll()).contains("No se ha podido avisar").doesNotContain("id-secreto");
  }

  @Test
  void someoneLookingForTripsIsNoticed(CapturedOutput output) throws Exception {
    Person ana = person("Ana Prueba");
    Person luis = person("Luis Prueba");
    for (int time = 0; time < 51; time++) {
      assertProblem(get(ana, "/" + UUID.randomUUID()), 404, "TRIP_NOT_FOUND");
    }
    get(luis, "/" + UUID.randomUUID());
    // Se cuenta justo después de escribir la línea, y la respuesta ya ha salido.
    await().atMost(Duration.ofSeconds(5)).until(() -> output.getAll().contains(luis.id().toString()));
    alerts(traffic).check();
    assertThat(pings).containsExactly("/id-secreto/fail");
    assertThat(output.getAll().lines().filter(line -> line.contains("ALERTA"))).singleElement().asString()
        .contains("respuestas 403 o 404", "\"userId\":\"" + ana.id() + "\"").doesNotContain(luis.id().toString());
  }

  @Test
  void serverErrorsAreCounted() throws Exception {
    send(signedIn("/api/v1/fail?value=1"));
    await().atMost(Duration.ofSeconds(5)).until(() -> traffic.take().errors() == 1);
  }
}
