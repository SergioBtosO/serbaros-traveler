package com.serbaros.traveler.trips.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Un viaje en una lista. @param coverFileId {@code null} si no tiene portada */
public record TripSummary(UUID id, int version, String title, LocalDate startDate, LocalDate endDate,
    UUID coverFileId, int activeMembers, Instant createdAt, Instant updatedAt) {}
