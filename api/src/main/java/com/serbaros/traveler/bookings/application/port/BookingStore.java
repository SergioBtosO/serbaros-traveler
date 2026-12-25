package com.serbaros.traveler.bookings.application.port;

import com.serbaros.traveler.bookings.domain.BookingItem;
import com.serbaros.traveler.shared.domain.Page;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BookingStore {

  Optional<BookingItem> find(UUID tripId, UUID id);

  /** Todas, por orden de alta. */
  List<BookingItem> list(UUID tripId);

  List<BookingItem> list(UUID tripId, Page.Position after, int max);

  int count(UUID tripId);

  /** @return como queda guardada */
  BookingItem add(UUID tripId, BookingItem item, UUID createdBy);

  void addAll(UUID tripId, List<BookingItem> items, UUID createdBy, Instant now);

  /** Sube la versión. Si ya no es la leída, {@code VERSION_CONFLICT}. */
  BookingItem save(UUID tripId, BookingItem item, UUID changedBy, Instant now);

  void delete(UUID tripId, UUID id);
}
