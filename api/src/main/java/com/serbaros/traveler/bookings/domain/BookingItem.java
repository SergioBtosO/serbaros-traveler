package com.serbaros.traveler.bookings.domain;

import com.serbaros.traveler.shared.domain.AppliedRate;
import com.serbaros.traveler.shared.domain.RateTable;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

/**
 * Una partida: reserva y gasto a la vez (C3).
 *
 * @param version 0 si aún no se ha guardado
 * @param routeStopRef la parada a la que pertenece; como {@code source}, es una referencia blanda (02, §9)
 * @param sourceKey el hueco de la ruta que cubre: evita que la sincronización lo repita (RN-40)
 * @param source {@code null} si no la generó la ruta
 * @param manuallyEdited generada y cambiada a mano: la sincronización ya no la toca ({@code D-45})
 * @param appliedRate la tasa a EUR sellada, o {@code null} ({@code D-48})
 * @param createdAt da el orden de la lista
 */
public record BookingItem(UUID id, int version, BookingDetails details, UUID routeStopRef, String sourceKey,
    Source source, boolean manuallyEdited, AppliedRate appliedRate, UUID receiptFileId, String receiptName,
    Instant createdAt) {

  public static final int MAX_PER_TRIP = 2000;

  /** @param fromStopId solo en un trayecto */
  public record Source(Kind kind, UUID routeId, UUID stopId, UUID fromStopId) {

    public enum Kind {
      LODGING, LEG;

      @Override
      public String toString() {
        return name().toLowerCase(Locale.ROOT);
      }
    }
  }

  /** Escrita a mano. La tasa vigente se sella ya. */
  public static BookingItem create(UUID id, BookingDetails details, UUID routeStopRef, String sourceKey,
      People people, RateTable rates, Instant now) {
    details.check();
    people.checkAssignments(details, null);
    BookingDetails complete = freeze(details, sourceKey, false, people.withoutRoute());
    return new BookingItem(id, 0, complete, routeStopRef, sourceKey, null, false,
        rates.toEur(details.cost().currency()), null, "", now);
  }

  static BookingItem generated(UUID id, BookingDetails details, String sourceKey, Source source, Instant now) {
    return new BookingItem(id, 0, details, source.stopId(), sourceKey, source, false, null, null, "", now);
  }

  /** Conserva el origen, la parada y el recibo. */
  public BookingItem edit(BookingDetails changed, People people, RateTable rates) {
    changed.check();
    people.checkAssignments(changed, this);
    boolean touched = source != null && (!changed.cost().equals(details.cost())
        || changed.direction() != details.direction() || !changed.participants().sameAs(details.participants())
        || !changed.split().sameAs(details.split()));
    return with(freeze(changed, sourceKey, details.isActual(), people.withoutRoute()), manuallyEdited || touched,
        rates);
  }

  public BookingItem with(BookingStatus status, People people, RateTable rates) {
    BookingDetails changed = details.with(status);
    boolean becomesActual = changed.isActual() && !details.isActual();
    if (becomesActual && changed.participants().mode() == Participants.Mode.AUTO) {
      changed = changed.with(new Participants(Participants.Mode.AUTO, people.planned(changed, sourceKey)));
    }
    return with(changed, manuallyEdited, rates);
  }

  /** @param fileId {@code null} quita el recibo y su nombre */
  public BookingItem withReceipt(UUID fileId, String name) {
    return new BookingItem(id, version, details, routeStopRef, sourceKey, source, manuallyEdited, appliedRate, fileId,
        fileId == null ? "" : name.strip(), createdAt);
  }

  /** Si se completa el reparto: solo cuando llega vacío y la partida pasa a ser gasto real. */
  private static BookingDetails freeze(BookingDetails details, String sourceKey, boolean wasActual, People people) {
    Participants participants = details.participants();
    return wasActual || !details.isActual() || participants.mode() != Participants.Mode.AUTO
        || !participants.memberIds().isEmpty() ? details
        : details.with(new Participants(Participants.Mode.AUTO, people.planned(details, sourceKey)));
  }

  /**
   * Con el mismo coste, la tasa no cambia. Si no tenía, se sella al pasar a gasto real con la del viaje
   * ({@code P-18}); la que ya era gasto real conserva la de referencia, con la que se calculaba.
   */
  private BookingItem with(BookingDetails changed, boolean edited, RateTable rates) {
    AppliedRate rate = appliedRate;
    if (!changed.cost().equals(details.cost())) {
      rate = rates.toEur(changed.cost().currency());
    } else if (rate == null && details.isActual()) {
      rate = RateTable.LEGACY.toEur(changed.cost().currency());
    } else if (rate == null && changed.isActual()) {
      rate = rates.toEur(changed.cost().currency());
    }
    return new BookingItem(id, version, changed, routeStopRef, sourceKey, source, edited, rate, receiptFileId,
        receiptName, createdAt);
  }

  /** Generada, pendiente y sin tocar: la sincronización la mantiene al día ({@code D-45}). */
  boolean followsRoute() {
    return source != null && details.status() == BookingStatus.PENDING && !manuallyEdited;
  }

  /** Si cambia el coste, la tasa que tuviera ya no vale: volverá a sellarse al ser gasto real. */
  BookingItem recalculated(BookingDetails changed) {
    return new BookingItem(id, version, changed, routeStopRef, sourceKey, source, manuallyEdited,
        changed.cost().equals(details.cost()) ? appliedRate : null, receiptFileId, receiptName, createdAt);
  }
}
