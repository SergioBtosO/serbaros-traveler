package com.serbaros.traveler.finance.domain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Base64;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Identifica el dinero que alguien vio: partidas, pagos, fondo y viaje, por id y versión (01, §4). Si no es la
 * misma al pagar, otra persona ha cambiado algo. Las tasas no entran: no mueven los saldos.
 */
public final class BalanceRevision {

  private BalanceRevision() {}

  public static String of(int tripVersion, Map<UUID, Integer> expenses, List<Payment> payments, int fundVersion) {
    var text = new StringBuilder("trip:" + tripVersion + " fund:" + fundVersion);
    expenses.entrySet().stream().sorted(Map.Entry.comparingByKey())
        .forEach(expense -> text.append(" e:").append(expense.getKey()).append(':').append(expense.getValue()));
    payments.stream().sorted(Comparator.comparing(Payment::id))
        .forEach(payment -> text.append(" p:").append(payment.id()).append(':').append(payment.version()));
    try {
      return Base64.getUrlEncoder().withoutPadding().encodeToString(
          MessageDigest.getInstance("SHA-256").digest(text.toString().getBytes(StandardCharsets.US_ASCII)));
    } catch (NoSuchAlgorithmException impossible) {
      throw new IllegalStateException(impossible);
    }
  }
}
