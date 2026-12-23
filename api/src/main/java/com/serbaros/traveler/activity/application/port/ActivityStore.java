package com.serbaros.traveler.activity.application.port;

import com.serbaros.traveler.activity.domain.ActivityEntry;
import com.serbaros.traveler.shared.domain.Page;
import java.util.List;
import java.util.UUID;

public interface ActivityStore {

  /** De la más reciente a la más antigua. {@code before} es {@code null} en la primera página. */
  List<ActivityEntry> list(UUID tripId, Page.Position before, int max);

  void clear(UUID tripId);
}
