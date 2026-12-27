package com.serbaros.traveler.shared.domain;

import java.util.Locale;

/** Para qué se sube un archivo: decide quién puede, qué tipos y tamaños valen ({@code D-27}) y dónde se enlaza. */
public enum FilePurpose {
  COVER(Capability.TRIP_DEFINE, 15),
  EXPERIENCE_PHOTO(Capability.AGENDA_EDIT, 15),
  BOOKING_RECEIPT(Capability.BOOKINGS_EDIT, 5),
  PAYMENT_RECEIPT(Capability.MONEY_RECORD, 5);

  private final Capability capability;
  private final int maxBytes;

  FilePurpose(Capability capability, int maxMegabytes) {
    this.capability = capability;
    this.maxBytes = maxMegabytes * 1024 * 1024;
  }

  /** La que hace falta para subirlo, además de la de leer el viaje. */
  public Capability capability() {
    return capability;
  }

  public int maxBytes() {
    return maxBytes;
  }

  public boolean allows(FileFormat format) {
    return format != FileFormat.PDF || this == BOOKING_RECEIPT || this == PAYMENT_RECEIPT;
  }

  @Override
  public String toString() {
    return name().toLowerCase(Locale.ROOT).replace('_', '-');
  }
}
