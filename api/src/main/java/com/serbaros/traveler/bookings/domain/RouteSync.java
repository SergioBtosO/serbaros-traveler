package com.serbaros.traveler.bookings.domain;

import com.serbaros.traveler.bookings.domain.BookingItem.Source.Kind;
import com.serbaros.traveler.shared.domain.ExpenseSplit;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.TransportMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.regex.Pattern;

/**
 * Partidas que salen de la ruta de agenda (RN-39 a RN-42, {@code D-45}). Añade las que faltan, pone al día las
 * que nadie ha tocado y retira las que ya no corresponden a nada. Repetirla no cambia nada.
 */
public record RouteSync(List<BookingItem> added, List<BookingItem> recalculated, List<BookingItem> removed) {

  /** Lo que admite el título de una partida. */
  private static final int TITLE_MAX = 120;

  private static final Pattern LODGING_TITLE = Pattern.compile("Alojamiento en .+ \\(\\d+ noches?\\)");
  private static final Pattern LEG_TITLE =
      Pattern.compile("(Avión|Tren|Bus|Automóvil|Moto|Caminando|Barco): .+ → .+");
  private static final Pattern NOTES = Pattern.compile("(Generado desde la ruta \\(.+\\))?");

  /** @param stops las de la ruta de agenda, en orden */
  public record Route(UUID id, List<Stop> stops) {}

  /**
   * @param lodging por persona, todas sus noches
   * @param leg por persona, o {@code null} si no hay trayecto hasta aquí
   */
  public record Stop(UUID id, String name, int nights, TransportMode transport, Money lodging, Money leg) {}

  private record Slot(String key, BookingItem.Source source, String title, String location, String notes, Money cost,
      List<UUID> people) {}

  /** @param addMissing {@code false}: no añade, para no recrear lo que alguien borró */
  public static RouteSync of(Route route, People people, List<BookingItem> existing, boolean addMissing,
      Supplier<UUID> ids, Instant now) {
    Map<String, Slot> slots = new LinkedHashMap<>();
    slots(route, people).forEach(slot -> slots.put(slot.key(), slot));
    List<BookingItem> recalculated = new ArrayList<>();
    List<BookingItem> removed = new ArrayList<>();
    for (BookingItem item : existing) {
      Slot slot = slots.get(item.sourceKey());
      if (!item.followsRoute() || item.sourceKey() == null) {
        continue;
      }
      if (slot == null) {
        if (item.receiptFileId() == null) {
          removed.add(item);
        }
      } else {
        BookingItem updated = item.recalculated(update(item, slot));
        if (!updated.equals(item)) {
          recalculated.add(updated);
        }
      }
    }
    existing.forEach(item -> slots.remove(item.sourceKey()));
    List<BookingItem> added = new ArrayList<>();
    if (addMissing) {
      Payer payer = people.firstActive().map(Payer::member).orElse(Payer.NONE);
      // Un milisegundo entre una y otra: la lista va por fecha de alta y así sigue el orden de la ruta.
      slots.values().forEach(slot -> added.add(BookingItem.generated(
          ids.get(), create(slot, payer), slot.key(), slot.source(), now.plusMillis(added.size()))));
    }
    return new RouteSync(added, recalculated, removed);
  }

  public boolean isEmpty() {
    return added.isEmpty() && recalculated.isEmpty() && removed.isEmpty();
  }

  private static BookingDetails create(Slot slot, Payer payer) {
    return new BookingDetails(slot.source().kind() == Kind.LEG ? BookingCategory.TRANSPORT : BookingCategory.LODGING,
        BookingDirection.EXPENSE, slot.title(), BookingStatus.PENDING, slot.cost(), payer,
        new Participants(Participants.Mode.AUTO, slot.people()), ExpenseSplit.EQUAL, null, null, slot.location(), "",
        null, slot.notes());
  }

  /** Los textos que alguien escribió se respetan. */
  private static BookingDetails update(BookingItem item, Slot slot) {
    BookingDetails details = item.details();
    Pattern title = item.source().kind() == Kind.LEG ? LEG_TITLE : LODGING_TITLE;
    boolean automatic = title.matcher(details.title()).matches();
    return details.generated(automatic ? slot.title() : details.title(),
        automatic ? slot.location() : details.location(),
        NOTES.matcher(details.notes()).matches() ? slot.notes() : details.notes(), slot.cost(), slot.people());
  }

  private static List<Slot> slots(Route route, People people) {
    List<Slot> slots = new ArrayList<>();
    Stop previous = null;
    for (Stop stop : route.stops()) {
      if (previous != null && stop.leg() != null) {
        Stop from = previous;
        people.presentAt(from.id(), stop.id())
            .ifPresent(group -> slots.add(leg(route.id(), from, stop, group)));
      }
      if (stop.nights() > 0) {
        people.presentAt(stop.id()).ifPresent(group -> slots.add(lodging(route.id(), stop, group)));
      }
      previous = stop;
    }
    return slots;
  }

  private static Slot lodging(UUID routeId, Stop stop, People.Group group) {
    String nights = plural(stop.nights(), "noche", "noches");
    String end = " (" + nights + ")";
    return new Slot(People.lodgingKey(stop.id()),
        new BookingItem.Source(Kind.LODGING, routeId, stop.id(), null),
        "Alojamiento en " + shorten(stop.name(), TITLE_MAX - 15 - end.length()) + end, stop.name(),
        "Generado desde la ruta (" + nights + " · " + text(group) + ")", cost(stop.lodging(), group),
        group.memberIds());
  }

  private static Slot leg(UUID routeId, Stop from, Stop to, People.Group group) {
    String mode = switch (to.transport()) {
      case PLANE -> "Avión";
      case TRAIN -> "Tren";
      case BUS -> "Bus";
      case CAR -> "Automóvil";
      case MOTO -> "Moto";
      case WALK -> "Caminando";
      case SHIP -> "Barco";
    };
    // Si no caben los dos nombres, se acorta cada uno: el título se sigue reconociendo como generado.
    int room = TITLE_MAX - mode.length() - 5;
    boolean fits = length(from.name()) + length(to.name()) <= room;
    String first = fits ? from.name() : shorten(from.name(), room / 2);
    String second = fits ? to.name() : shorten(to.name(), room - length(first));
    return new Slot(People.legKey(from.id(), to.id()),
        new BookingItem.Source(Kind.LEG, routeId, to.id(), from.id()), mode + ": " + first + " → " + second,
        from.name() + " → " + to.name(), "Generado desde la ruta (" + text(group) + ")", cost(to.leg(), group),
        group.memberIds());
  }

  private static Money cost(Money perPerson, People.Group group) {
    return perPerson.times(group.size(), perPerson.currency());
  }

  private static String text(People.Group group) {
    return group.memberIds().isEmpty() ? "todo el grupo" : plural(group.size(), "persona", "personas");
  }

  private static String plural(int count, String one, String many) {
    return count + " " + (count == 1 ? one : many);
  }

  private static int length(String text) {
    return text.codePointCount(0, text.length());
  }

  private static String shorten(String text, int max) {
    return length(text) <= max ? text : text.substring(0, text.offsetByCodePoints(0, max - 1)) + "…";
  }
}
