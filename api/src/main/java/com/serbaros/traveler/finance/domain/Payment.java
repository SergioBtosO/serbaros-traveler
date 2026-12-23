package com.serbaros.traveler.finance.domain;

import com.serbaros.traveler.shared.domain.AppliedRate;
import com.serbaros.traveler.shared.domain.Money;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Locale;
import java.util.UUID;

/**
 * Un pago entre dos integrantes. No se edita: se borra y se registra otro.
 *
 * @param version 0 si aún no se ha guardado
 * @param recordedBy la cuenta que lo registró, o {@code null} si no consta
 */
public record Payment(UUID id, int version, UUID from, UUID to, Money amount, Type type, LocalDate date,
    Method method, String notes, AppliedRate appliedRate, UUID receiptFileId, String receiptName, UUID recordedBy,
    Instant createdAt) {

  public static final int MAX_PER_TRIP = 2000;

  public enum Type {
    FULL, PARTIAL;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  /** Los códigos son los de la app: son datos, no textos traducibles. */
  public enum Method {
    TRANSFER("Transferencia"), MOBILE("Bizum / Nequi"), CASH("Efectivo"), CARD("Tarjeta"), OTHER("Otro");

    private final String code;

    Method(String code) {
      this.code = code;
    }

    @Override
    public String toString() {
      return code;
    }
  }

  public Payment {
    notes = notes.strip();
    receiptName = receiptName.strip().replaceAll("\\s+", " ");
  }

  public Settlement.Flow flow() {
    return new Settlement.Flow(from, to, appliedRate.toEurMinor(amount));
  }
}
