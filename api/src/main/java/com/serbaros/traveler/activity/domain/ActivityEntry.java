package com.serbaros.traveler.activity.domain;

import com.serbaros.traveler.shared.domain.ActivityNote;
import java.time.Instant;
import java.util.UUID;

/** @param actorUserId {@code null} si la cuenta se borró */
public record ActivityEntry(UUID id, Instant at, ActivityNote.Category category, String text, UUID actorUserId) {}
