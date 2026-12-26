package com.serbaros.traveler.bookings.application;

import com.serbaros.traveler.bookings.domain.BookingDirection;
import com.serbaros.traveler.bookings.domain.BookingItem;
import com.serbaros.traveler.bookings.domain.RouteSync;
import com.serbaros.traveler.shared.domain.ActivityNote;
import java.util.Optional;

/** Lo que las reservas anotan en la bitácora, con los textos de la app. */
final class BookingNotes {

  private BookingNotes() {}

  static ActivityNote approved() {
    return note("Viaje aprobado e iniciada la fase de reservas");
  }

  static ActivityNote created(BookingItem item) {
    var details = item.details();
    return note((isIncome(item) ? "Nuevo ingreso/devolución: " : "Nueva reserva/gasto: ") + details.title() + " ("
        + details.cost().display() + ")");
  }

  static ActivityNote updated(BookingItem item) {
    return note((isIncome(item) ? "Ingreso/devolución actualizado: " : "Reserva/gasto actualizado: ")
        + item.details().title());
  }

  static ActivityNote statusChanged(BookingItem item) {
    return note("Estado de \"" + item.details().title() + "\" cambiado a " + switch (item.details().status()) {
      case PENDING -> "Pendiente";
      case RESERVED -> "Reservado";
      case PAID -> "Pagado";
    });
  }

  static ActivityNote receiptChanged(BookingItem item) {
    return note((item.receiptFileId() == null ? "Recibo eliminado de \"" : "Recibo añadido a \"")
        + item.details().title() + "\"");
  }

  static ActivityNote deleted(BookingItem item) {
    return note("Reserva eliminada: " + item.details().title());
  }

  /** Vacío si solo se pusieron al día. */
  static Optional<ActivityNote> synced(RouteSync sync) {
    int added = sync.added().size();
    int removed = sync.removed().size();
    if (added > 0) {
      return Optional.of(note(added + " reservas sincronizadas"
          + (removed > 0 ? " y " + removed + " obsoletas retiradas" : " desde la ruta")));
    }
    return removed == 0 ? Optional.empty()
        : Optional.of(note(removed + " reservas pendientes retiradas al actualizar la ruta"));
  }

  private static boolean isIncome(BookingItem item) {
    return item.details().direction() == BookingDirection.INCOME;
  }

  private static ActivityNote note(String text) {
    return new ActivityNote(ActivityNote.Category.BOOKING, text);
  }
}
