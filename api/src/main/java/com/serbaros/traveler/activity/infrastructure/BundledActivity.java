package com.serbaros.traveler.activity.infrastructure;

import com.serbaros.traveler.activity.application.port.ActivityStore;
import com.serbaros.traveler.activity.domain.ActivityEntry;
import com.serbaros.traveler.shared.domain.ActivityNote;
import com.serbaros.traveler.tripimport.application.BundleCodes;
import com.serbaros.traveler.tripimport.application.BundleDraft;
import com.serbaros.traveler.tripimport.application.BundlePart;
import com.serbaros.traveler.tripimport.application.TripBundle;
import java.time.Instant;
import java.util.UUID;

/** La bitácora de un viaje subido. En el dispositivo solo escribía quien lo sube. */
public class BundledActivity implements BundlePart {

  private final ActivityStore activity;

  public BundledActivity(ActivityStore activity) {
    this.activity = activity;
  }

  @Override
  public void store(TripBundle bundle, UUID userId, Instant now) {
    activity.addAll(bundle.trip().id(), bundle.activity().stream().map(entry -> new ActivityEntry(entry.id(),
        entry.at(), BundleCodes.of(ActivityNote.Category.class, entry.category()), entry.text(), userId)).toList());
  }

  /** Cuenta lo que pasó en ese viaje: en una copia empieza de cero. */
  @Override
  public void read(UUID tripId, UUID userId, BundleDraft into) {
    // No se copia.
  }
}
