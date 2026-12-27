package com.serbaros.traveler.platform.application;

import java.util.HashMap;
import java.util.Map;
import java.util.TreeMap;

/**
 * Cuenta las respuestas que pueden ser un incidente (06, §7): fallos del servidor y, por cuenta, las que
 * deniegan o no encuentran algo. Vive en memoria, como los límites de peticiones.
 */
public final class TrafficWatch {

  /** Tope de memoria. Con tantas cuentas a la vez, las demás no se cuentan. */
  private static final int MAX_ACCOUNTS = 10_000;

  /** @param refusals solo las cuentas que llegan al límite */
  public record Report(int errors, Map<String, Integer> refusals) {}

  private final int maxRefusals;
  private int errors;
  private Map<String, Integer> refusals = new HashMap<>();

  public TrafficWatch(int maxRefusals) {
    this.maxRefusals = maxRefusals;
  }

  public static boolean isRefusal(int status) {
    return status == 403 || status == 404;
  }

  /** @param account {@code null} si la petición no tenía sesión */
  public synchronized void answered(int status, String account) {
    if (status >= 500) {
      errors++;
    } else if (account != null && isRefusal(status)
        && (refusals.size() < MAX_ACCOUNTS || refusals.containsKey(account))) {
      refusals.merge(account, 1, Integer::sum);
    }
  }

  /** Lo ocurrido desde la última vez; vuelve a empezar de cero. */
  public synchronized Report take() {
    Map<String, Integer> many = new TreeMap<>(refusals);
    many.values().removeIf(count -> count < maxRefusals);
    var report = new Report(errors, many);
    errors = 0;
    refusals = new HashMap<>();
    return report;
  }
}
