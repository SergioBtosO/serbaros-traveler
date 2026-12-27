package com.serbaros.traveler.shared.domain;

/** Los tipos de archivo que se admiten ({@code D-27}). */
public enum FileFormat {
  JPEG("image/jpeg"), PNG("image/png"), WEBP("image/webp"), PDF("application/pdf");

  private final String mimeType;

  FileFormat(String mimeType) {
    this.mimeType = mimeType;
  }

  @Override
  public String toString() {
    return mimeType;
  }
}
