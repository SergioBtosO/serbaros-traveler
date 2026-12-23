package com.serbaros.traveler.trips.domain;

import java.util.UUID;

/** @param status {@code pending} o {@code ready} */
public record Cover(UUID fileId, String mimeType, int sizeBytes, String status) {}
