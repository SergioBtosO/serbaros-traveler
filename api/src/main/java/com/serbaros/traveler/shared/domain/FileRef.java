package com.serbaros.traveler.shared.domain;

import java.util.UUID;

/** Un adjunto, como lo enseña la API. {@code status} es {@code pending} o {@code ready}. */
public record FileRef(UUID fileId, String mimeType, int sizeBytes, String status) {}
